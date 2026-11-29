# Maps and journey handover

The kiosk and mobile companion share the deterministic transit graph and route display. Search accepts station names, supported aliases and Arabic station names. The results show direction of travel, transfers, available alternatives and the step-free information supplied by the graph. The basemap and motion can be changed independently of the journey.

## Geography and licensing

MetroAI serves a local snapshot of OpenStreetMap geography covering Doha, Al Rayyan, Al Wakra, the airport and Lusail. The extract includes selected road classes, water, parks, building footprints and named places. Both the MapLibre and Canvas2D renderers use this same asset. MapLibre extrudes buildings where the extract supplies a usable height. The app caches the snapshot for offline journeys after its first successful load. Source and extraction metadata accompany the GeoJSON. [Bundled geography](../public/maps/doha-basemap.geojson).

The track overlay uses station and stop-position coordinates with per-segment track geometry from OpenStreetMap. The planned Purple line uses the official network diagram for station order and mapped light rail ways for the corridor. Geometry records flag any schematic approximation when track evidence is missing. [Red to Al Wakra](https://www.openstreetmap.org/relation/9573801), [Red to the airport](https://www.openstreetmap.org/relation/10402958), [Green](https://www.openstreetmap.org/relation/10403416), [Gold](https://www.openstreetmap.org/relation/10322045), [Orange](https://www.openstreetmap.org/relation/10563807), [Pink](https://www.openstreetmap.org/relation/10563808), [Turquoise](https://www.openstreetmap.org/relation/10563806), [official Lusail Tram diagram](https://mot.gov.qa/sites/default/files/news/en/lusail%20tram%20lines.pdf), [track geometry and provenance](../src/maps/trackGeometry.json), [station locations](../src/maps/stationLocations.ts), [transit dataset](TRANSIT.md).

The legend shows all Metro and Tram lines and identifies the two Red Line branches. Passengers can toggle each line independently while keeping the planned journey visible. Solid strokes denote published service, dashes denote suspended sections, and dots denote planned service. Service categories come from the verified transit catalogue. Station coordinates represent station complexes or platforms. [OpenStreetMap contributors and Open Database License](https://www.openstreetmap.org/copyright).

## Commercial maps

MapLibre uses its local style and bundled geography by default. It can load a provider style over HTTPS or from the application's own origin. Keep provider attribution visible and use an account, license, and origin-restricted public browser token appropriate for kiosk deployment. Public OpenStreetMap tiles and Nominatim are outside the default configuration.

| Variable | Purpose |
| --- | --- |
| `VITE_MAP_STYLE_NIGHT` | Provider’s MapLibre style URL for the default night map. |
| `VITE_MAP_STYLE_DAY` | Provider’s MapLibre style URL for the day map. |
| `VITE_MAP_BUILDING_SOURCE` | Optional vector source ID in the configured style. |
| `VITE_MAP_BUILDING_SOURCE_LAYER` | Optional source layer with verified building footprints and numeric metre heights. Supports `render_height` / `height` and `render_min_height` / `min_height`. |
| `VITE_PUBLIC_APP_ORIGIN` | Passenger-reachable URL origin for QR handover when the kiosk runs at a different origin. |

If the provider style fails to initialize, MapLibre loads the bundled rail map. If the device cannot initialize WebGL, the same bundled streets, landmarks, routes and stations render in Canvas2D. Passengers can pan, zoom or focus a station from the keyboard-accessible selector.

## Nearby bus stops

Passengers can show nearby bus stop markers in the journey planner or open the map from the bus connections panel. The planner scopes the overlay to the journey endpoints or a rail station selected on the map. Both renderers support selecting a stop from the map and from the keyboard-accessible menu. Selecting a stop frames it with its associated rail station. The overlay shows up to eight of the closest mapped positions per selected station within 800 metres and also shows any valid shared stop.

Bus markers use a separate OpenStreetMap snapshot. The map identifies the mapped stop, provides a link to the source object and displays straight-line distance from the associated rail station. Mapped stops carry unverified service status. Confirm the active stop, route and departure with the bus operator. [Bus stop snapshot and provenance](../src/bus/osmBusStops.json).

## Passenger transfer and walking

The QR encodes the selected station IDs, route preference and alternative position in a link to the mobile journey. The companion recalculates the selected route against its deployed graph, so results can change with a data update. The link carries no session credentials, camera data, voice data, or geolocation.

The mobile companion can request a walking path to the origin station. It requests device location only after the passenger presses the walking button and consents through the browser. A same-origin POST sends the coordinates to MetroAI's server-side walking adapter. Use HTTPS, scope provider requests to the approved Valhalla host, and keep request bodies out of access logs. The walking path ends near the station complex. The UI exposes an unavailable state if configured walking directions cannot be obtained.

Provider-specific styles, building tiles, walking routes and surveyed entrances require a deployment configuration and an acceptance check with the chosen provider. Station-level search works with the bundled transit catalog. A commercial address geocoder, indoor plans and heat-aware walking need approved geographical data and remain pending.

## Refresh the local basemap

Use GDAL 3.10 or newer with its Python bindings to regenerate the selected basemap data from a Qatar PBF extract. Use the date the extract was retrieved. The GeoJSON stores the source URL, source hash and ODbL license information, and the exporter preserves the source element ID on each mapped feature.

```sh
python3 scripts/extract-osm-basemap.py qatar.osm.pbf public/maps/doha-basemap.geojson --retrieved YYYY-MM-DD
```

The default map uses the 2026-11-29 extract with 7,292 features. This includes 5,220 road ways, 1,200 building footprints, 480 parks and green areas, 94 named places, 105 coastline ways, and 193 water features. The offshore fill comes from the OSM coastline. The selected data supports the entire rail network in the app. [Qatar extract](https://download.openstreetmap.fr/extracts/asia/qatar-latest.osm.pbf) · [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/)
