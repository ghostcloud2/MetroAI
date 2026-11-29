import { Marker } from 'maplibre-gl'
import type { LayerSpecification, LngLatBounds, Map as MapInstance } from 'maplibre-gl'
import type { Feature, Point } from 'geojson'
import { basemapPlaces, emptyBasemap, isRailLabel, majorRoadClasses, mapColors, placeMinZoom } from './basemap'
import type { Basemap, BasemapProperties, MapTheme } from './basemap'

export const basemapSource = 'metroai-osm-basemap'

export function addBasemap(map: MapInstance, theme: MapTheme) {
  const colors = mapColors[theme]
  map.addSource(basemapSource, { type: 'geojson', data: emptyBasemap, maxzoom: 16 })
  const layers: LayerSpecification[] = [
    {
      id: 'metroai-osm-land', type: 'fill', source: basemapSource,
      filter: ['==', ['get', 'kind'], 'land'],
      paint: { 'fill-color': colors.land },
    },
    {
      id: 'metroai-osm-water', type: 'fill', source: basemapSource,
      filter: ['==', ['get', 'kind'], 'water'],
      paint: { 'fill-color': colors.water, 'fill-outline-color': colors.coast },
    },
    {
      id: 'metroai-osm-coast', type: 'line', source: basemapSource,
      filter: ['==', ['get', 'kind'], 'coastline'],
      paint: { 'line-color': colors.coast, 'line-width': 1 },
    },
    {
      id: 'metroai-osm-park', type: 'fill', source: basemapSource,
      filter: ['==', ['get', 'kind'], 'park'],
      paint: { 'fill-color': colors.park },
    },
    {
      id: 'metroai-osm-buildings', type: 'fill', source: basemapSource, minzoom: 13.4,
      filter: ['==', ['get', 'kind'], 'building'],
      paint: { 'fill-color': colors.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13.4, 0.3, 15, 0.87] },
    },
    {
      id: 'metroai-osm-minor-roads', type: 'line', source: basemapSource, minzoom: 10.8,
      filter: ['all', ['==', ['get', 'kind'], 'road'], ['!', ['in', ['get', 'class'], ['literal', majorRoadClasses]]]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colors.minorRoad, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.35, 16, 2] },
    },
    {
      id: 'metroai-osm-major-road-outline', type: 'line', source: basemapSource,
      filter: ['all', ['==', ['get', 'kind'], 'road'], ['in', ['get', 'class'], ['literal', majorRoadClasses]]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colors.roadOutline, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 13, 2.4, 16, 7] },
    },
    {
      id: 'metroai-osm-major-roads', type: 'line', source: basemapSource,
      filter: ['all', ['==', ['get', 'kind'], 'road'], ['in', ['get', 'class'], ['literal', majorRoadClasses]]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colors.majorRoad, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.4, 13, 1.75, 16, 5.7] },
    },
    {
      id: 'metroai-osm-buildings-height', type: 'fill-extrusion', source: basemapSource, minzoom: 15,
      filter: ['all', ['==', ['get', 'kind'], 'building'], ['>', ['to-number', ['get', 'height'], 0], 0]],
      paint: {
        'fill-extrusion-color': colors.building3d,
        'fill-extrusion-height': ['to-number', ['get', 'height'], 0],
        'fill-extrusion-opacity': 0.82,
      },
    },
  ]
  for (const layer of layers) map.addLayer(layer)
}

const maximumPlaceMarkers = 15

function visiblePlaces(
  locations: Feature<Point, BasemapProperties>[],
  bounds: LngLatBounds,
  zoom: number,
  map: MapInstance,
) {
  const occupied: { x: number; y: number }[] = []
  return locations.filter((feature) => {
    if (occupied.length >= maximumPlaceMarkers || zoom < placeMinZoom(feature.properties.class)) return false
    const point: [number, number] = [feature.geometry.coordinates[0], feature.geometry.coordinates[1]]
    if (!bounds.contains(point)) return false
    const pixels = map.project(point)
    if (occupied.some(({ x, y }) => Math.abs(x - pixels.x) < 85 && Math.abs(y - pixels.y) < 32)) return false
    occupied.push(pixels)
    return true
  })
}

export function showBasemapLabels(map: MapInstance, basemap: Basemap, arabic: boolean, theme: MapTheme): () => void {
  const locations = basemapPlaces(basemap)
  const markers = new Map<Feature<Point, BasemapProperties>, Marker>()

  function updateMarkers() {
    const visible = new Set(visiblePlaces(locations, map.getBounds(), map.getZoom(), map))
    for (const [feature, marker] of markers) {
      if (visible.has(feature)) continue
      marker.remove()
      markers.delete(feature)
    }
    for (const feature of visible) {
      if (markers.has(feature)) continue
      const { name, nameAr } = feature.properties
      const stationLabel = isRailLabel(feature.properties.class)
      const element = document.createElement('div')
      element.className = 'station-map-place-name'
      element.dir = 'auto'
      element.setAttribute('aria-hidden', 'true')
      element.style.color = stationLabel ? mapColors[theme].stationLabel : mapColors[theme].label
      element.style.setProperty('--map-label-halo', mapColors[theme].labelHalo)
      element.textContent = (arabic ? nameAr || name : name || nameAr) ?? ''
      const marker = new Marker({ element, anchor: 'center', offset: stationLabel ? [0, -11] : [0, 0] })
        .setLngLat([feature.geometry.coordinates[0], feature.geometry.coordinates[1]])
        .addTo(map)
      markers.set(feature, marker)
    }
  }

  updateMarkers()
  map.on('moveend', updateMarkers)
  return () => {
    map.off('moveend', updateMarkers)
    for (const marker of markers.values()) marker.remove()
  }
}
