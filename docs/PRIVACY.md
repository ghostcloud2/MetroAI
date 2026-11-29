# Passenger privacy

- The kiosk is usable entirely through touch or keyboard. The camera starts only on request and MediaPipe runs on the device. Camera frames and face or pose detections are never transmitted, recorded, or used to identify a person. Presence retains only transient detection timing and position for avatar orientation.
- The microphone starts only after the passenger approves the dialog and grants browser permission. With the local provider, speech audio and typed text are processed by the kiosk’s Node host. When a kiosk runs on a separate screen, browser audio travels to that host over the same-origin WebSocket. The optional Gemini provider relays audio and assistant text to Google and may resume using transient server-memory handles. MetroAI does not maintain recordings or a conversation database. Google processing and retention depend on the project and selected service terms.
- Ending a session or a detected departure clears the UI's conversation state and closes its voice session. Kiosk login represents the provisioned device and is distinct from the passenger conversation.
- Walking directions request browser geolocation only through the passenger action. Coordinates flow to the configured routing provider. The API uses a POST body to keep coordinates out of URLs. Keep request bodies out of logs. The map provider may receive tile requests under its own terms.
- A rail QR journey link contains public station IDs and route preference. A bus handover link contains a public rail station ID and an optional mapped bus stop ID. It carries no profile, last known location, transcript or authentication token.
- An assistance request sends a fixed request category, station and kiosk assignment to the assigned operator. Feedback records a device-level counter without passenger identifiers.
- Offline caching stores first-party application assets. The application does not collect analytics, biometrics or passenger video.

Public deployment requires a review of actual hosting, provider terms, operator retention and signage. Physical camera placement and dwell tuning should be verified in the kiosk setting.
