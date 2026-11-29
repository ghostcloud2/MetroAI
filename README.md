# MetroAI Spatial Intelligence

MetroAI is an independent passenger kiosk and mobile journey companion for Doha Metro and Lusail Tram. It is unaffiliated with Qatar Rail. The repository is private.

The kiosk includes a photorealistic animated digital guide, a Qatar local clock, a camera-free journey planner, station-by-station bus connections, verified fare and service guidance, and a locally hosted passenger assistant with optional Gemini Live. Journey planning and published guidance work without credentials. Live departures require an authorized feed and are marked unavailable when no applicable feed or schedule is configured.

## Open the preview

In the Codex conversation where MetroAI is running, open **+ → Desktop** in the right panel and select the **MetroAI Spatial Intelligence** tab in Chrome. If the tab is missing, enter `http://127.0.0.1:3000/` in Chrome inside that Desktop panel. The address points to the machine where MetroAI is running.

To run the production preview on your own machine, use Node 22.12 or newer and run these commands from the repository:

```sh
npm ci
npm run build
HOST=127.0.0.1 PORT=3000 npm start
```

While the server is running on your machine, [open MetroAI in your browser](http://127.0.0.1:3000/). Use this production preview to check offline behavior.

## Run locally

Use Node 22.12 or later and npm.

```sh
npm ci
npm run dev:server
```

In a second terminal:

```sh
npm run dev
```

Open the Vite URL. Optional configuration is documented in [.env.example](.env.example). See the [local speech setup](docs/VOICE.md#run-local-speech) to enable microphone input and spoken replies without provider credentials.

## Project documentation

- [Implementation tracker](docs/IMPLEMENTATION_STATUS.md) and [roadmap](docs/ROADMAP.md)
- [Architecture](docs/ARCHITECTURE.md), [deployment](docs/DEPLOYMENT.md), and [testing](docs/TESTING.md)
- [Security](docs/SECURITY.md), [privacy](docs/PRIVACY.md), and [database](docs/DATABASE.md)
- [Integrations and GTFS setup](docs/INTEGRATIONS.md), [transit sources](docs/TRANSIT.md), [bus connections](docs/BUS.md), [maps](docs/MAPS.md), [avatar and presence](docs/SPATIAL.md), and [Gemini Live](docs/VOICE.md)
