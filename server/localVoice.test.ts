import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import type { VoiceServerMessage } from '../src/voice/protocol';
import { createLocalAssistant } from './localAssistant';
import { createLocalVoiceProvider } from './localVoice';
import { attachVoiceServer } from './voice';

describe('grounded local assistant', () => {
  it('routes from the assigned station and preserves the endpoints for a follow-up', async () => {
    const assistant = createLocalAssistant({ stationId: 'msheireb' });
    await expect(assistant.answer('How do I get to the airport?', 'en')).resolves.toMatchObject({
      action: { type: 'journey', originId: 'msheireb', destinationId: 'hamad-international-airport-t1' },
      text: expect.stringContaining('Red Line'),
    });
    await expect(assistant.answer('Go to the airport from Al Wakra', 'en')).resolves.toMatchObject({
      action: { type: 'journey', originId: 'al-wakra', destinationId: 'hamad-international-airport-t1' },
    });
    await expect(assistant.answer('Can I take fewer transfers?', 'en')).resolves.toMatchObject({
      action: { type: 'journey', originId: 'al-wakra', destinationId: 'hamad-international-airport-t1' },
    });
  });

  it('uses Arabic station names and exposes ambiguity instead of picking an interchange', async () => {
    const assistant = createLocalAssistant();
    await expect(assistant.answer('اذهب إلى سوق واقف', 'ar')).resolves.toMatchObject({
      action: { type: 'journey', originId: 'msheireb', destinationId: 'souq-waqif' },
      text: expect.stringContaining('سوق واقف'),
    });
    await expect(assistant.answer('Show Legtaifiya', 'en')).resolves.toEqual({
      text: 'Do you mean the Metro station or the Tram station?',
    });
  });

  it('uses published fares and reports unavailable departures when the feed is absent', async () => {
    const assistant = createLocalAssistant();
    await expect(assistant.answer('How much does a Gold ticket cost?', 'en')).resolves.toMatchObject({
      action: { type: 'panel', panel: 'tickets' }, text: expect.stringContaining('Gold trip costs 10 Qatar riyals'),
    });
    await expect(assistant.answer('When is the next train?', 'en')).resolves.toMatchObject({
      action: { type: 'panel', panel: 'times' }, text: expect.stringContaining('Live departures are unavailable'),
    });
  });

  it('returns the published M201 boarding location and opens the station bus panel', async () => {
    const assistant = createLocalAssistant();
    const answer = await assistant.answer('Where do I board M201 at Al Waab QLM?', 'en');
    expect(answer.action).toEqual({ type: 'panel', panel: 'bus', stationId: 'al-waab-qlm' });
    expect(answer.text).toContain('M201');
    expect(answer.text).toMatch(/Exit 1/i);
    expect(answer.text).toContain('Bus departure times are unavailable');
  });

  it('keeps the proven rail leg separate from an unverified through bus itinerary', async () => {
    const assistant = createLocalAssistant();
    const answer = await assistant.answer('Metro then bus to Al Rayyan Al Qadeem', 'en');
    expect(answer.action).toEqual({ type: 'panel', panel: 'bus', stationId: 'al-rayyan-al-qadeem' });
    expect(answer.text).toMatch(/The rail leg from Msheireb to Al Rayyan Al Qadeem is \d+ stops/);
    expect(answer.text).toContain('M201');
    expect(answer.text).toContain('Bus departure times are unavailable');
  });

  it('identifies an OSM-only connection as a mapped location and retains the station for follow-up', async () => {
    const assistant = createLocalAssistant();
    const answer = await assistant.answer('Which buses serve The White Palace?', 'en');
    expect(answer.action).toEqual({ type: 'panel', panel: 'bus', stationId: 'the-white-palace' });
    expect(answer.text).toContain('OpenStreetMap shows');
    expect(answer.text).toContain('Mapped locations do not confirm bus service');
    const departure = await assistant.answer('When is the next bus?', 'en');
    expect(departure.action).toEqual({ type: 'panel', panel: 'bus', stationId: 'the-white-palace' });
    expect(departure.text).toContain('Bus departure times are unavailable');
  });
});

async function withLocalSocket(
  microphone: boolean,
  run: (socket: WebSocket, messages: VoiceServerMessage[], audio: Buffer[]) => Promise<void>,
  enrollment?: { token: string; stationId: string },
) {
  const localProvider = createLocalVoiceProvider();
  if (microphone) {
    expect(localProvider.status).toMatchObject({ microphone: true, recognition: 'Whisper Tiny (local CPU)' });
    expect(localProvider.status.synthesis).toBe('Piper Kristin');
  }
  const server = createServer();
  const publicOrigin = enrollment ? 'https://kiosk.example' : undefined;
  const wss = attachVoiceServer(server, {
    allowLoopback: !enrollment, allowedOrigin: publicOrigin, localProvider,
    stationId: 'msheireb', apiKey: 'must-not-use-cloud',
    verifyToken: async token => enrollment && token === enrollment.token ? { stationId: enrollment.stationId } : false,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const socket = new WebSocket(`ws://127.0.0.1:${port}/api/voice`, { origin: publicOrigin ?? `http://127.0.0.1:${port}` });
  const messages: VoiceServerMessage[] = [];
  const audio: Buffer[] = [];
  socket.on('message', (data: Buffer, binary) => {
    if (binary) audio.push(data);
    else messages.push(JSON.parse(data.toString()) as VoiceServerMessage);
  });
  try {
    await once(socket, 'open');
    socket.send(JSON.stringify({ type: 'start', language: 'en', microphone, token: enrollment?.token }));
    await vi.waitFor(() => expect(messages).toContainEqual({ type: 'ready' }));
    await run(socket, messages, audio);
  } finally {
    const closed = once(wss, 'close');
    socket.terminate();
    for (const client of wss.clients) client.terminate();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await closed;
  }
}

it('answers typed passenger questions over the local voice WebSocket without microphone input', async () => {
  await withLocalSocket(false, async (socket, messages, audio) => {
    socket.send(JSON.stringify({ type: 'text', text: 'What are standard ticket prices?' }));
    await vi.waitFor(() => expect(messages).toContainEqual({
      type: 'caption', speaker: 'assistant', finished: true, text: expect.stringContaining('2 Qatar riyals'),
    }));
    expect(messages).toContainEqual({ type: 'panel', panel: 'tickets' });
    expect(audio).toHaveLength(0);
  });
});

it('sends station-specific bus guidance and the bus panel action over the local voice WebSocket', async () => {
  await withLocalSocket(false, async (socket, messages, audio) => {
    socket.send(JSON.stringify({ type: 'text', text: 'Show Metrolink at Al Rayyan Al Qadeem' }));
    await vi.waitFor(() => expect(messages).toContainEqual({
      type: 'caption', speaker: 'assistant', finished: true, text: expect.stringMatching(/Metrolink.+M201/),
    }));
    expect(messages).toContainEqual({ type: 'panel', panel: 'bus', stationId: 'al-rayyan-al-qadeem' });
    expect(audio).toHaveLength(0);
  });
});

it('uses the authenticated kiosk station for bus questions about the current station', async () => {
  await withLocalSocket(false, async (socket, messages) => {
    socket.send(JSON.stringify({ type: 'text', text: 'Which Metrolink buses stop here?' }));
    await vi.waitFor(() => expect(messages).toContainEqual({
      type: 'panel', panel: 'bus', stationId: 'al-waab-qlm',
    }));
  }, { token: 'test-enrolled-kiosk', stationId: 'al-waab-qlm' });
});

it.skipIf(process.env.METROAI_LOCAL_SPEECH_TEST !== '1')(
  'transcribes spoken PCM and streams an English female response through the real local WebSocket pipeline',
  async () => {
    const speech = execFileSync('ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi',
      '-i', "flite=text='What are the ticket prices':voice=slt", '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1',
    ]);
    const utterance = Buffer.concat([Buffer.alloc(1280 * 4), speech, Buffer.alloc(1280 * 22)]);
    await withLocalSocket(true, async (socket, messages, audio) => {
      for (let offset = 0; offset < utterance.length; offset += 1280) {
        const chunk = utterance.subarray(offset, offset + 1280);
        socket.send(chunk);
        await delay(38);
      }
      await vi.waitFor(() => expect(messages).toContainEqual({
        type: 'caption', speaker: 'passenger', finished: true, text: expect.stringMatching(/ticket prices/i),
      }), { timeout: 15_000 });
      expect(messages).toContainEqual({ type: 'panel', panel: 'tickets' });
      expect(messages).toContainEqual({
        type: 'caption', speaker: 'assistant', finished: true, text: expect.stringContaining('2 Qatar riyals'),
      });
      await vi.waitFor(() => expect(audio.some(chunk => chunk.some(sample => sample !== 0))).toBe(true), { timeout: 15_000 });
    });
  }, 30_000,
);
