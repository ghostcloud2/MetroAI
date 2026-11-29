import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { FeatureCollection, LineString, Position } from 'geojson'
import type { Journey, LineId } from '../transit'
import { stations } from '../transit'
import coastline from './coastline.json'
import { getMapCopy, getStationLabel } from './copy'
import { getJourneyCoordinates, journeyGeometry, networkGeometry, stationGeometry } from './geometry'
import { stationLocations } from './stationLocations'
import type { WalkingRoute } from './walking'
import { mapColors } from './basemap'
import type { Basemap, MapTheme } from './basemap'
import { drawCanvasBasemap, drawCanvasPlaces, prepareCanvasBasemap } from './canvasBasemap'
import { busMarkerColors } from './BusMapControls'
import type { MapBusStop } from './BusMapControls'

interface LocalStationMapProps {
  journey: Journey | null
  walking: WalkingRoute | null
  focusStationId?: string
  arabic: boolean
  theme: MapTheme
  basemap: Basemap
  hiddenLines: ReadonlySet<LineId>
  busStops: readonly MapBusStop[]
  selectedBusStop?: MapBusStop
  busStationScope: string
  onSelectBusStop: (id: string) => void
  onSelectStation: (id: string) => void
}

interface View {
  center: Position
  scale: number
}

const defaultView: View = { center: [51.49, 25.31], scale: 1 }
const localCoast = coastline as FeatureCollection<LineString>
const labels = {
  en: { name: 'Interactive local rail map', station: 'Show a station on the map', zoomIn: 'Zoom in', zoomOut: 'Zoom out', reset: 'Show full network' },
  ar: { name: 'خريطة محلية تفاعلية للسكك الحديدية', station: 'اعرض محطة على الخريطة', zoomIn: 'تكبير', zoomOut: 'تصغير', reset: 'عرض الشبكة كاملة' },
}
const maximumScale = 14
const longitudeScale = Math.cos(25.3 * Math.PI / 180)

function fitView(points: Position[], minimum = 1): View {
  if (!points.length) return defaultView
  if (points.length === 1) return { center: points[0], scale: 7 }

  const longitudes = points.map(([longitude]) => longitude)
  const latitudes = points.map(([, latitude]) => latitude)
  const west = Math.min(...longitudes)
  const east = Math.max(...longitudes)
  const south = Math.min(...latitudes)
  const north = Math.max(...latitudes)
  return {
    center: [(west + east) / 2, (south + north) / 2],
    scale: Math.min(maximumScale, Math.max(minimum, 0.22 / Math.max((east - west) * longitudeScale, north - south))),
  }
}

export function LocalStationMap({
  journey, walking, focusStationId, arabic, theme, basemap, hiddenLines,
  busStops, selectedBusStop, busStationScope, onSelectBusStop, onSelectStation,
}: LocalStationMapProps) {
  const copy = getMapCopy(arabic)
  const label = labels[arabic ? 'ar' : 'en']
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null)
  const selected = focusStationId ?? ''
  const [view, setView] = useState<View>(defaultView)
  const [stationId, setStationId] = useState(selected)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const canvasBasemap = useMemo(() => prepareCanvasBasemap(basemap), [basemap])
  const railRoute = useMemo(() => journeyGeometry(journey), [journey])

  useEffect(() => {
    setView(fitView(getJourneyCoordinates(journey)))
  }, [journey])

  useEffect(() => {
    setStationId(selected)
    const focus = stationLocations[selected]?.coordinates
    if (focus) setView(fitView([focus]))
  }, [selected])

  useEffect(() => {
    if (walking) setView(fitView(walking.geometry.coordinates))
  }, [walking])

  useEffect(() => {
    if (!busStationScope) return
    const stop = selectedBusStop && [...selectedBusStop.stop.coordinates]
    const supportingStation = selectedBusStop?.stationId ?? (
      busStationScope.includes(',') ? undefined : busStationScope
    )
    const station = supportingStation ? stationLocations[supportingStation]?.coordinates : undefined
    const center = stop ?? station
    if (station && stop) setView(fitView([station, stop]))
    else if (center) setView({ center, scale: 12 })
  }, [busStationScope, selectedBusStop])

  function viewportScale(width: number, height: number) {
    return Math.min(width, height) * view.scale / 0.29
  }

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize((current) => current.width === width && current.height === height ? current : { width, height })
    })
    resize.observe(element)
    return () => resize.disconnect()
  }, [])

  useEffect(() => {
    const element = canvas.current
    if (!element || !size.width || !size.height) return
    const ctx = element.getContext('2d')
    if (!ctx) return

    const { width, height } = size
    const dpi = Math.min(2, devicePixelRatio)
    const canvasWidth = Math.round(width * dpi)
    const canvasHeight = Math.round(height * dpi)
    if (element.width !== canvasWidth) element.width = canvasWidth
    if (element.height !== canvasHeight) element.height = canvasHeight
    ctx.globalAlpha = 1
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0)
    const colors = mapColors[theme]
    const dark = theme === 'night'
    const scale = Math.min(width, height) * view.scale / 0.29
    const zoom = 10.5 + Math.log2(view.scale)
    const extentX = width / (2 * longitudeScale * scale)
    const extentY = height / (2 * scale)
    const project = ([longitude, latitude]: Position): [number, number] => [
      width / 2 + (longitude - view.center[0]) * longitudeScale * scale,
      height / 2 - (latitude - view.center[1]) * scale,
    ]
    const stroke = (coordinates: Position[], color: string, lineWidth: number, alpha: number, dash: number[] = []) => {
      ctx.beginPath()
      for (const [index, point] of coordinates.entries()) {
        const [x, y] = project(point)
        if (index === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = color
      ctx.globalAlpha = alpha
      ctx.lineWidth = lineWidth
      ctx.setLineDash(dash)
      ctx.stroke()
    }

    ctx.fillStyle = colors.land
    ctx.fillRect(0, 0, width, height)
    drawCanvasBasemap(ctx, canvasBasemap, [
      view.center[0] - extentX,
      view.center[1] - extentY,
      view.center[0] + extentX,
      view.center[1] + extentY,
    ], project, zoom, theme)
    if (!canvasBasemap.shapes.coastline.length) {
      for (const feature of localCoast.features) stroke(feature.geometry.coordinates, colors.coast, 1, 0.74)
    }
    for (const status of ['planned', 'suspended', 'open']) {
      for (const feature of networkGeometry.features) {
        if (feature.properties.status !== status || hiddenLines.has(feature.properties.lineId)) continue
        const dash = status === 'open' ? [] : status === 'suspended' ? [5.5, 4] : [1, 4]
        stroke(feature.geometry.coordinates, feature.properties.color, status === 'open' ? 2.5 : 1.9, status === 'open' ? 0.92 : 0.74, dash)
      }
    }
    for (const feature of railRoute.features) {
      stroke(feature.geometry.coordinates, dark ? '#e4eafa' : '#263e52', 6, 0.88)
      stroke(feature.geometry.coordinates, feature.properties.color, 4.2, 1)
    }
    if (walking) stroke(walking.geometry.coordinates, dark ? '#8bdbff' : '#10638d', 3.5, 1, [4, 4])

    ctx.setLineDash([])
    ctx.globalAlpha = 1
    drawCanvasPlaces(ctx, canvasBasemap.places, project, width, height, zoom, theme, arabic)
    ctx.lineWidth = 1
    for (const feature of stationGeometry.features) {
      const { id, status, interchange, color } = feature.properties
      const [x, y] = project(feature.geometry.coordinates)
      ctx.globalAlpha = status === 'open' ? 1 : 0.5
      ctx.fillStyle = color
      ctx.strokeStyle = dark ? '#e4eafa' : '#172639'
      ctx.beginPath()
      const radius = Math.max(1.9, 2.8 - Math.max(0, 12 - zoom) * 0.3) + (interchange ? 1.1 : 0)
      ctx.arc(x, y, id === stationId ? 6.5 : radius, 0, 2 * Math.PI)
      ctx.fill()
      ctx.stroke()
    }
    const busColors = busMarkerColors[theme]
    ctx.globalAlpha = 1
    ctx.lineWidth = 2
    for (const { stop } of busStops) {
      const [x, y] = project([...stop.coordinates])
      const active = stop.id === selectedBusStop?.stop.id
      ctx.fillStyle = active ? busColors.selected : busColors.fill
      ctx.strokeStyle = busColors.border
      ctx.beginPath()
      ctx.arc(x, y, active ? 8 : 5, 0, 2 * Math.PI)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = active ? busColors.border : busColors.center
      ctx.fillRect(x - 1.4, y - 1.4, 2.8, 2.8)
    }
  }, [size, view, theme, stationId, railRoute, walking, canvasBasemap, hiddenLines, arabic, busStops, selectedBusStop])

  function selectStation(id: string, center: boolean) {
    setStationId(id)
    const coordinates = stationLocations[id]?.coordinates
    if (coordinates && center) setView(fitView([coordinates]))
    onSelectStation(id)
  }

  function beginPan(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, view, moved: false }
  }

  function pan(event: PointerEvent<HTMLCanvasElement>) {
    const current = drag.current
    if (!current) return

    const horizontal = event.clientX - current.x
    const vertical = event.clientY - current.y
    if (Math.hypot(horizontal, vertical) < 5 && !current.moved) return
    current.moved = true

    const bounds = event.currentTarget.getBoundingClientRect()
    const scale = Math.min(bounds.width, bounds.height) * current.view.scale / 0.29
    setView({
      center: [
        Math.max(51.0, Math.min(52, current.view.center[0] - horizontal / (longitudeScale * scale))),
        Math.max(24.9, Math.min(25.8, current.view.center[1] + vertical / scale)),
      ],
      scale: current.view.scale,
    })
  }

  function finishPan(event: PointerEvent<HTMLCanvasElement>) {
    const current = drag.current
    drag.current = null
    if (!current || current.moved) return

    const bounds = event.currentTarget.getBoundingClientRect()
    const scale = viewportScale(bounds.width, bounds.height)
    const offsetFromPointer = ([longitude, latitude]: readonly number[]) => {
      const x = bounds.left + bounds.width / 2 + (longitude - view.center[0]) * longitudeScale * scale
      const y = bounds.top + bounds.height / 2 - (latitude - view.center[1]) * scale
      return Math.hypot(event.clientX - x, event.clientY - y)
    }

    let closestBus: string | undefined
    let busDistance = 8
    for (const { stop } of busStops) {
      const offset = offsetFromPointer(stop.coordinates)
      if (offset < busDistance) {
        busDistance = offset
        closestBus = stop.id
      }
    }
    if (closestBus) {
      onSelectBusStop(closestBus)
      return
    }

    let closest: string | undefined
    let distance = 12
    for (const feature of stationGeometry.features) {
      const offset = offsetFromPointer(feature.geometry.coordinates)
      if (offset < distance) {
        distance = offset
        closest = feature.properties.id
      }
    }
    if (closest) selectStation(closest, false)
  }

  function zoom(factor: number) {
    setView((current) => ({ ...current, scale: Math.min(maximumScale, Math.max(0.8, current.scale * factor)) }))
  }

  return (
    <>
      <div className="station-map-fallback" data-map-fallback data-osm-basemap={Boolean(basemap.features.length)}>
        <canvas
          ref={canvas}
          role="img"
          aria-label={label.name}
          onPointerDown={beginPan}
          onPointerMove={pan}
          onPointerUp={finishPan}
          onPointerCancel={() => { drag.current = null }}
        />
        <div className="station-map-fallback-zoom">
          <button type="button" aria-label={label.zoomIn} onClick={() => zoom(1.45)}>+</button>
          <button type="button" aria-label={label.zoomOut} onClick={() => zoom(1 / 1.45)}>−</button>
          <button type="button" aria-label={label.reset} onClick={() => setView(defaultView)}>⌂</button>
        </div>
        <a className="station-map-fallback-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          © OpenStreetMap contributors
        </a>
      </div>
      <label className="station-map-fallback-station">
        {label.station}
        <select value={stationId} onChange={(event) => selectStation(event.currentTarget.value, true)}>
          <option value="">{copy.stationSearch}</option>
          {stations.filter((station) => stationLocations[station.id]).map((station) => (
            <option value={station.id} key={station.id}>{getStationLabel(station, arabic)}</option>
          ))}
        </select>
      </label>
    </>
  )
}
