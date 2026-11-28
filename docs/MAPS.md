# Maps and journey handover

The kiosk and mobile companion share the deterministic transit graph and route display. Search accepts station names, supported aliases and Arabic station names. The results show direction of travel, transfers, available alternatives and the step-free information supplied by the graph. The basemap and motion can be changed independently of the journey.

## Geography and licensing

The bundled rail basemap uses OpenStreetMap station or stop-position coordinates and simplified coastline ways retrieved through the OpenStreetMap API on 2026-11-28. [Station locations](../src/maps/stationLocations.ts) record each source node identifier. [Coastline data](../src/maps/coastline.json) records each source way identifier. The Metro routes were cross-checked against [Red to Al Wakra](https://www.openstreetmap.org/relation/9573801), [Red to the airport](https://www.openstreetmap.org/relation/10402958), [Green](https://www.openstreetmap.org/relation/10403416), and [Gold](https://www.openstreetmap.org/relation/10322045). Tram positions come from the [Orange](https://www.openstreetmap.org/relation/10563807), [Pink](https://www.openstreetmap.org/relation/10563808), and [Turquoise](https://www.openstreetmap.org/relation/10563806) route areas.

OpenStreetMap geodata is available under the Open Database License. MetroAI shows OSM attribution on the map. A line between two stations is an approximate geographic link for orientation. Operational service and stop ordering are sourced separately through the [transit dataset](TRANSIT.md). Coordinates represent station complexes and sometimes platforms. Entrance locations require verified entrance data. [OpenStreetMap copyright and license](https://www.openstreetmap.org/copyright).

## Commercial maps

MapLibre uses its local style and bundled geography by default. It can load a provider style over HTTPS or from the application's own origin. Keep provider attribution visible and use an account, license, and origin-restricted public browser token appropriate for kiosk deployment. Public OpenStreetMap tiles and Nominatim are outside the default configuration.

| Variable | Purpose |
| --- | --- |
| `VITE_MAP_STYLE_NIGHT` | Provider’s MapLibre style URL for the default night map. |
| `VITE_MAP_STYLE_DAY` | Provider’s MapLibre style URL for the day map. |
| `VITE_MAP_BUILDING_SOURCE` | Optional vector source ID in the configured style. |
| `VITE_MAP_BUILDING_SOURCE_LAYER` | Optional source layer with verified building footprints and numeric metre heights. Supports `render_height` / `height` and `render_min_height` / `min_height`. |
| `VITE_PUBLIC_APP_ORIGIN` | Passenger-reachable URL origin for QR handover when the kiosk runs at a different origin. |

If the provider style fails to initialize, MapLibre loads the bundled rail map. If the device cannot initialize WebGL, the station picker and written journey directions remain available.

## Passenger transfer and walking

The QR encodes the selected station IDs, route preference and alternative position in a link to the mobile journey. The companion recalculates the selected route against its deployed graph, so results can change with a data update. The link carries no session credentials, camera data, voice data, or geolocation.

The mobile companion can request a walking path to the origin station. It requests device location only after the passenger presses the walking button and consents through the browser. A same-origin POST sends the coordinates to MetroAI's server-side walking adapter. Use HTTPS, scope provider requests to the approved Valhalla host, and keep request bodies out of access logs. The walking path ends near the station complex. The UI exposes an unavailable state if configured walking directions cannot be obtained.

Provider-specific styles, building tiles, walking routes and surveyed entrances require a deployment configuration and an acceptance check with the chosen provider. Station-level search works with the bundled transit catalog. A commercial address geocoder, indoor plans and heat-aware walking need approved geographical data and remain pending.
