# Implementation tracker

Repository visibility is private. MetroAI remains an independent prototype.

**Implemented** means the code is integrated. **Verified** means an identified test passed within its stated scope. **Blocked** means an external approval, asset, dataset, credential, or physical test is required. **Pending** means development or verification remains.

| Phase | Current status | Evidence and limits |
|---|---|---|
| 1. Spatial interface | Implemented and browser-verified | Responsive kiosk, Qatar clock, station selection by enrollment, language menu, camera-free services and Arabic RTL. Full UI localization beyond Arabic and English is pending. |
| 2. Digital human | Implemented and rendered in Chromium | Interactive development avatar, idle, greet, listening, thinking, speaking and pointing states. Configurable rigged GLB. Production human asset and realistic viseme tuning are blocked on asset selection and physical review. |
| 3. Passenger awareness | Implemented, simulated-camera verification | MediaPipe inference runs locally with the prepared WASM/model. Dwell and departure behavior unit-tested. Chromium with a generated camera stream exercised detection. Physical setup, group behavior and privacy review remain pending. |
| 4. Gemini Live | Implemented, local protocol and audio verification | Server SDK, real browser AudioWorklet code, captions, text fallback, barge-in, validated functions, bounded session resumption and Firebase kiosk authorization. Authorized Gemini round-trip and spoken language quality remain unverified. |
| 5. Maps | Implemented and browser-verified with bundled geography | Local MapLibre basemap, OSM attribution, stations, interchanges, route emphasis and optional day/night commercial styles, building source and Valhalla. Commercial provider, verified entrances/exits and complete POI coverage are blocked. |
| 6. Transit network | Implemented and verified against tests and sources | 37 Metro and six operating Tram stations in the routable dataset. Branches, direction, interchange and alternatives tested. Metrolink and Metroexpress remain source-linked guidance. Dynamic step-free facility status is unavailable. |
| 7. Realtime operations | Adapter implemented and tested with fixtures, operator feed blocked | GTFS static importer, GTFS Realtime, freshness and cancellation handling, source labels, published hours, and dated notices. No authorized production feed. Full per-platform, first/last, Ramadan and public holiday timetables are pending verified inputs. |
| 8. Passenger features | Partially implemented | QR handover, mobile companion, ordinary walking provider boundary, offline shell, fare guidance, station assistance requests, kiosk feedback and accessibility/lost-item guidance. Floor plans, heat routing, tourism data, visual interpretation, staff translation and lost-item reporting are pending. |
| 9. Enterprise | Partially implemented, checked in Firebase emulators | Tenant-scoped station records, device enrollment, operator dashboard, notice publishing, assistance queue and feedback totals. Firebase emulator rules and Chromium cover tenant isolation, notice delivery, assistance status and feedback. Production Firebase provisioning, full device management, knowledge management, real usage analytics, billing, platform administration and entitlements are pending. |
| 10. Verification | Verified locally and configured for CI | Clean install, build, types, lint, Vitest, Playwright, emulator rules and dependency audit passed within their recorded test scopes. Physical kiosk validation and deployed provider acceptance are pending. |

## External dependencies

- Licensed human rig and rights for intended use.
- Authorized Qatar Rail static/realtime operator feeds, current operating notices, facility data and floor plans.
- Approved Gemini credentials and Firebase project, with accounts and roles provisioned.
- Commercially approved vector tiles and optional Valhalla deployment.
- Representative kiosk hardware and site-specific privacy, security and accessibility review.

See the [roadmap](ROADMAP.md) for work remaining across all ten phases and [testing](TESTING.md) for commands and evidence.
