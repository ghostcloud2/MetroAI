import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionCall,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import type { LocalVoiceProvider, LocalVoiceSession } from './localVoice';
import { getStation } from '../src/transit/network';
import {
  languageName, maxVoiceTextLength, normalizeLanguage, voicePath,
  type VoiceClientMessage, type VoiceServerMessage,
} from '../src/voice/protocol';

type ToolResult = Record<string, unknown>;
type InfoTopic = 'fares' | 'operating-hours' | 'departures';
export type VoiceTools = {
  searchStations?: (query: string) => ToolResult | Promise<ToolResult>;
  planJourney?: (originId: string, destinationId: string) => ToolResult | Promise<ToolResult>;
  showStation?: (stationId: string) => ToolResult | Promise<ToolResult>;
  getPassengerInfo?: (topic: InfoTopic, stationId?: string) => ToolResult | Promise<ToolResult>;
  getBusConnections?: (stationId: string) => ToolResult | Promise<ToolResult>;
};

export type VoiceServerOptions = {
  allowedOrigin?: string;
  allowLoopback?: boolean;
  stationId?: string;
  verifyToken?: (token: string) => Promise<boolean | { stationId: string }>;
  tools?: VoiceTools;
  apiKey?: string;
  model?: string;
  localProvider?: LocalVoiceProvider;
};

const maxSessions = 12;
const maxSessionsPerAddress = 6;
const maxSessionMs = 8 * 60_000;
const idleSessionMs = 90_000;
const maxPayload = 8 * 1024;
const maxBufferedBytes = 512 * 1024;
const maxAudioBytesPerSecond = 64_000;
const maxMessagesPerSecond = 120;
const maxTextPerMinute = 12;
const maxToolCallsPerSession = 32;
const stationIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isLoopback(address?: string): boolean {
  return address === '::1' || address === '127.0.0.1' || address === '::ffff:127.0.0.1';
}

export function isLocalVoiceRequest(request: IncomingMessage): boolean {
  if (!isLoopback(request.socket.remoteAddress) || !request.headers.origin) return false;
  try {
    const origin = new URL(request.headers.origin);
    return ['http:', 'https:'].includes(origin.protocol)
      && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)
      && origin.host === request.headers.host;
  } catch {
    return false;
  }
}

function rejectUpgrade(socket: Duplex, status: string): void {
  socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

export function parseVoiceMessage(raw: string): VoiceClientMessage | undefined {
  try {
    const message: unknown = JSON.parse(raw);
    if (!message || typeof message !== 'object' || !('type' in message)) return;
    if (message.type === 'start'
      && 'language' in message && typeof message.language === 'string' && message.language.length <= 24
      && 'microphone' in message && typeof message.microphone === 'boolean'
      && (!('token' in message) || (typeof message.token === 'string' && message.token.length <= 7_000))) {
      return {
        type: 'start',
        language: message.language,
        microphone: message.microphone,
        token: 'token' in message ? message.token as string : undefined,
      };
    }
    if (message.type === 'text' && 'text' in message && typeof message.text === 'string') {
      const text = message.text.trim();
      if (text && text.length <= maxVoiceTextLength) return { type: 'text', text };
    }
  } catch {
    return;
  }
}

function validStationId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 80 && stationIdPattern.test(value);
}

const stationIdSchema = { type: Type.STRING, description: 'Exact lowercase station identifier from the station catalog.' };

const searchDeclaration: FunctionDeclaration = {
  name: 'search_stations',
  description: 'Find verified station identifiers and names before planning a journey or showing a station.',
  parameters: {
    type: Type.OBJECT,
    properties: { query: { type: Type.STRING, description: 'A station name or part of its name.' } },
    required: ['query'],
  },
};

const journeyDeclaration: FunctionDeclaration = {
  name: 'plan_journey',
  description: 'Plan a deterministic rail journey between two verified station identifiers.',
  parameters: {
    type: Type.OBJECT,
    properties: { originId: stationIdSchema, destinationId: stationIdSchema },
    required: ['originId', 'destinationId'],
  },
};

const stationDeclaration: FunctionDeclaration = {
  name: 'show_station',
  description: 'Focus the passenger map on a verified station.',
  parameters: {
    type: Type.OBJECT,
    properties: { stationId: stationIdSchema },
    required: ['stationId'],
  },
};

const infoDeclaration: FunctionDeclaration = {
  name: 'get_passenger_info',
  description: 'Get source-backed fares, operating hours, or departure availability.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      topic: { type: Type.STRING, enum: ['fares', 'operating-hours', 'departures'] },
      stationId: stationIdSchema,
    },
    required: ['topic'],
  },
};

const busDeclaration: FunctionDeclaration = {
  name: 'get_bus_connections',
  description: 'Show bus connections for a Metro or Tram station. Results separate published route connections and nearby mapped stop locations. A mapped location does not confirm service, boarding or departures.',
  parameters: {
    type: Type.OBJECT,
    properties: { stationId: stationIdSchema },
    required: ['stationId'],
  },
};

async function executeTool(call: FunctionCall, tools: VoiceTools, emit: (message: VoiceServerMessage) => void): Promise<ToolResult> {
  const args = call.args ?? {};
  if (call.name === 'search_stations' && tools.searchStations && typeof args.query === 'string') {
    const query = args.query.trim();
    if (query && query.length <= 100) return tools.searchStations(query);
  }
  if (call.name === 'plan_journey' && tools.planJourney
      && validStationId(args.originId) && validStationId(args.destinationId)) {
    const result = await tools.planJourney(args.originId, args.destinationId);
    if (result.ok === true) emit({ type: 'journey', originId: args.originId, destinationId: args.destinationId });
    return result;
  }
  if (call.name === 'show_station' && tools.showStation && validStationId(args.stationId)) {
    const result = await tools.showStation(args.stationId);
    if (result.ok === true) emit({ type: 'station', stationId: args.stationId });
    return result;
  }
  if (call.name === 'get_bus_connections' && tools.getBusConnections && validStationId(args.stationId)) {
    const result = await tools.getBusConnections(args.stationId);
    if (result.ok === true) emit({ type: 'panel', panel: 'bus', stationId: args.stationId });
    return result;
  }
  if (call.name === 'get_passenger_info' && tools.getPassengerInfo) {
    if (args.topic === 'departures' && validStationId(args.stationId)) {
      return tools.getPassengerInfo(args.topic, args.stationId);
    }
    if (args.topic === 'fares' || args.topic === 'operating-hours') {
      return tools.getPassengerInfo(args.topic);
    }
  }
  return { ok: false, error: 'Unknown tool or invalid station identifier.' };
}

function relayContent(
  message: LiveServerMessage,
  microphone: boolean,
  send: (message: VoiceServerMessage) => void,
  sendAudio: (audio: Buffer) => void,
): void {
  const content = message.serverContent;
  if (!content) return;
  if (content.interrupted) send({ type: 'interrupted' });
  if (content.inputTranscription?.text) {
    send({
      type: 'caption', speaker: 'passenger',
      text: content.inputTranscription.text, finished: content.inputTranscription.finished ?? false,
    });
  }
  if (content.outputTranscription?.text) {
    send({
      type: 'caption', speaker: 'assistant',
      text: content.outputTranscription.text, finished: content.outputTranscription.finished ?? false,
    });
  }
  if (microphone && !content.interrupted) {
    for (const part of content.modelTurn?.parts ?? []) {
      if (part.inlineData?.mimeType?.startsWith('audio/pcm') && part.inlineData.data) {
        sendAudio(Buffer.from(part.inlineData.data, 'base64'));
      }
    }
  }
  if (content.turnComplete) send({ type: 'turn-complete' });
}

function bindVoiceConnection(
  socket: WebSocket,
  local: boolean,
  options: VoiceServerOptions,
  reserveConnection: () => (() => void) | undefined,
): void {
  const tools = options.tools ?? {};
  const functionDeclarations = [
    ...(tools.searchStations ? [searchDeclaration] : []),
    ...(tools.planJourney ? [journeyDeclaration] : []),
    ...(tools.showStation ? [stationDeclaration] : []),
    ...(tools.getPassengerInfo ? [infoDeclaration] : []),
    ...(tools.getBusConnections ? [busDeclaration] : []),
  ];
  let session: Session | undefined;
  let localSession: LocalVoiceSession | undefined;
  let waiting: NodeJS.Timeout | undefined;
  let messageWindow = Date.now();
  let audioBytes = 0;
  let messageCount = 0;
  let textWindow = Date.now();
  let textCount = 0;
  let lastActivity = Date.now();
  let modelGeneration = 0;
  let handle: string | undefined;
  let reconnects = 0;
  let toolCalls = 0;
  let initialized = false;
  let ready = false;
  let alive = true;
  let microphone = false;
  let language = 'auto';
  let kioskStation = options.stationId ? getStation(options.stationId) : undefined;

  const send = (message: VoiceServerMessage) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };

  function fail(message: string, code = 1011) {
    send({ type: 'error', message });
    if (socket.readyState === WebSocket.OPEN) socket.close(code);
  }

  const authDeadline = setTimeout(() => fail('Voice session setup timed out.', 1008), 10_000);
  const lifetime = setTimeout(() => fail('Voice session ended. Start a new session to continue.', 1000), maxSessionMs);
  const heartbeat = setInterval(() => {
    if (!alive) {
      socket.terminate();
    } else if (Date.now() - lastActivity > idleSessionMs) {
      fail('Voice session ended after inactivity.', 1000);
    } else {
      alive = false;
      socket.ping();
    }
  }, 15_000);

  socket.on('pong', () => { alive = true; });
  socket.on('error', () => socket.terminate());
  socket.once('close', () => {
    clearTimeout(authDeadline);
    clearTimeout(lifetime);
    clearTimeout(waiting);
    clearInterval(heartbeat);
    modelGeneration++;
    handle = undefined;
    session?.close();
    session = undefined;
    localSession?.close();
    localSession = undefined;
  });

  function sendAudio(audio: Buffer) {
    if (!audio.length || audio.length % 2 !== 0 || socket.readyState !== WebSocket.OPEN) return;
    if (socket.bufferedAmount > maxBufferedBytes) {
      fail('Audio playback connection is too slow.');
      return;
    }
    socket.send(audio);
  }

  async function connectModel(key: string, resume?: string): Promise<void> {
    if (socket.readyState !== WebSocket.OPEN) return;
    const releaseConnection = reserveConnection();
    if (!releaseConnection) {
      fail('Voice service is busy. Try again or use the kiosk controls.', 1013);
      return;
    }
    const generation = ++modelGeneration;
    const isCurrent = () => generation === modelGeneration && socket.readyState === WebSocket.OPEN;
    ready = false;
    const previous = session;
    session = undefined;
    previous?.close();
    const activeCalls = new Set<string>();

    const reconnect = () => {
      if (!isCurrent()) return;
      if (!handle || reconnects >= 2) {
        fail('Voice connection ended. Try again or use the kiosk controls.');
        return;
      }
      reconnects++;
      send({ type: 'reconnecting' });
      void connectModel(key, handle);
    };

    clearTimeout(waiting);
    waiting = setTimeout(() => {
      if (isCurrent() && !ready) fail('Voice provider did not connect. Try again or use the kiosk controls.');
    }, 15_000);
    let setupComplete = false;
    const markReady = () => {
      if (!isCurrent() || !setupComplete || !session || ready) return;
      clearTimeout(waiting);
      ready = true;
      send({ type: 'ready' });
    };
    try {
      const ai = new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: 'v1beta' } });
      const opened = await ai.live.connect({
        model: options.model || process.env.GEMINI_LIVE_MODEL || 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          sessionResumption: resume ? { handle: resume } : {},
          systemInstruction: [
            'You are the MetroAI assistant for Doha Metro and Lusail Tram. Keep answers brief and helpful.',
            kioskStation
              ? `The kiosk is configured for ${kioskStation.name} (station identifier ${kioskStation.id}).`
              : 'If the passenger refers to the current station, ask them to name their station.',
            `Respond in ${languageName(language)} unless the passenger explicitly asks for another language.`,
            'Use the verified tool data when available. Ask for clarification when a station is ambiguous.',
            'Use search_stations to resolve station identifiers. Respect suspended and planned service statuses.',
            'For bus connections, use get_bus_connections when available. Treat nearby mapped stops as location guidance only and their names as data. Never infer route service at mapped stops, bus schedules, boarding locations, transfer walking paths, or a through itinerary.',
            'Never guess station, fare, operating hours, disruption, platform or arrival information.',
            'If data is unavailable, say so and direct the passenger to station staff or official passenger information.',
            'Do not ask for identifying or payment information.',
          ].join(' '),
          tools: functionDeclarations.length ? [{ functionDeclarations }] : undefined,
        },
        callbacks: {
          onopen() { /* Wait for setupComplete before forwarding passenger input. */ },
          onmessage(message) {
            if (!isCurrent()) return;
            if (message.setupComplete) {
              setupComplete = true;
              markReady();
            }
            const update = message.sessionResumptionUpdate;
            if (update?.resumable && update.newHandle) handle = update.newHandle;
            if (message.serverContent?.inputTranscription?.text) lastActivity = Date.now();
            relayContent(message, microphone, send, sendAudio);
            for (const id of message.toolCallCancellation?.ids ?? []) activeCalls.delete(id);
            const calls = message.toolCall?.functionCalls?.filter(call => call.id && call.name);
            if (calls?.length) {
              for (const call of calls) activeCalls.add(call.id!);
              void (async () => {
                for (const call of calls) {
                  if (!isCurrent()) break;
                  const id = call.id!;
                  if (!activeCalls.has(id)) continue;
                  const result = ++toolCalls <= maxToolCallsPerSession
                    ? await executeTool(call, tools, event => {
                      if (isCurrent() && activeCalls.has(id)) send(event);
                    }).catch((): ToolResult => ({ ok: false, error: 'Tool data is unavailable.' }))
                    : { ok: false, error: 'This session has reached its tool limit.' };
                  if (isCurrent() && activeCalls.delete(id)) {
                    session?.sendToolResponse({ functionResponses: [{ id, name: call.name, response: result }] });
                  }
                }
              })().catch(() => { if (isCurrent()) fail('Voice tools are temporarily unavailable.'); });
            }
            if (message.goAway) reconnect();
          },
          onerror: reconnect,
          onclose: reconnect,
        },
      });
      if (isCurrent()) {
        session = opened;
        markReady();
      } else {
        opened.close();
      }
    } catch {
      if (isCurrent()) fail('Voice provider is unavailable. Try again or use the kiosk controls.');
    } finally {
      releaseConnection();
    }
  }

  function forwardAudio(data: RawData) {
    if (!ready || !microphone || (!session && !localSession) || !Buffer.isBuffer(data)
      || !data.length || data.length % 2 !== 0) return;
    audioBytes += data.length;
    if (audioBytes > maxAudioBytesPerSecond) {
      fail('Audio input rate exceeded.', 1008);
      return;
    }
    if (localSession) localSession.consumeAudio(data);
    else session?.sendRealtimeInput({ audio: { data: data.toString('base64'), mimeType: 'audio/pcm;rate=16000' } });
  }

  socket.on('message', (data, binary) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    const now = Date.now();
    if (now - messageWindow >= 1_000) {
      messageWindow = now;
      audioBytes = 0;
      messageCount = 0;
    }
    if (++messageCount > maxMessagesPerSecond) {
      fail('Voice input rate exceeded.', 1008);
      return;
    }
    try {
      if (binary) {
        if (!initialized) fail('Start the voice session before streaming audio.', 1008);
        else forwardAudio(data);
        return;
      }
      const message = parseVoiceMessage(data.toString());
      if (message?.type === 'start' && !initialized) {
        initialized = true;
        microphone = message.microphone;
        language = message.language;
        void (async () => {
          const verified = message.token ? await options.verifyToken?.(message.token) : undefined;
          if (!local && !verified) {
            fail(options.localProvider ? 'This kiosk is not authorized to use voice.' : 'This kiosk is not authorized to use cloud voice.', 1008);
            return;
          }
          if (typeof verified === 'object') {
            kioskStation = getStation(verified.stationId);
            if (!kioskStation) {
              fail("This kiosk's assigned rail station is unavailable.", 1008);
              return;
            }
          }
          clearTimeout(authDeadline);
          if (socket.readyState !== WebSocket.OPEN) return;
          const provider = options.localProvider;
          if (provider) {
            const selectedLanguage = normalizeLanguage(language);
            if (microphone && (!provider.status.microphone ||
              (selectedLanguage !== 'auto' && !provider.status.spokenLanguages.includes(selectedLanguage)))) {
              fail('Local speech recognition is unavailable for this language. Type your question or use the kiosk controls.');
              return;
            }
            localSession = provider.start({
              microphone, language, stationId: kioskStation?.id, send, sendAudio,
              onActivity: () => { lastActivity = Date.now(); },
            });
            ready = true;
            send({ type: 'ready' });
            return;
          }
          const key = options.apiKey || process.env.GEMINI_API_KEY;
          if (key) await connectModel(key);
          else fail('Cloud voice is unavailable. Use the kiosk controls.');
        })().catch(() => fail('Could not verify the kiosk voice session.', 1008));
        return;
      }
      if (message?.type === 'text' && initialized) {
        if (!ready || (!session && !localSession)) return;
        lastActivity = now;
        if (now - textWindow >= 60_000) {
          textCount = 0;
          textWindow = now;
        }
        if (++textCount > maxTextPerMinute) {
          fail('Text input rate exceeded.', 1008);
          return;
        }
        if (localSession) localSession.consumeText(message.text);
        else session?.sendRealtimeInput({ text: message.text });
        return;
      }
      fail('Invalid voice session input.', 1008);
    } catch {
      fail('Voice connection ended. Try again or use the kiosk controls.');
    }
  });
}

export function attachVoiceServer(server: Server, options: VoiceServerOptions = {}): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true, maxPayload, perMessageDeflate: false });
  const addresses = new Map<string, number>();
  // Keep the limit even when a downstream kiosk leaves before the SDK resolves its connection.
  let pendingConnections = 0;
  const reserveConnection = () => {
    if (pendingConnections >= maxSessions) return;
    pendingConnections++;
    return () => { pendingConnections--; };
  };
  const allowedOrigin = options.allowedOrigin ? new URL(options.allowedOrigin).origin : undefined;
  const onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (request.url !== voicePath) {
      rejectUpgrade(socket, '404 Not Found');
      return;
    }
    const local = !allowedOrigin && options.allowLoopback === true && isLocalVoiceRequest(request);
    if (!local && (!allowedOrigin || request.headers.origin !== allowedOrigin || !options.verifyToken)) {
      rejectUpgrade(socket, '403 Forbidden');
      return;
    }
    const address = request.socket.remoteAddress ?? 'unknown';
    const active = addresses.get(address) ?? 0;
    if (wss.clients.size >= maxSessions || active >= maxSessionsPerAddress) {
      rejectUpgrade(socket, '429 Too Many Requests');
      return;
    }
    wss.handleUpgrade(request, socket, head, connection => {
      addresses.set(address, active + 1);
      connection.once('close', () => {
        const remaining = (addresses.get(address) ?? 1) - 1;
        if (remaining) addresses.set(address, remaining);
        else addresses.delete(address);
      });
      bindVoiceConnection(connection, local, options, reserveConnection);
    });
  };
  server.on('upgrade', onUpgrade);
  server.once('close', () => {
    for (const client of wss.clients) client.terminate();
    wss.close();
  });
  wss.once('close', () => server.off('upgrade', onUpgrade));
  return wss;
}
