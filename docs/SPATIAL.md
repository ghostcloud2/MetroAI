# Spatial scene and local presence

The kiosk renders an original, procedural digital guide and station environment in WebGL through React Three Fiber, Drei and Three.js. The guide uses a hierarchical rig with independently controlled head, eyes, brows, shoulders, elbows and hands. Its interaction states drive eye and head movement, blinking, breathing, expression and gestures. Speaking uses the measured playback envelope to animate the jaw and lips. Phoneme-specific visemes and photorealistic facial motion remain pending. Touch and keyboard controls remain available if WebGL is unavailable.

## Replace the development guide

Select a GLB whose rights cover your deployment, including embedded textures, models and animations. Record its source, copyright, permitted uses and license in your deployment inventory. Export a self-contained GLB facing positive Z with feet on the ground. Place it under `public/avatars/`, set `VITE_AVATAR_GLB=/avatars/guide.glb` and rebuild. The loader normalizes the height and ground plane. A failed load falls back to the development guide.

The recommended clips are `Idle`, `Welcome`, `Listen`, `Think`, `Speak` and `Point`. Names are case-insensitive. Welcome and Point are single gestures. Other clips loop and blend over 260 ms. Provide `jawOpen` or `MouthOpen` and `eyeBlink` or `Blink` morph targets. Use a node named `HeadGaze` or `head_gaze` for additive horizontal gaze and leave that node unkeyed in your clips. Leave the two runtime-controlled morphs unkeyed as well. Use native GLB geometry and browser-readable textures. External Draco and Meshopt decoders are disabled. Review all states with reduced motion on and off before deployment.

## Enable local camera presence

Run `npm run presence:setup` after installing packages, then build. The setup script copies the installed MediaPipe WASM runtime and downloads the versioned EfficientDet-Lite0 int8 model. It checks the model’s published SHA-256 hash before deployment. For an offline build, pass a previously downloaded model with `npm run presence:setup -- /path/to/model.tflite`. Serve the assets from the application's own origin. This feature requires HTTPS or localhost and browser camera permission. The camera initializes only after the camera control is selected.

Only bounding boxes for the general `person` category are processed. No captured frames leave the browser. The gate uses a fixed positional anchor for dwell, suppresses distant and peripheral detections, and reports a stable arrival after 1.75 seconds and departure after 4 seconds without sustained occupancy. It can count up to six visible people. Avatar gaze uses a horizontal estimate only when exactly one stable passenger is visible. It does not create identities or retain frames. A hidden page, closed page, camera disconnect or explicit disable releases the camera. Travelers can use the kiosk through touch with camera access disabled.

The MediaPipe runtime and detector model are available under Apache-2.0. The setup script ships the license text with generated assets. [MediaPipe](https://github.com/google-ai-edge/mediapipe) · [EfficientDet-Lite0 model card and checksum](https://huggingface.co/litert-community/MediaPipe-ObjectDetector-EfficientDet-Lite0)

## Verification

The dwell tests cover arrival, departure, passing traffic, distant detections, multiple people and stale frames. Chromium with a simulated media-device video file verified real WebAssembly inference, arrival, departure and camera shutdown on 2026-11-28. Chromium also rendered the development scene and a locally generated GLB replacement in reduced-motion mode. The replacement check covered asset loading, sizing and rendering. Full performance and animation verification still require the selected model and kiosk hardware.
