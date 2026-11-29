import { useEffect, useMemo, useRef, useState } from 'react'
import { LngLatBounds, Map as MapInstance, NavigationControl, setWorkerCount, setWorkerUrl } from 'maplibre-gl'
import type { GeoJSONSource, StyleSpecification } from 'maplibre-gl'
import type { FeatureCollection, LineString, Point } from 'geojson'
import type { Journey, LineId } from '../transit'
import { getJourneyCoordinates, journeyGeometry, networkGeometry, stationGeometry } from './geometry'
import { stationLocations } from './stationLocations'
import type { WalkingRoute } from './walking'
import { getMapCopy } from './copy'
import { LocalStationMap } from './LocalStationMap'
import { emptyBasemap, loadBasemap, mapColors } from './basemap'
import type { Basemap, MapTheme } from './basemap'
import { addBasemap, basemapSource, showBasemapLabels } from './webglBasemap'
import { RailLegend } from './RailLegend'
import { busMarkerColors, BusMapControls, mapBusStops } from './BusMapControls'
import coastline from './coastline.json'
import 'maplibre-gl/dist/maplibre-gl.css'
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

setWorkerUrl(mapWorkerUrl)
setWorkerCount(1)

type MapState = 'loading' | 'local' | 'provider' | 'unavailable'

interface StationMapProps {
  journey: Journey | null
  walking: WalkingRoute | null
  focusStationId?: string
  busStationIds?: readonly string[]
  showBusStopsInitially?: boolean
  initialBusStopId?: string
  arabic: boolean
  onSelectStation: (stationId: string) => void
}

const motionSetting = '(prefers-reduced-motion: reduce)'
const routeSource = 'metroai-journey'
const walkingSource = 'metroai-walking'
const stationLayer = 'metroai-station-marker'
const busSource = 'metroai-bus-stops'
const busLayer = 'metroai-bus-stop-marker'
const routeGlow = 'metroai-journey-glow'
const railStatuses = ['planned', 'suspended', 'open'] as const
const railSource = 'metroai-network'
const hasSchematicTracks = networkGeometry.features.some((feature) => feature.properties.quality === 'schematic')
const attribution = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
const emptyLineCollection: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] }
const emptyBusCollection: FeatureCollection<Point> = { type: 'FeatureCollection', features: [] }
const networkBounds = stationGeometry.features.reduce((bounds, feature) => {
  const [longitude, latitude] = feature.geometry.coordinates
  return bounds.extend([longitude, latitude])
}, new LngLatBounds())

function fitNetwork(map: MapInstance, animate = false) {
  map.fitBounds(networkBounds, {
    padding: 27,
    maxZoom: 11.8,
    duration: animate && !window.matchMedia(motionSetting).matches ? 550 : 0,
  })
}

function localStyle(theme: MapTheme): StyleSpecification {
  return {
    version: 8,
    metadata: { 'metroai:local': true, 'metroai:theme': theme },
    sources: {},
    layers: [{
      id: 'metroai-background',
      type: 'background',
      paint: { 'background-color': mapColors[theme].land },
    }],
  }
}

function providerStyle(theme: MapTheme): string | undefined {
  const value = (theme === 'night' ? import.meta.env.VITE_MAP_STYLE_NIGHT : import.meta.env.VITE_MAP_STYLE_DAY)?.trim()
  if (!value) return undefined

  try {
    const url = new URL(value, window.location.origin)
    return url.protocol === 'https:' || url.origin === window.location.origin ? url.href : undefined
  } catch {
    return undefined
  }
}

function addLayers(map: MapInstance, theme: MapTheme, local: boolean) {
  if (local) {
    addBasemap(map, theme)
    map.addSource('metroai-shore', { type: 'geojson', data: coastline as FeatureCollection<LineString>, attribution })
    map.addLayer({
      id: 'metroai-shore', source: 'metroai-shore', type: 'line',
      paint: { 'line-color': mapColors[theme].coast, 'line-width': 1 },
    })
  } else {
    const source = import.meta.env.VITE_MAP_BUILDING_SOURCE?.trim()
    const layer = import.meta.env.VITE_MAP_BUILDING_SOURCE_LAYER?.trim()
    if (source && layer && map.getSource(source)?.type === 'vector') {
      map.addLayer({
        id: 'metroai-buildings', source, 'source-layer': layer, type: 'fill-extrusion', minzoom: 15,
        paint: {
          'fill-extrusion-color': theme === 'night' ? '#26506b' : '#acbecf',
          'fill-extrusion-height': ['max', 0, ['to-number', ['coalesce', ['get', 'render_height'], ['get', 'height']], 0]],
          'fill-extrusion-base': ['max', 0, ['to-number', ['coalesce', ['get', 'render_min_height'], ['get', 'min_height']], 0]],
          'fill-extrusion-opacity': 0.66,
        },
      })
    }
  }

  map.addSource(railSource, { type: 'geojson', data: networkGeometry, attribution })
  for (const status of railStatuses) {
    const active = status === 'open'
    map.addLayer({
      id: `metroai-network-${status}`,
      source: railSource, type: 'line',
      filter: ['==', ['get', 'status'], status],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 9, active ? 2.2 : 1.7, 15, active ? 4.6 : 3.3],
        'line-opacity': active ? 0.92 : 0.74,
        'line-offset': ['match', ['get', 'lineId'], 'pink', -2.3, 'turquoise', 2.0, 'purple', 1.5, 0],
        ...(!active && { 'line-dasharray': status === 'planned' ? [0.45, 1.9] : [1.8, 1.4] }),
      },
    })
  }

  map.addSource(routeSource, { type: 'geojson', data: emptyLineCollection })
  map.addLayer({
    id: routeGlow, source: routeSource, type: 'line',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 17, 'line-blur': 6, 'line-opacity': 0.58 },
  })
  map.addLayer({
    id: 'metroai-journey-path', source: routeSource, type: 'line',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 5 },
  })

  map.addSource(walkingSource, { type: 'geojson', data: emptyLineCollection })
  map.addLayer({
    id: 'metroai-walking-path', source: walkingSource, type: 'line',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': theme === 'night' ? '#8bdbff' : '#10638d',
      'line-width': 5,
      'line-dasharray': [1, 1.5],
    },
  })

  map.addSource('metroai-stations', { type: 'geojson', data: stationGeometry, attribution })
  map.addLayer({
    id: stationLayer, source: 'metroai-stations', type: 'circle',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'],
        9, ['case', ['get', 'interchange'], 3.3, 2.2],
        13, ['case', ['get', 'interchange'], 5.5, 3.4]],
      'circle-color': ['get', 'color'],
      'circle-opacity': ['case', ['==', ['get', 'status'], 'open'], 0.96, 0.38],
      'circle-stroke-color': theme === 'night' ? '#e4eafa' : '#1b3248',
      'circle-stroke-width': ['case', ['get', 'interchange'], 1.6, 0.85],
      'circle-stroke-opacity': 0.85,
    },
  })
  const busColors = busMarkerColors[theme]
  map.addSource(busSource, { type: 'geojson', data: emptyBusCollection })
  map.addLayer({
    id: busLayer, source: busSource, type: 'circle',
    paint: {
      'circle-radius': ['case', ['get', 'selected'], 8, 5],
      'circle-color': ['case', ['get', 'selected'], busColors.selected, busColors.fill],
      'circle-stroke-width': 2,
      'circle-stroke-color': busColors.border,
    },
  })
  map.addLayer({
    id: 'metroai-bus-stop-center', source: busSource, type: 'circle',
    paint: {
      'circle-radius': 1.8,
      'circle-color': ['case', ['get', 'selected'], busColors.border, busColors.center],
    },
  })

}

export function StationMap({
  journey, walking, focusStationId, busStationIds, showBusStopsInitially = false,
  initialBusStopId, arabic, onSelectStation,
}: StationMapProps) {
  const copy = getMapCopy(arabic)
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapInstance | null>(null)
  const selectStation = useRef(onSelectStation)
  const activeTheme = useRef<MapTheme>('night')
  const [theme, setTheme] = useState<MapTheme>('night')
  const [rendered, setRendered] = useState(false)
  const [mapState, setMapState] = useState<MapState>('loading')
  const [styleVersion, setStyleVersion] = useState(0)
  const [basemap, setBasemap] = useState<Basemap>(emptyBasemap)
  const [hiddenLines, setHiddenLines] = useState<Set<LineId>>(() => new Set())
  const [showBusStops, setShowBusStops] = useState(showBusStopsInitially || Boolean(initialBusStopId))
  const [selectedBusStopId, setSelectedBusStopId] = useState(initialBusStopId ?? '')
  const busStationScope = (busStationIds ?? [focusStationId]).filter(Boolean).join(',')
  const nearbyBusStops = useMemo(() => showBusStops && busStationScope
    ? mapBusStops(busStationScope.split(','), initialBusStopId) : [], [showBusStops, busStationScope, initialBusStopId])
  const selectedBusStop = nearbyBusStops.find((entry) => entry.stop.id === selectedBusStopId)
  selectStation.current = onSelectStation

  useEffect(() => {
    if (!initialBusStopId) return
    setShowBusStops(true)
    setSelectedBusStopId(initialBusStopId)
  }, [initialBusStopId])

  useEffect(() => {
    if (!container.current) return

    let hasRenderedTiles = false
    let map: MapInstance
    try {
      map = new MapInstance({
        container: container.current,
        center: [51.51, 25.31],
        zoom: 10.1,
        minZoom: 8,
        maxZoom: 18,
        pitch: 33,
        maxPitch: 65,
        attributionControl: { compact: false },
        cooperativeGestures: true,
        locale: { 'Map.Title': copy.mapTitle },
      })
    } catch {
      setMapState('unavailable')
      return
    }

    mapRef.current = map
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right')
    function handleStyleLoad() {
      hasRenderedTiles = false
      const metadata = map.getStyle().metadata
      const local = typeof metadata === 'object' && metadata !== null && 'metroai:local' in metadata && metadata['metroai:local'] === true
      addLayers(map, activeTheme.current, local)
      setMapState(local ? 'local' : 'provider')
      setStyleVersion((version) => version + 1)
    }

    map.on('style.load', handleStyleLoad)
    map.on('render', () => {
      if (hasRenderedTiles || !map.getLayer(stationLayer)) return
      if (!map.queryRenderedFeatures({ layers: [stationLayer] }).length) return
      hasRenderedTiles = true
      setRendered(true)
    })
    map.on('error', (event) => {
      if (event.error.message.includes('Worker failed to load') && mapRef.current === map) {
        mapRef.current = null
        map.remove()
        setMapState('unavailable')
      }
    })
    map.on('click', (event) => {
      if (!map.getLayer(stationLayer)) return
      const { x, y } = event.point
      const bus = map.getLayer(busLayer) && map.queryRenderedFeatures(event.point, { layers: [busLayer] })[0]
      if (bus && typeof bus.properties?.id === 'string') {
        setSelectedBusStopId(bus.properties.id)
        return
      }
      const feature = map.queryRenderedFeatures([[x - 6, y - 6], [x + 6, y + 6]], { layers: [stationLayer] })[0]
      const id = feature?.properties?.id
      if (typeof id === 'string') selectStation.current(id)
    })

    return () => {
      if (mapRef.current === map) {
        map.remove()
        mapRef.current = null
      }
    }
  }, [copy.mapTitle])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    activeTheme.current = theme
    const provider = providerStyle(theme)
    const fallback = () => map.setStyle(localStyle(theme), { diff: false })
    setMapState('loading')
    setRendered(false)
    if (!provider) {
      fallback()
      return
    }

    const timer = window.setTimeout(() => {
      if (mapRef.current === map && !map.getLayer(stationLayer)) fallback()
    }, 5000)
    try {
      map.setStyle(provider, { diff: false })
    } catch {
      fallback()
    }
    return () => window.clearTimeout(timer)
  }, [theme, copy.mapTitle])

  useEffect(() => {
    if (mapState !== 'local' && mapState !== 'unavailable') return
    let active = true
    void loadBasemap().then((data) => {
      if (active) setBasemap(data)
    }).catch(() => { /* The coastline and rail catalogue can still render. */ })
    return () => { active = false }
  }, [mapState])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const source = map.getSource<GeoJSONSource>(basemapSource)
    if (!source) return
    source.setData(basemap)
    const hasDetailedCoast = basemap.features.some((feature) => feature.properties.kind === 'coastline')
    map.setLayoutProperty('metroai-shore', 'visibility', hasDetailedCoast ? 'none' : 'visible')
    return showBasemapLabels(map, basemap, arabic, theme)
  }, [basemap, arabic, theme, styleVersion])

  useEffect(() => {
    const map = mapRef.current
    const source = map?.getSource<GeoJSONSource>(railSource)
    if (!source) return
    source.setData({
      ...networkGeometry,
      features: networkGeometry.features.filter((feature) => !hiddenLines.has(feature.properties.lineId)),
    })
  }, [hiddenLines, styleVersion])

  useEffect(() => {
    const map = mapRef.current
    const source = map?.getSource<GeoJSONSource>(routeSource)
    if (!source || !map) return
    source.setData(journeyGeometry(journey))
    const points = getJourneyCoordinates(journey)
    if (points.length < 2) {
      fitNetwork(map)
      return
    }

    const bounds = points.reduce((extent, point) => extent.extend(point), new LngLatBounds())
    map.fitBounds(bounds, {
      padding: 46,
      maxZoom: 13,
      duration: window.matchMedia(motionSetting).matches ? 0 : 700,
    })
  }, [journey, styleVersion])

  useEffect(() => {
    const map = mapRef.current
    const source = map?.getSource<GeoJSONSource>(walkingSource)
    if (!source || !map) return
    source.setData(walking ? walking.geometry : emptyLineCollection)
    if (!walking || walking.geometry.coordinates.length < 2) return

    const bounds = walking.geometry.coordinates.reduce((extent, point) =>
      extent.extend([point[0], point[1]]), new LngLatBounds())
    map.fitBounds(bounds, {
      padding: 46,
      maxZoom: 16,
      duration: window.matchMedia(motionSetting).matches ? 0 : 700,
    })
  }, [walking, styleVersion])

  useEffect(() => {
    const point = focusStationId && stationLocations[focusStationId]?.coordinates
    const map = mapRef.current
    if (!map || !point) return

    map.easeTo({ center: point, zoom: 13.3, duration: window.matchMedia(motionSetting).matches ? 0 : 700 })
  }, [focusStationId, styleVersion])

  useEffect(() => {
    const source = mapRef.current?.getSource<GeoJSONSource>(busSource)
    source?.setData({
      type: 'FeatureCollection',
      features: nearbyBusStops.map(({ stop }) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [...stop.coordinates] },
        properties: { id: stop.id, selected: stop.id === selectedBusStopId },
      })),
    })
  }, [nearbyBusStops, selectedBusStopId, styleVersion])

  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource(busSource) || !showBusStops || !busStationScope) return
    const stop = selectedBusStop?.stop.coordinates
    const supportingStation = selectedBusStop?.stationId ?? (
      busStationScope.includes(',') ? undefined : busStationScope
    )
    const station = supportingStation && stationLocations[supportingStation]?.coordinates
    const duration = window.matchMedia(motionSetting).matches ? 0 : 600
    if (station && stop) {
      map.fitBounds(new LngLatBounds(station, [...stop]), { padding: 53, maxZoom: 15.9, duration })
    } else if (station) {
      map.easeTo({ center: station, zoom: 14.15, duration })
    } else if (stop) {
      map.easeTo({ center: [...stop], zoom: 15.5, duration })
    }
  }, [busStationScope, selectedBusStop, showBusStops, styleVersion])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !journey || !map.getLayer(routeGlow)) return
    const preference = window.matchMedia(motionSetting)
    let timer: number | undefined
    const synchronizeMotion = () => {
      window.clearInterval(timer)
      if (preference.matches) return
      timer = window.setInterval(() => {
        if (map.getLayer(routeGlow)) map.setPaintProperty(routeGlow, 'line-opacity', 0.52 + 0.26 * Math.sin(performance.now() / 560))
      }, 85)
    }
    synchronizeMotion()
    preference.addEventListener('change', synchronizeMotion)
    return () => {
      preference.removeEventListener('change', synchronizeMotion)
      window.clearInterval(timer)
    }
  }, [journey, styleVersion])

  return (
    <figure className="station-map">
      <div className="station-map-toolbar">
        <span>{copy.mapLabel}</span>
        <div className="station-map-toolbar-actions">
          {mapState !== 'unavailable' && <button type="button" onClick={() => {
            if (mapRef.current) fitNetwork(mapRef.current, true)
          }}>{copy.fullNetwork}</button>}
          <button
            type="button"
            onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}
            aria-label={theme === 'night' ? copy.dayAction : copy.nightAction}
          >{theme === 'night' ? copy.day : copy.night}</button>
        </div>
      </div>
      <div className="station-map-canvas" ref={container} hidden={mapState === 'unavailable'} data-map-ready={rendered} data-osm-basemap={mapState === 'local' && Boolean(basemap.features.length)} />
      {mapState === 'unavailable' && <LocalStationMap
        journey={journey}
        walking={walking}
        focusStationId={focusStationId}
        arabic={arabic}
        theme={theme}
        basemap={basemap}
        hiddenLines={hiddenLines}
        busStops={nearbyBusStops}
        selectedBusStop={selectedBusStop}
        busStationScope={showBusStops ? busStationScope : ''}
        onSelectBusStop={setSelectedBusStopId}
        onSelectStation={onSelectStation}
      />}
      {mapState === 'loading' && <p className="station-map-loading" role="status">{copy.loadingMap}</p>}
      {busStationScope && <BusMapControls
        arabic={arabic}
        expanded={showBusStops}
        nearby={nearbyBusStops}
        selected={selectedBusStop}
        onToggle={() => {
          setShowBusStops((current) => !current)
          setSelectedBusStopId('')
        }}
        onSelect={setSelectedBusStopId}
      />}
      <RailLegend arabic={arabic} hidden={hiddenLines} toggle={(line) => {
        setHiddenLines((previous) => {
          const next = new Set(previous)
          if (next.has(line)) next.delete(line)
          else next.add(line)
          return next
        })
      }} />
      {mapState !== 'loading' && <figcaption>
        {copy.mapGuide}{hasSchematicTracks && ` ${copy.schematicTracks}`} {mapState !== 'provider' && (basemap.features.length ? copy.localMap : copy.localMapLite)}
      </figcaption>}
    </figure>
  )
}
