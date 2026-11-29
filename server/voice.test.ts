import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import type { LiveConnectParameters, LiveServerMessage } from '@google/genai';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket, type RawData } from 'ws';
import { attachVoiceServer, parseVoiceMessage, type VoiceServerOptions } from './voice';

const vendor = vi.hoisted(() => ({
  connect: vi.fn(),
  sendRealtimeInput: vi.fn(),
  sendToolResponse: vi.fn(),
  close: vi.fn(),
}));

vi.mock('@google/genai', async importOriginal => ({
  ...await importOriginal<typeof import('@google/genai')>(),
  GoogleGenAI: class {
    live = { connect: vendor.connect };
  },
}));

const cleanup: Array<() => Promise<void>> = [];

async function listen(options: VoiceServerOptions) {
  const server = createServer();
  const wss = attachVoiceServer(server, options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  cleanup.push(async () => {
    const closed = once(wss, 'close');
    for (const client of wss.clients) client.terminate();
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
    await closed;
  });
  const { port } = server.address() as AddressInfo;
  return { url: `ws://127.0.0.1:${port}/api/voice`, localOrigin: `http://127.0.0.1:${port}` };
}

function start(socket: WebSocket, microphone: boolean, token?: string) {
  socket.send(JSON.stringify({ type: 'start', language: 'ar', microphone, token }));
}

function waitMessage(socket: WebSocket): Promise<[RawData, boolean]> {
  return once(socket, 'message') as Promise<[RawData, boolean]>;
}

afterEach(async () => {
  for (const done of cleanup.splice(0)) await done();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('voice input validation', () => {
  it('accepts a bounded start message and trims text', () => {
    expect(parseVoiceMessage('{"type":"start","language":"ml","microphone":false}'))
      .toEqual({ type: 'start', language: 'ml', microphone: false });
    expect(parseVoiceMessage('{"type":"text","text":" hello "}'))
      .toEqual({ type: 'text', text: 'hello' });
  });

  it('rejects malformed, oversized and empty input', () => {
    expect(parseVoiceMessage('{')).toBeUndefined();
    expect(parseVoiceMessage('null')).toBeUndefined();
    expect(parseVoiceMessage('{"type":"start","language":"ar","microphone":"false"}')).toBeUndefined();
    expect(parseVoiceMessage(JSON.stringify({ type: 'text', text: 'x'.repeat(601) }))).toBeUndefined();
    expect(parseVoiceMessage('{"type":"text","text":"   "}')).toBeUndefined();
  });
});

describe('voice WebSocket through Node', () => {
  it('rejects unrelated origins before opening a session', async () => {
    const { url } = await listen({ allowedOrigin: 'https://kiosk.example', verifyToken: async () => true });
    const client = new WebSocket(url, { origin: 'https://other.example' });
    const [error] = await once(client, 'error') as [Error];
    expect(error.message).toContain('403');
    expect(vendor.connect).not.toHaveBeenCalled();
  });

  it('does not allow local authentication bypass when a public origin is configured', async () => {
    const { url, localOrigin } = await listen({
      allowLoopback: true, allowedOrigin: 'https://kiosk.example', verifyToken: async () => true,
    });
    const client = new WebSocket(url, { origin: localOrigin });
    const [error] = await once(client, 'error') as [Error];
    expect(error.message).toContain('403');
    expect(vendor.connect).not.toHaveBeenCalled();
  });

  it('rejects unsupported upgrade paths promptly', async () => {
    const { url, localOrigin } = await listen({ allowLoopback: true });
    const client = new WebSocket(url.replace('/api/voice', '/api/other'), { origin: localOrigin });
    const [error] = await once(client, 'error') as [Error];
    expect(error.message).toContain('404');
  });

  it('rejects unauthorized kiosks and never initializes the provider', async () => {
    const verifyToken = vi.fn(async () => false);
    const { url } = await listen({ allowLoopback: false, allowedOrigin: 'https://kiosk.example', verifyToken });
    const client = new WebSocket(url, { origin: 'https://kiosk.example' });
    await once(client, 'open');
    const message = waitMessage(client);
    const closed = once(client, 'close');
    start(client, false, 'test-token');
    expect(JSON.parse((await message)[0].toString())).toEqual({
      type: 'error', message: 'This kiosk is not authorized to use cloud voice.',
    });
    expect((await closed)[0]).toBe(1008);
    expect(verifyToken).toHaveBeenCalledWith('test-token');
    expect(vendor.connect).not.toHaveBeenCalled();
  });

  it('reports missing server credentials after accepting local opt-in', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const { url, localOrigin } = await listen({ allowLoopback: true });
    const client = new WebSocket(url, { origin: localOrigin });
    await once(client, 'open');
    const message = waitMessage(client);
    start(client, false);
    expect(JSON.parse((await message)[0].toString())).toEqual({
      type: 'error', message: 'Cloud voice is unavailable. Use the kiosk controls.',
    });
    expect(vendor.connect).not.toHaveBeenCalled();
  });

  function configureVendor() {
    let receive: ((message: LiveServerMessage) => void) | undefined;
    vendor.connect.mockImplementation(async (input: LiveConnectParameters) => {
      receive = input.callbacks.onmessage;
      input.callbacks.onmessage({ setupComplete: {}, text: undefined, data: undefined });
      return {
        sendRealtimeInput: vendor.sendRealtimeInput,
        sendToolResponse: vendor.sendToolResponse,
        close: vendor.close,
      };
    });
    return (message: Omit<LiveServerMessage, 'text' | 'data'>) => {
      receive?.({ ...message, text: undefined, data: undefined });
    };
  }

  it('relays consented PCM, captions and validated map actions over one local connection', async () => {
    const receive = configureVendor();
    const showStation = vi.fn(async (stationId: string) => ({ ok: stationId === 'msheireb' }));
    const { url, localOrigin } = await listen({ allowLoopback: true, apiKey: 'test-only', tools: { showStation } });
    const client = new WebSocket(url, { origin: localOrigin });
    await once(client, 'open');
    const ready = waitMessage(client);
    start(client, true);
    expect(JSON.parse((await ready)[0].toString())).toEqual({ type: 'ready' });
    client.send(Buffer.from([0, 1, 2, 3]));
    await vi.waitFor(() => expect(vendor.sendRealtimeInput).toHaveBeenCalledWith({
      audio: { data: 'AAECAw==', mimeType: 'audio/pcm;rate=16000' },
    }));

    const packets: Array<[RawData, boolean]> = [];
    client.on('message', (data, binary) => packets.push([data, binary]));
    receive({
      serverContent: {
        inputTranscription: { text: 'Msheireb', finished: true },
        outputTranscription: { text: 'Showing the station.' },
        modelTurn: { parts: [{ inlineData: { data: 'AAECAw==', mimeType: 'audio/pcm;rate=24000' } }] },
      },
    });
    receive({ serverContent: { interrupted: true, turnComplete: true } });
    receive({ toolCall: { functionCalls: [{ id: 'a', name: 'show_station', args: { stationId: 'msheireb' } }] } });
    receive({ toolCall: { functionCalls: [{ id: 'b', name: 'show_station', args: { stationId: '../other' } }] } });
    await vi.waitFor(() => expect(packets).toHaveLength(6));
    expect(packets.map(([data, binary]) => binary ? Buffer.from(data as Buffer) : JSON.parse(data.toString())))
      .toEqual([
        { type: 'caption', speaker: 'passenger', text: 'Msheireb', finished: true },
        { type: 'caption', speaker: 'assistant', text: 'Showing the station.', finished: false },
        Buffer.from([0, 1, 2, 3]),
        { type: 'interrupted' },
        { type: 'turn-complete' },
        { type: 'station', stationId: 'msheireb' },
      ]);
    expect(showStation).toHaveBeenCalledExactlyOnceWith('msheireb');
    expect(vendor.sendToolResponse).toHaveBeenCalledWith({
      functionResponses: [{ id: 'b', name: 'show_station', response: { ok: false, error: expect.any(String) } }],
    });
  });

  it('routes typed questions and caption responses without sending audio in text mode', async () => {
    const receive = configureVendor();
    const { url, localOrigin } = await listen({ allowLoopback: true, apiKey: 'test-only' });
    const client = new WebSocket(url, { origin: localOrigin });
    await once(client, 'open');
    const ready = waitMessage(client);
    start(client, false);
    await ready;
    client.send(Buffer.from([0, 1, 2, 3]));
    client.send(JSON.stringify({ type: 'text', text: 'Show the map' }));
    await vi.waitFor(() => expect(vendor.sendRealtimeInput).toHaveBeenCalledExactlyOnceWith({ text: 'Show the map' }));

    const packets: Array<[RawData, boolean]> = [];
    client.on('message', (data, binary) => packets.push([data, binary]));
    receive({
      serverContent: {
        outputTranscription: { text: 'Open the journey planner.', finished: true },
        modelTurn: { parts: [{ inlineData: { data: 'AAECAw==', mimeType: 'audio/pcm;rate=24000' } }] },
        turnComplete: true,
      },
    });
    await vi.waitFor(() => expect(packets).toHaveLength(2));
    expect(packets.every(([, binary]) => !binary)).toBe(true);
    expect(JSON.parse(packets[0][0].toString())).toMatchObject({ type: 'caption', text: 'Open the journey planner.' });
  });

  it('opens the bus panel only for a validated station returned by the bus tool', async () => {
    const receive = configureVendor();
    const getBusConnections = vi.fn((stationId: string) => ({
      ok: stationId === 'msheireb', nearbyStops: [], verifiedRoutes: [], departuresStatus: 'unavailable',
    }));
    const { url, localOrigin } = await listen({
      allowLoopback: true, apiKey: 'test-only', tools: { getBusConnections },
    });
    const client = new WebSocket(url, { origin: localOrigin });
    await once(client, 'open');
    const ready = waitMessage(client);
    start(client, false);
    await ready;
    const messages: unknown[] = [];
    client.on('message', data => messages.push(JSON.parse(data.toString())));
    receive({ toolCall: { functionCalls: [
      { id: 'a', name: 'get_bus_connections', args: { stationId: '../msheireb' } },
      { id: 'b', name: 'get_bus_connections', args: { stationId: 'unknown' } },
      { id: 'c', name: 'get_bus_connections', args: { stationId: 'msheireb' } },
    ] } });
    await vi.waitFor(() => expect(messages).toEqual([{ type: 'panel', panel: 'bus', stationId: 'msheireb' }]));
    expect(getBusConnections.mock.calls).toEqual([['unknown'], ['msheireb']]);
    expect(vendor.sendToolResponse).toHaveBeenCalledWith({
      functionResponses: [{
        id: 'c', name: 'get_bus_connections',
        response: { ok: true, nearbyStops: [], verifiedRoutes: [], departuresStatus: 'unavailable' },
      }],
    });
  });

  it('resumes an upstream connection in place and ignores late events from the previous session', async () => {
    configureVendor();
    const { url, localOrigin } = await listen({ allowLoopback: true, apiKey: 'test-only' });
    const client = new WebSocket(url, { origin: localOrigin });
    await once(client, 'open');
    const ready = waitMessage(client);
    start(client, false);
    await ready;
    const original = vendor.connect.mock.calls[0][0] as LiveConnectParameters;
    original.callbacks.onmessage({
      sessionResumptionUpdate: { resumable: true, newHandle: 'session-handle' }, text: undefined, data: undefined,
    });
    original.callbacks.onmessage({
      sessionResumptionUpdate: { resumable: false }, text: undefined, data: undefined,
    });
    const messages: unknown[] = [];
    client.on('message', data => messages.push(JSON.parse(data.toString())));
    original.callbacks.onmessage({ goAway: { timeLeft: '10s' }, text: undefined, data: undefined });
    await vi.waitFor(() => expect(messages).toEqual([{ type: 'reconnecting' }, { type: 'ready' }]));
    expect(vendor.connect.mock.calls[1][0]).toMatchObject({ config: { sessionResumption: { handle: 'session-handle' } } });
    original.callbacks.onmessage({
      serverContent: { outputTranscription: { text: 'Late caption' } }, text: undefined, data: undefined,
    });
    const resumed = vendor.connect.mock.calls[1][0] as LiveConnectParameters;
    resumed.callbacks.onmessage({
      serverContent: { outputTranscription: { text: 'Resumed caption' } }, text: undefined, data: undefined,
    });
    await vi.waitFor(() => expect(messages).toHaveLength(3));
    expect(messages[2]).toMatchObject({ type: 'caption', text: 'Resumed caption' });
    expect(vendor.close).toHaveBeenCalledTimes(1);
  });
});

describe('AudioWorklet PCM capture', () => {
  it.each([16_000, 44_100, 48_000])('produces exactly one second of little-endian PCM at %s Hz', inputRate => {
    const audio = readFileSync(new URL('../public/audio/pcm-capture.js', import.meta.url), 'utf8');
    const frames: ArrayBuffer[] = [];
    let processor: { process: (input: Float32Array[][]) => boolean } | undefined;
    runInNewContext(audio, {
      sampleRate: inputRate,
      AudioWorkletProcessor: class {
        port = { postMessage: (buffer: ArrayBuffer) => frames.push(buffer) };
      },
      registerProcessor: (name: string, PcmCapture: new () => typeof processor) => {
        expect(name).toBe('metroai-pcm-capture');
        processor = new PcmCapture();
      },
    });
    for (let i = 0; i < inputRate; i += 128) {
      const channel = new Float32Array(Math.min(128, inputRate - i)).fill(-0.25);
      processor?.process([[channel]]);
    }
    expect(frames).toHaveLength(25);
    for (const frame of frames) {
      expect(frame.byteLength).toBe(640 * 2);
      const samples = new DataView(frame);
      expect(samples.getInt16(0, true)).toBe(-8192);
      expect(samples.getInt16(638 * 2, true)).toBe(-8192);
    }
  });
});
