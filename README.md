# MetroAI Spatial Intelligence

MetroAI is an independent passenger kiosk and mobile journey companion for Doha Metro and Lusail Tram. It is unaffiliated with Qatar Rail. The repository is private.

The kiosk includes a photorealistic animated digital guide, a Qatar local clock, a camera-free journey planner, station-by-station bus connections, verified fare and service guidance, and a locally hosted passenger assistant with optional Gemini Live. Journey planning and published guidance work without credentials. Live departures require an authorized feed and are marked unavailable when no applicable feed or schedule is configured.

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

Open the Vite URL. For a production build, run `npm run build` followed by `npm start` and open the Node server URL. Optional configuration is documented in [.env.example](.env.example). See the [local speech setup](docs/VOICE.md#run-local-speech) to enable microphone input and spoken replies without provider credentials. Use the production build to check offline behavior.

## Project documentation

- [Implementation tracker](docs/IMPLEMENTATION_STATUS.md) and [roadmap](docs/ROADMAP.md)
- [Architecture](docs/ARCHITECTURE.md), [deployment](docs/DEPLOYMENT.md), and [testing](docs/TESTING.md)
- [Security](docs/SECURITY.md), [privacy](docs/PRIVACY.md), and [database](docs/DATABASE.md)
- [Integrations and GTFS setup](docs/INTEGRATIONS.md), [transit sources](docs/TRANSIT.md), [bus connections](docs/BUS.md), [maps](docs/MAPS.md), [avatar and presence](docs/SPATIAL.md), and [Gemini Live](docs/VOICE.md)
