# Architecture

MetroAI serves two browser experiences from one React and TypeScript application. The passenger root renders the responsive kiosk and accepts a QR journey link carrying station IDs. The operator route loads separately and uses Firebase Authentication and Firestore rules. Vite builds the browser assets, while Node serves those assets and same-origin provider APIs.

| Component | Responsibility |
|---|---|
| Passenger kiosk | Qatar clock, language selection, explicit microphone and camera controls, voice captions, passenger services and session reset |
| Spatial scene | Animated Canvas 2D portrait with optional Three.js GLB guide, driven by conversation and optional presence |
| Local presence | Browser-only MediaPipe inference, sustained-person gate, departure signal and camera cleanup |
| Journey planner | Deterministic Metro and Tram topology, route alternatives, MapLibre, and QR handover |
| Operational adapters | Authorized GTFS schedule and GTFS-Realtime departures, freshness checks and Valhalla pedestrian routing |
| Voice WebSocket | Origin and kiosk authorization, bounded PCM session, local CPU speech or optional Google GenAI SDK, with validated transit functions |
| Operator workspace | Firebase email sign-in, tenant-scoped station configuration and transactional station announcements, assistance queue and feedback counters |
| Offline shell | Build-versioned first-party assets, local transit graph and camera-free guidance after a successful initial load |

## Key flows

A station selection reaches the deterministic transit graph. The same route function serves the kiosk and Gemini tools. The map uses geographic station data, while line connectors describe route topology. A QR handover recomputes the route on the passenger device from the station IDs and route preference.

A microphone session starts after explicit passenger consent. An AudioWorklet captures PCM, and a same-origin WebSocket relays bounded audio to the configured local or Gemini provider. Captions, audio playback and validated map actions return to the browser. The avatar reads the voice state and output audio level. Disconnects and departure clear local conversation state.

Departure requests validate the station against the graph. An authorized feed can supply published predictions and alerts. If the feed is unavailable or stale, the server uses the authorized schedule while its effective period applies. Both sources are optional, and the UI displays their provenance.

The operator's Firebase identity, claims and active membership grant scoped station access. Published notices use a sanitized passenger-facing document distinct from the operator record. Firebase Admin applies the same active kiosk membership and station check before remote voice authorization.
