# External integrations

| Integration | Setup | Behavior without access |
|---|---|---|
| Google Gemini Live | Server Gemini API key, documented model and kiosk authorization | Local station and topic text assistance and all touch services |
| Firebase Authentication and Firestore | Provision a project and named device accounts, deploy the rules and indexes | Passenger app and bundled guidance remain available |
| MapLibre with OSM-derived geography | Local attributed map or licensed vector style for basemap and optional buildings | Local network map and route instructions |
| Valhalla | Configure an authorized HTTPS route endpoint and optional server-side bearer credential | Walking directions report unavailable |
| GTFS schedule and GTFS-Realtime | Obtain operator-approved static and live feeds, map their stop IDs, and declare an effective range | Departure panel reports unavailable |
| OpenTripPlanner | Requires an authorized, validated GTFS dataset and suitable walking network | Local deterministic Metro and Tram routing remains available |

## GTFS static schedule

Prepare a JSON mapping file with a provider label and verified GTFS stop-to-station bindings. Fields below illustrate the format and do not represent operational values.

```json
{"source":"Authorized source title","stops":{"msheireb":[{"stopId":"operator-stop-id","platform":"Approved platform label"}]}}
```

Import an operator-approved archive. The last date is exclusive in Qatar local time. The importer processes service calendars, additions, removals and after-midnight service-day times. It rejects frequency-based GTFS schedules, which require a dedicated adapter.

```sh
npm run gtfs:import -- authorized-feed.zip authorized-bindings.json YYYY-MM-DD YYYY-MM-DD operations.json
```

Set `METROAI_OPERATIONAL_DATA` to the resulting file. Update before its expiry. The station bindings and known trip headsigns are required to label Realtime predictions. Store authorized input separately from the source repository unless redistribution is permitted.

## GTFS-Realtime

Configure `GTFS_REALTIME_URL` for the approved full-dataset GTFS-Realtime protobuf endpoint, and `GTFS_REALTIME_BEARER` if required. The backend uses fresh absolute departure timestamps. It suppresses cancelled trips from scheduled fallback, presents prediction uncertainty as estimated, and only displays matched trip headsigns and verified platform mappings. The current adapter handles trip updates and applicable station or network-wide alerts from one endpoint. It omits predictions with only relative delays or unmapped stop identifiers. It does not infer a countdown or guarantee schedule completeness.

## Valhalla

Set `VALHALLA_ROUTE_URL` to the approved HTTPS `/route` endpoint. The server submits a pedestrian request and decodes the resulting polyline into GeoJSON. This adapter uses ordinary pedestrian costing. Heat, shade, accessibility and indoor routing require additional verified inputs.
