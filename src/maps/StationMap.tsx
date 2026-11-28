import { useEffect, useRef, useState } from 'react'
import { LngLatBounds, Map as MapInstance, NavigationControl, setWorkerCount, setWorkerUrl } from 'maplibre-gl'
import type { GeoJSONSource, StyleSpecification } from 'maplibre-gl'
import type { FeatureCollection, LineString } from 'geojson'
import type { Journey } from '../transit'
import { getJourneyCoordinates, journeyGeometry, networkGeometry, stationGeometry } from './geometry'
import { stationLocations } from './stationLocations'
import type { WalkingRoute } from './walking'
import { getMapCopy } from './copy'
import coastline from './coastline.json'
import 'maplibre-gl/dist/maplibre-gl.css'
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

setWorkerUrl(mapWorkerUrl)
setWorkerCount(1)

type Theme = 'night' | 'day'
type MapState = 'loading' | 'local' | 'provider' | 'unavailable'

interface StationMapProps {
  journey: Journey | null
  walking: WalkingRoute | null
  focusStationId?: string
  arabic: boolean
  onSelectStation: (stationId: string) => void
}

const motionSetting = '(prefers-reduced-motion: reduce)'
const routeSource = 'metroai-journey'
const walkingSource = 'metroai-walking'
const stationLayer = 'metroai-station-marker'
const routeGlow = 'metroai-journey-glow'
const attribution = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
const emptyLineCollection: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] }

function localStyle(theme: Theme): StyleSpecification {
  return {
    version: 8,
    metadata: { 'metroai:local': true, 'metroai:theme': theme },
    sources: {},
    layers: [{
      id: 'metroai-background',
      type: 'background',
      paint: { 'background-color': theme === 'night' ? '#0b1426' : '#eaf0f7' },
    }],
  }
}

function providerStyle(theme: Theme): string | undefined {
  const value = (theme === 'night' ? import.meta.env.VITE_MAP_STYLE_NIGHT : import.meta.env.VITE_MAP_STYLE_DAY)?.trim()
  if (!value) return undefined

  try {
    const url = new URL(value, window.location.origin)
    return url.protocol === 'https:' || url.origin === window.location.origin ? url.href : undefined
  } catch {
    return undefined
  }
}

function addLayers(map: MapInstance, theme: Theme, local: boolean) {
  if (local) {
    map.addSource('metroai-shore', { type: 'geojson', data: coastline as FeatureCollection<LineString>, attribution })
    map.addLayer({
      id: 'metroai-shore', source: 'metroai-shore', type: 'line',
      paint: { 'line-color': theme === 'night' ? '#2d5974' : '#7098b2', 'line-width': 1.5 },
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

  map.addSource('metroai-network', { type: 'geojson', data: networkGeometry, attribution })
  for (const active of [false, true]) {
    map.addLayer({
      id: `metroai-network-${active ? 'open' : 'limited'}`,
      source: 'metroai-network', type: 'line',
      filter: [active ? '==' : '!=', ['get', 'status'], 'open'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 15, 4],
        'line-opacity': active ? (theme === 'night' ? 0.78 : 0.95) : 0.29,
        ...(!active && { 'line-dasharray': [2, 2] }),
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
      'circle-radius': ['case', ['get', 'interchange'], 5.5, 3.4],
      'circle-color': ['get', 'color'],
      'circle-opacity': ['case', ['==', ['get', 'status'], 'open'], 0.96, 0.38],
      'circle-stroke-color': theme === 'night' ? '#e4eafa' : '#1b3248',
      'circle-stroke-width': ['case', ['get', 'interchange'], 1.6, 0.85],
      'circle-stroke-opacity': 0.85,
    },
  })
}

export function StationMap({ journey, walking, focusStationId, arabic, onSelectStation }: StationMapProps) {
  const copy = getMapCopy(arabic)
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapInstance | null>(null)
  const selectStation = useRef(onSelectStation)
  const activeTheme = useRef<Theme>('night')
  const [theme, setTheme] = useState<Theme>('night')
  const [rendered, setRendered] = useState(false)
  const [mapState, setMapState] = useState<MapState>('loading')
  const [styleVersion, setStyleVersion] = useState(0)
  selectStation.current = onSelectStation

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
      if (event.error.message.includes('Worker failed to load')) setMapState('unavailable')
    })
    map.on('click', (event) => {
      if (!map.getLayer(stationLayer)) return
      const { x, y } = event.point
      const feature = map.queryRenderedFeatures([[x - 6, y - 6], [x + 6, y + 6]], { layers: [stationLayer] })[0]
      const id = feature?.properties?.id
      if (typeof id === 'string') selectStation.current(id)
    })

    return () => {
      map.remove()
      mapRef.current = null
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
      if (!map.getLayer(stationLayer)) fallback()
    }, 5000)
    try {
      map.setStyle(provider, { diff: false })
    } catch {
      fallback()
    }
    return () => window.clearTimeout(timer)
  }, [theme, copy.mapTitle])

  useEffect(() => {
    const map = mapRef.current
    const source = map?.getSource<GeoJSONSource>(routeSource)
    if (!source || !map) return
    source.setData(journeyGeometry(journey))
    const points = getJourneyCoordinates(journey)
    if (points.length < 2) return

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
        {mapState !== 'unavailable' && <button
          type="button"
          onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}
          aria-label={theme === 'night' ? copy.dayAction : copy.nightAction}
        >{theme === 'night' ? copy.day : copy.night}</button>}
      </div>
      <div className="station-map-canvas" ref={container} hidden={mapState === 'unavailable'} data-map-ready={rendered} />
      {mapState === 'unavailable' && <p role="status">{copy.noMap}</p>}
      {mapState === 'loading' && <p className="station-map-loading" role="status">{copy.loadingMap}</p>}
      {(mapState === 'local' || mapState === 'provider') && <figcaption>
        {copy.mapGuide} {mapState === 'local' && copy.localMap}
      </figcaption>}
    </figure>
  )
}
