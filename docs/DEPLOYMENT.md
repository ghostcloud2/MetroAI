# Deployment

Run Node 22.12 or newer on a host that can serve the built application and sustain WebSocket upgrades. Use HTTPS for browsers to grant microphone, camera and geolocation access. Behind a reverse proxy, forward the original `Origin` header and WebSocket upgrades to `/api/voice`. Set `METROAI_PUBLIC_ORIGIN` to the exact externally served HTTPS origin, with no trailing slash. Set `HOST=0.0.0.0` when the platform requires an external listener, or retain loopback for a local reverse proxy.

1. Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.
2. Supply optional public `VITE_*` settings at build time, then start Node with `npm start`. Supply server-only credentials as runtime secrets.
3. Check `GET /api/health`, the kiosk root, `/operator`, WebSocket connectivity, and the QR destination URL from an external device.
4. For Firebase, use a dedicated project and deploy the versioned rules and indexes after emulator checks. Enroll kiosks following [database setup](DATABASE.md).
5. Configure only authorized map, routing and transit providers. Check source dates and confirm operational updates with Qatar Rail before an installation.

For an indoor kiosk set the station from Firebase kiosk enrollment or the `VITE_STATION_ID` development default. Use a kiosk browser policy that allows camera and microphone prompts as appropriate. Supply the MediaPipe local model files for presence and a licensed rigged avatar for a public-facing deployment. Remove `METROAI_VOICE_LOCAL_DEV` from hosted environments.

The in-process HTTP ceilings and WebSocket session limits protect one instance. Add deployment-level limits before exposing a multi-replica service, and apply provider quotas on the Google and routing accounts. Keep walking request bodies out of proxy logs. The Node server serves the static JS, CSS, WASM and avatar files from `dist/`.
