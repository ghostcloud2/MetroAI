# Voice integration

MetroAI sends voice and typed questions to the kiosk's Node service over its same-origin WebSocket. Set `METROAI_VOICE_PROVIDER=local` for local speech processing and deterministic passenger guidance. If unset, the server selects Gemini when a key is configured and local otherwise. `GET /api/voice/status` reports the configured provider and available language capabilities.

## Run local speech

Install Python 3.11 or newer, then run these commands from the installed repository:

```sh
python3 scripts/setup-local-speech.py
python3 scripts/setup-piper.py
npm run build
METROAI_VOICE_PROVIDER=local HOST=127.0.0.1 PORT=3000 npm start
```

The setup commands install packages and download checksum-verified assets into the ignored `.metroai-local/` directory. At runtime Whisper Tiny runs on CPU and reads only local files. The assistant uses published fares, operating hours and the bundled transit graph. It returns an unavailable message when train times lack approved data. English supports speech input and replies. Arabic speech input receives Arabic captions. Additional languages require a configured provider that supports them.

The default English voice is Piper Kristin, trained on public-domain LibriVox recordings. When Piper is unavailable, an installed FFmpeg build with Flite can provide English audio. Local text works without either engine or a model download. The AudioWorklet forwards sound to the local host only after consent. Bounded utterances and response generation stay in memory for the session. [Whisper CPU model](https://huggingface.co/Systran/faster-whisper-tiny) · [Piper voice model card](https://huggingface.co/rhasspy/piper-voices/blob/v1.0.0/en/en_US/kristin/medium/MODEL_CARD)

## Optional Gemini Live

When Gemini is selected, the Node service opens an upstream session through the official `@google/genai` SDK. Keep `GEMINI_API_KEY` in the server environment. Set `GEMINI_LIVE_MODEL` if the deployed Google account requires a specific Live model. As of 2026-11-28, Google documents `gemini-3.8-live` as its default for low-latency dialogue. The SDK 3.x requires Node 22 or newer. [Model documentation](https://aistudio.google.com/docs/models/gemini-3.8-live) · [Google Gen AI SDK](https://github.com/googleapis/js-genai)

## Authorize a session

For a deployed kiosk, set `METROAI_PUBLIC_ORIGIN` to the exact HTTPS origin and configure Firebase Admin. The server checks the incoming Origin before upgrading and verifies an active kiosk ID token in the first WebSocket message. Tokens travel in the WebSocket body and stay out of URLs. The voice stream starts after Gemini confirms session setup.

Local provider sessions from same-host loopback are allowed by default when the Node listener is bound to loopback and no public origin is configured. To enable the same local development access while testing Gemini, set `METROAI_VOICE_LOCAL_DEV=1` and keep the Vite and Node listeners on loopback. Route deployment WebSocket upgrades through the same HTTPS origin as the kiosk.

## Gemini audio and session behavior

- The microphone control prompts for browser permission. The stream requests echo cancellation, noise suppression and automatic gain. The AudioWorklet resamples locally to 16 kHz mono PCM. Gemini returns 24 kHz audio.
- Conversation state drives listening, thinking and speaking animations. The avatar mouth level comes from the local playback signal. Gemini interruption events clear queued audio. Gemini also returns input and output captions.
- Typed questions work without requesting the microphone. Gemini still generates native audio upstream, and the Node bridge forwards its captions to the browser.
- The bridge makes at most two resume attempts using the most recent resumable provider handle, stored in memory. A reconnect can lose an in-progress turn. A passenger can start a new session after a failed resume or eight minutes of wall time. Sessions expire after 90 seconds without passenger transcription or typed input. Ending the session closes the socket, stops browser microphone tracks and clears in-memory captions.
- Google lists Arabic, English, Hindi, Urdu, Malayalam, Tamil, Nepali, Bengali, Filipino, Swahili and French. The passenger can specify a language or use automatic mode. [Live API audio and language guidance](https://aistudio.google.com/docs/live-api/capabilities) · [Session management](https://aistudio.google.com/docs/live-api/session-management)

## Tool boundaries

The server validates tool names and input shapes. Station search, graph routing, map focus and passenger information use the same station and operating data available to touch users. The map receives only validated station or journey IDs. Departure availability comes from the configured adapter. When a feed is unavailable, the tool returns that status. [Live API tool handling](https://aistudio.google.com/docs/live-api/tools)

## Verification

The transport tests open a real local browser-compatible WebSocket server and replace the upstream SDK with controlled test events. They cover origin and kiosk checks, text and microphone modes, PCM forwarding, captions, interruption, map tool validation and the missing-credential state. The AudioWorklet tests exercise PCM output at 16, 44.1 and 48 kHz.

The Playwright test uses Chromium's fake microphone and a controlled WebSocket response. It verifies the consent boundary, real browser AudioWorklet frames, captions and track cleanup.

Physical microphone and speaker behavior, Google account access, Gemini responses, dialect quality and recovery against the live service require verification on a provisioned kiosk. MetroAI does not persist raw audio or transcripts. The service can retain resumable context after MetroAI clears its application state. Review the account's Gemini data-use and retention terms before enrolling a public kiosk. [Google API terms](https://ai.google.dev/gemini-api/terms)
