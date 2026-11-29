import type { Geometry, Position } from 'geojson'
import { basemapPlaces, isRailLabel, majorRoadClasses, mapColors, placeMinZoom } from './basemap'
import type { Basemap, BasemapProperties, MapTheme } from './basemap'

type Point = [number, number]
type Bounds = [west: number, south: number, east: number, north: number]
type Project = (point: Position) => Point

interface Shape {
  bounds: Bounds
  polygons: Position[][][]
  lines: Position[][]
}

function prepareShape(geometry: Geometry): Shape | null {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] :
    geometry.type === 'MultiPolygon' ? geometry.coordinates : []
  const lines = geometry.type === 'LineString' ? [geometry.coordinates] :
    geometry.type === 'MultiLineString' ? geometry.coordinates : []
  if (!polygons.length && !lines.length) return null

  const bounds: Bounds = [Infinity, Infinity, -Infinity, -Infinity]
  for (const path of [...lines, ...polygons.flat()]) {
    for (const [longitude, latitude] of path) {
      bounds[0] = Math.min(bounds[0], longitude)
      bounds[1] = Math.min(bounds[1], latitude)
      bounds[2] = Math.max(bounds[2], longitude)
      bounds[3] = Math.max(bounds[3], latitude)
    }
  }
  return { bounds, polygons, lines }
}

type ShapeGroup = Exclude<BasemapProperties['kind'], 'road' | 'place'> | 'majorRoad' | 'minorRoad'

function shapeGroup(properties: BasemapProperties): ShapeGroup | null {
  if (properties.kind === 'place') return null
  if (properties.kind !== 'road') return properties.kind
  return majorRoadClasses.includes(properties.class ?? '') ? 'majorRoad' : 'minorRoad'
}

export function prepareCanvasBasemap(basemap: Basemap) {
  const shapes: Record<ShapeGroup, Shape[]> = { land: [], water: [], park: [], building: [], coastline: [], majorRoad: [], minorRoad: [] }
  for (const feature of basemap.features) {
    const group = shapeGroup(feature.properties)
    if (!group) continue
    const shape = prepareShape(feature.geometry)
    if (shape) shapes[group].push(shape)
  }
  return { shapes, places: basemapPlaces(basemap) }
}

function drawPath(context: CanvasRenderingContext2D, coordinates: Position[], project: Project) {
  if (!coordinates.length) return
  const start = project(coordinates[0])
  context.moveTo(...start)
  for (const coordinate of coordinates.slice(1)) context.lineTo(...project(coordinate))
}

function inBounds(extent: Bounds, [west, south, east, north]: Bounds) {
  return extent[2] >= west && extent[0] <= east && extent[3] >= south && extent[1] <= north
}

export function drawCanvasBasemap(
  context: CanvasRenderingContext2D,
  base: ReturnType<typeof prepareCanvasBasemap>,
  bounds: Bounds,
  project: Project,
  zoom: number,
  theme: MapTheme,
) {
  const colors = mapColors[theme]
  context.lineCap = 'round'
  context.lineJoin = 'round'
  for (const key of ['land', 'water', 'park', 'building'] as const) {
    if (key === 'building' && zoom < 13.25) continue
    context.fillStyle = colors[key]
    for (const shape of base.shapes[key]) {
      if (!inBounds(shape.bounds, bounds)) continue
      for (const polygon of shape.polygons) {
        context.beginPath()
        for (const ring of polygon) {
          drawPath(context, ring, project)
          context.closePath()
        }
        context.fill('evenodd')
      }
    }
  }

  function strokeRoads(shapes: Shape[], color: string, width: number) {
    context.strokeStyle = color
    context.lineWidth = width
    context.beginPath()
    for (const shape of shapes) {
      if (!inBounds(shape.bounds, bounds)) continue
      for (const line of shape.lines) drawPath(context, line, project)
    }
    context.stroke()
  }

  strokeRoads(base.shapes.coastline, colors.coast, 1)
  if (zoom > 10.75) strokeRoads(base.shapes.minorRoad, colors.minorRoad, Math.min(2, 0.38 + (zoom - 10.75) * 0.3))
  const width = Math.min(5.7, Math.max(0.65, (zoom - 9) * 0.65))
  strokeRoads(base.shapes.majorRoad, colors.roadOutline, width + 0.7)
  strokeRoads(base.shapes.majorRoad, colors.majorRoad, width)
}

export function drawCanvasPlaces(
  context: CanvasRenderingContext2D,
  places: ReturnType<typeof prepareCanvasBasemap>['places'],
  project: Project,
  width: number,
  height: number,
  zoom: number,
  theme: MapTheme,
  arabic: boolean,
) {
  const colors = mapColors[theme]
  context.font = '600 11px system-ui, sans-serif'
  context.fillStyle = colors.label
  context.strokeStyle = colors.labelHalo
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineWidth = 3
  context.direction = arabic ? 'rtl' : 'ltr'
  const occupied: Point[] = []
  for (const feature of places) {
    if (occupied.length >= 15) break
    if (zoom < placeMinZoom(feature.properties.class)) continue
    const railLabel = isRailLabel(feature.properties.class)
    const [pointX, pointY] = project(feature.geometry.coordinates)
    const y = railLabel ? pointY - 11 : pointY
    if (pointX < 12 || y < 12 || pointX > width - 12 || y > height - 12) continue
    const { name, nameAr } = feature.properties
    const label = arabic ? nameAr || name : name || nameAr
    if (!label) continue
    const maxWidth = Math.min(context.measureText(label).width, 185, width - 12)
    const x = Math.max(6 + maxWidth / 2, Math.min(width - 6 - maxWidth / 2, pointX))
    if (occupied.some(([previousX, previousY]) => Math.abs(previousX - x) < 85 && Math.abs(previousY - y) < 24)) continue
    context.fillStyle = railLabel ? colors.stationLabel : colors.label
    context.strokeText(label, x, y, maxWidth)
    context.fillText(label, x, y, maxWidth)
    occupied.push([x, y])
  }
}
