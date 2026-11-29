# Implementation tracker

Repository visibility is private. MetroAI remains an independent prototype.

**Implemented** means the code is integrated. **Verified** means an identified test passed within its stated scope. **Blocked** means an external approval, asset, dataset, credential, or physical test is required. **Pending** means development or verification remains.

| Phase | Current status | Evidence and limits |
|---|---|---|
| 1. Spatial interface | Implemented and browser-verified | Responsive kiosk, Qatar clock, station selection by enrollment, language menu, camera-free services and Arabic RTL. Full UI localization beyond Arabic and English is pending. |
| 2. Digital human | Implemented and rendered in Chromium | Photorealistic AI-generated portrait with Canvas 2D breathing, blinking, head motion and playback-envelope lip animation. A configurable rigged GLB remains available. Phoneme-specific visemes and physical kiosk review are pending. |
| 3. Passenger awareness | Implemented, simulated-camera verification | MediaPipe inference runs locally with the prepared WASM/model. Dwell and departure behavior unit-tested. Chromium with a generated camera stream exercised detection. Physical setup, group behavior and privacy review remain pending. |
| 4. Voice and text | Local and hosted providers implemented | Local Whisper recognition, local speech synthesis and deterministic passenger answers. Gemini Live remains optional with captions, barge-in, validated functions, session resumption and kiosk authorization. Full spoken language and physical kiosk testing are pending. |
| 5. Maps | Implemented and browser-verified with bundled geography | Local OpenStreetMap streets, coast, parks, places and building footprints with 93 mapped track segments. MapLibre and Canvas 2D provide interactive maps, line toggles and service status. Optional commercial styles and Valhalla remain supported. Commercial provider, verified entrances/exits and complete POI coverage are blocked. |
| 6. Transit network | Implemented and verified against tests and sources | All three Metro and four Lusail Tram lines are mapped with 37 Metro and 25 Tram catalog stops. The planner routes 37 Metro and six operating Tram stations. Branches, direction, interchange and alternatives tested. Station profiles include 136 published Metrolink and Karwa routes, mapped stops, terminal links and directional direct bus options. Metroexpress remains source-linked guidance. Dynamic step-free facility status is unavailable. |
| 7. Realtime operations | Adapter implemented and tested with fixtures, operator feed blocked | GTFS static importer, GTFS Realtime, freshness and cancellation handling, source labels, published hours, and dated notices. No authorized production feed. Full per-platform, first/last, Ramadan and public holiday timetables are pending verified inputs. |
| 8. Passenger features | Partially implemented | QR handover, mobile companion, ordinary walking provider boundary, offline shell, fare guidance, station assistance requests, kiosk feedback, bus-to-rail connection profiles and handover, and accessibility/lost-item guidance. Floor plans, heat routing, tourism data, visual interpretation, staff translation and lost-item reporting are pending. |
| 9. Enterprise | Partially implemented, checked in Firebase emulators | Tenant-scoped station records, device enrollment, operator dashboard, notice publishing, assistance queue and feedback totals. Firebase emulator rules and Chromium cover tenant isolation, notice delivery, assistance status and feedback. Production Firebase provisioning, full device management, knowledge management, real usage analytics, billing, platform administration and entitlements are pending. |
| 10. Verification | Verified locally and configured for CI | Clean install, build, types, lint, Vitest, Playwright, emulator rules and dependency audit passed within their recorded test scopes. Physical kiosk validation and deployed provider acceptance are pending. |

## External dependencies

- Licensed human rig and rights for intended use.
- Authorized Qatar Rail static/realtime operator feeds, current operating notices, facility data and floor plans.
- Approved Gemini credentials and Firebase project, with accounts and roles provisioned.
- Commercially approved vector tiles and optional Valhalla deployment.
- Representative kiosk hardware and site-specific privacy, security and accessibility review.

See the [roadmap](ROADMAP.md) for work remaining across all ten phases and [testing](TESTING.md) for commands and evidence.
