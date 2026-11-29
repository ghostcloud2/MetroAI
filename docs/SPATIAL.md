# Spatial scene and local presence

The default guide uses an original, AI-generated portrait of a fictional woman. The same-origin WebP is rendered through Canvas 2D, which supports the shared kiosk preview with WebGL disabled. The portrait fills approximately three-quarters of the landscape stage. Portrait and mobile layouts place it above passenger controls.

The renderer animates breathing, blinking, subtle head motion and speaking. Playback amplitude drives the mouth, and local pointer or presence information guides subtle orientation. Reduced-motion mode removes idle movement. The portrait uses deformation of a single image. A replacement portrait needs matching dimensions and recalibrated landmarks in `src/spatial/portraitMotion.ts`. Phoneme-specific visemes and video tracking remain pending.

The optional WebGL scene uses React Three Fiber, Drei and Three.js for a rigged GLB guide. The procedural WebGL guide provides a fallback if the image or configured model cannot be loaded. Touch and keyboard controls remain accessible when graphics are unavailable.

## Replace the development guide

Select a GLB whose rights cover your deployment, including embedded textures, models and animations. Record its source, copyright, permitted uses and license in your deployment inventory. Export a self-contained GLB facing positive Z with feet on the ground. Place it under `public/avatars/`, set `VITE_AVATAR_GLB=/avatars/guide.glb` and rebuild. The loader normalizes the height and ground plane. A failed GLB load uses the procedural WebGL guide.

The recommended clips are `Idle`, `Welcome`, `Listen`, `Think`, `Speak` and `Point`. Names are case-insensitive. Welcome and Point are single gestures. Other clips loop and blend over 260 ms. Provide `jawOpen` or `MouthOpen` and `eyeBlink` or `Blink` morph targets. Use a node named `HeadGaze` or `head_gaze` for additive horizontal gaze and leave that node unkeyed in your clips. Leave the two runtime-controlled morphs unkeyed as well. Use native GLB geometry and browser-readable textures. External Draco and Meshopt decoders are disabled. Review all states with reduced motion on and off before deployment.

## Enable local camera presence

Run `npm run presence:setup` after installing packages, then build. The setup script copies the installed MediaPipe WASM runtime and downloads the versioned EfficientDet-Lite0 int8 model. It checks the model’s published SHA-256 hash before deployment. For an offline build, pass a previously downloaded model with `npm run presence:setup -- /path/to/model.tflite`. Serve the assets from the application's own origin. This feature requires HTTPS or localhost and browser camera permission. The camera initializes only after the camera control is selected.

Only bounding boxes for the general `person` category are processed. No captured frames leave the browser. The gate uses a fixed positional anchor for dwell, suppresses distant and peripheral detections, and reports a stable arrival after 1.75 seconds and departure after 4 seconds without sustained occupancy. It can count up to six visible people. Avatar gaze uses a horizontal estimate only when exactly one stable passenger is visible. It does not create identities or retain frames. A hidden page, closed page, camera disconnect or explicit disable releases the camera. Travelers can use the kiosk through touch with camera access disabled.

The MediaPipe runtime and detector model are available under Apache-2.0. The setup script ships the license text with generated assets. [MediaPipe](https://github.com/google-ai-edge/mediapipe) · [EfficientDet-Lite0 model card and checksum](https://huggingface.co/litert-community/MediaPipe-ObjectDetector-EfficientDet-Lite0)

## Verification

The dwell tests cover arrival, departure, passing traffic, distant detections, multiple people and stale frames. Chromium with a simulated media-device video file verified real WebAssembly inference, arrival, departure and camera shutdown on 2026-11-28. Chromium also rendered the development scene and a locally generated GLB replacement in reduced-motion mode. The replacement check covered asset loading, sizing and rendering. Full performance and animation verification still require the selected model and kiosk hardware.
