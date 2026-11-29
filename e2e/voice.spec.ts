import { expect, test } from '@playwright/test';

type TestMedia = {
  requests: Array<MediaStreamConstraints | undefined>;
  streams: MediaStream[];
};

declare global {
  interface Window {
    metroAiTestMedia: TestMedia;
  }
}

test.use({
  launchOptions: {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: [
      '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    ],
  },
});

test('microphone consent, AudioWorklet frames, captions and track cleanup', async ({ page }) => {
  await page.addInitScript(() => {
    const media: TestMedia = { requests: [], streams: [] };
    window.metroAiTestMedia = media;
    const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async constraints => {
      media.requests.push(constraints);
      const stream = await capture(constraints);
      media.streams.push(stream);
      return stream;
    };
  });

  await page.route('**/api/voice/status', route => route.fulfill({
    json: { provider: 'local', microphone: true, text: true, spokenLanguages: ['en'], outputLanguages: ['en'] },
  }));

  let connections = 0;
  let capturedFrameBytes = 0;
  let socketClosed = false;
  await page.routeWebSocket('**/api/voice', route => {
    connections++;
    route.onClose(() => { socketClosed = true; });
    route.onMessage(data => {
      if (typeof data === 'string') {
        const message: unknown = JSON.parse(data);
        expect(message).toEqual({ type: 'start', language: 'en', microphone: true });
        route.send(JSON.stringify({ type: 'ready' }));
        return;
      }
      if (!capturedFrameBytes) {
        capturedFrameBytes = data.byteLength;
        route.send(JSON.stringify({ type: 'caption', speaker: 'passenger', text: 'Where is the station?', finished: true }));
        route.send(JSON.stringify({ type: 'caption', speaker: 'assistant', text: 'You are at Msheireb.', finished: true }));
        route.send(Buffer.alloc(24_000));
        route.send(JSON.stringify({ type: 'turn-complete' }));
      }
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Start voice' }).click();
  await expect(page.getByRole('dialog', { name: 'Use the microphone?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Allow microphone' })).toBeEnabled();
  expect(await page.evaluate(() => window.metroAiTestMedia.requests)).toEqual([]);
  expect(connections).toBe(0);
  await page.getByRole('button', { name: 'Allow microphone' }).click();

  const conversation = page.getByRole('region', { name: 'Conversation' });
  await expect(conversation).toContainText('Where is the station?');
  await expect(conversation).toContainText('You are at Msheireb.');
  expect(capturedFrameBytes).toBe(1280);
  expect(await page.evaluate(() => window.metroAiTestMedia.requests)).toEqual([{
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: false,
  }]);
  expect(await page.evaluate(() => window.metroAiTestMedia.streams.flatMap(
    stream => stream.getAudioTracks().map(track => track.readyState),
  ))).toEqual(['live']);

  await page.getByRole('button', { name: 'Stop microphone' }).click();
  await expect(conversation).toHaveCount(0);
  await expect.poll(() => socketClosed).toBe(true);
  expect(await page.evaluate(() => window.metroAiTestMedia.streams.flatMap(
    stream => stream.getAudioTracks().map(track => track.readyState),
  ))).toEqual(['ended']);
});
