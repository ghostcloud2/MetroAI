# Rail and bus connections

Open **Bus connections** from the passenger screen. The view starts at the kiosk station and can switch to every Doha Metro and Lusail Tram station in the rail catalog. The entry also works through typed questions and the configured voice provider. Rail lines and linked Metro–Tram interchanges show their published service status.

The 2026-11-29 snapshot includes 136 Mowasalat routes and named boardings at 36 Metro stations. Every Metro station has published or mapped connection information. The White Palace currently has mapped stops, with operator boarding details unavailable.

A station profile brings together three sources.

- **Operator-published routes** show the route identifier, feeder or public bus type, and published boarding information where available. Each record links to its source. See the [route verification notes](BUS_SOURCES.md).
- **Formal bus terminals** use the Qatar Ministry of Transport directory. The directory distinguishes a connected facility, a facility near the rail station, and a terminal in the station's broader area. [Ministry of Transport bus station directory](https://www.mot.gov.qa/en/land-transport/public-bus-infrastructure-program/bus-stations)
- **Nearby mapped bus stops** use the local OpenStreetMap snapshot. Distances are measured in a straight line between mapped points. An OpenStreetMap pin establishes a location. Operator route membership, walking access, boarding accessibility and timings require their own sources. [OpenStreetMap license and attribution](https://www.openstreetmap.org/copyright)

**Show bus stops on map** opens an interactive overlay with a station-scoped selector. The rail journey planner can also display stops near its endpoints. Both the MapLibre and Canvas 2D renderers use the same mapped stop data. Share a selected station and stop by link or QR. Handover contains public identifiers and requires a URL reachable by the receiving device.

The application provides bus connection profiles at `GET /api/bus-connections?stationId=msheireb`. An unknown rail ID returns HTTP 400. `departuresStatus` is unavailable until an authorized feed or validated schedule is integrated. **Direct bus options between stations** uses verified boardings and alightings in the operator's published stop order. It can list a direct ride with stop IDs and the number of stops, such as route 757 from Hamad International Airport T1 to Oqba Ibn Nafie. The same results are available at `GET /api/bus-rides?from=hamad-international-airport-t1&to=oqba-ibn-nafie`. Current departure times, reverse or alternative stop patterns, and timed multi-leg bus-and-rail transfers need authorized operating data.

The stop dataset can be rebuilt from the local Qatar PBF using GDAL and the [bus stop extraction script](../scripts/extract-osm-bus-stops.py). Keep the ODbL attribution and source metadata when redistributing the dataset.
