# Testing MetroAI

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit --audit-level=high
```

If needed, use `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to select an installed Chromium. The Playwright suite starts the built application and real Node API on loopback. It checks responsive layouts, Arabic direction, WebGL rendering, touch journeys, microphone consent, missing provider states, offline recovery, idle session reset, HTTP input handling, and an axe scan. Voice tests use local WebSocket doubles and generated audio. No Gemini charges or passenger data are involved.

Firestore rules have a separate emulator suite described in [database setup](DATABASE.md). Keep production credentials out of automated tests. Playwright stores screenshots, traces and other evidence under the ignored `test-results/` tree.

## Physical and provider testing

Test kiosk displays, microphones, speakers and cameras on intended hardware. Confirm noise suppression, hearing accessibility, audio interruption, actual provider connectivity and speech quality for each advertised language. Validate tile usage rights, walking coverage and GTFS trip IDs with the deployed provider. Verify Firebase enrollment and credential revocation with a dedicated test project before release.

## Browser captures

Chromium captured the [landscape kiosk](screenshots/kiosk-landscape.png), [portrait kiosk](screenshots/kiosk-portrait.png), [mobile kiosk](screenshots/kiosk-mobile.png), [journey planner](screenshots/journey-landscape.png) and [mobile handover](screenshots/journey-mobile.png). The journey uses bundled rail geography and the QR represents a local test address.

The production build warns about the lazy Three.js, MapLibre and Firebase bundles. Measure first load and graphics performance on the intended kiosk hardware.

## Verification record

Tested on Node 24.22.3 with Chromium and software WebGL on 2026-11-28.

| Check | Result |
|---|---|
| Fresh dependency installation, ESLint, TypeScript, production build | Passed |
| Vitest | 47 tests passed across routing, handover, presence, GTFS, provider failure and voice transport |
| Playwright passenger suite | 10 tests passed, followed by two passing focused checks for strengthened mobile map readiness and idle session reset |
| Firebase rules emulator | Nine tests passed |
| Firebase browser integration | One test passed from enrollment through notice publication and withdrawal, assistance acknowledgement and resolution, and one recorded feedback vote |
| npm audit | Zero reported dependency vulnerabilities at verification time |
| Accessibility automation | Zero axe WCAG A/AA and WCAG 2.1 AA violations on the tested kiosk landing screen |
| MediaPipe and GLB browser check | Real local inference with generated video and a test GLB. Physical hardware was unavailable. |


## Local speech and graphics

With the [local speech engines installed](VOICE.md#run-local-speech), Chromium used a synthetic microphone recording to ask about ticket prices. The running Node service recognized the question with Whisper, opened fare guidance, and returned Piper audio. The portrait entered its speaking state during playback.

Chromium with WebGL disabled verified the Canvas 2D portrait, portrait coverage, the local map, keyboard station selection and zoom. The no-WebGL path renders the same bundled streets, landmarks and route data, including the seven-line legend and its service statuses. Both renderers retain OpenStreetMap attribution.
