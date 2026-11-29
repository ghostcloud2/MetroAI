import type { Feature, FeatureCollection, Geometry, Point } from 'geojson'
import { getStation } from '../transit'
import { stationGeometry } from './geometry'

export type MapTheme = 'day' | 'night'

export interface BasemapProperties {
  kind: 'water' | 'park' | 'building' | 'road' | 'place' | 'land' | 'coastline'
  name?: string
  nameAr?: string
  class?: string
  height?: number
}

export type Basemap = FeatureCollection<Geometry, BasemapProperties>

export const emptyBasemap: Basemap = { type: 'FeatureCollection', features: [] }
export const mapColors = {
  night: {
    land: '#141d2d', water: '#0c2c44', coast: '#244d65', park: '#173d39', building: '#2d3a4d',
    building3d: '#3d5870', minorRoad: '#283b52', majorRoad: '#516174', roadOutline: '#172332',
    label: '#b4c9de', labelHalo: '#132132', stationLabel: '#eef5ff',
  },
  day: {
    land: '#edece4', water: '#a8cfe5', coast: '#77a9c7', park: '#c9dabb', building: '#d6cec7',
    building3d: '#b2a59a', minorRoad: '#f9f7ef', majorRoad: '#fff5e2', roadOutline: '#d2c7b8',
    label: '#45596b', labelHalo: '#f6f2e8', stationLabel: '#192d43',
  },
}

export const majorRoadClasses = [
  'motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link',
]

let pendingBasemap: Promise<Basemap> | undefined

export function loadBasemap(): Promise<Basemap> {
  pendingBasemap ??= fetch(`${import.meta.env.BASE_URL}maps/doha-basemap.geojson`).then(async (response) => {
    if (!response.ok) throw new Error('Doha basemap unavailable')
    const data: Basemap = await response.json()
    if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error('Invalid Doha basemap')
    return data
  }).catch((error: unknown) => {
    pendingBasemap = undefined
    throw error
  })
  return pendingBasemap
}

const stationLabelFeatures: Feature<Point, BasemapProperties>[] = stationGeometry.features.flatMap((feature) => {
  const station = getStation(feature.properties.id)
  if (!station || station.status === 'planned') return []
  const hub = station.id === 'msheireb' || station.id === 'hamad-international-airport-t1' || station.id === 'legtaifiya'
  return [{
    type: 'Feature',
    geometry: feature.geometry,
    properties: { kind: 'place', class: hub ? 'station-hub' : 'station', name: station.name, nameAr: station.nameAr },
  }]
})

export function basemapPlaces(basemap: Basemap): Feature<Point, BasemapProperties>[] {
  const places = basemap.features.filter((feature): feature is Feature<Point, BasemapProperties> =>
    feature.properties.kind === 'place' && feature.geometry.type === 'Point' &&
      Boolean(feature.properties.name || feature.properties.nameAr),
  )
  return [...stationLabelFeatures, ...places].sort((left, right) =>
    placeRank(right.properties.class) - placeRank(left.properties.class),
  )
}

export function isRailLabel(kind: string | undefined) {
  return kind === 'station' || kind === 'station-hub'
}

function placeRank(value: string | undefined): number {
  if (value === 'station-hub') return 4
  if (value === 'city') return 3
  if (value === 'town') return 2
  if (value === 'suburb' || value === 'borough' || value === 'village') return 1
  return 0
}

export function placeMinZoom(value: string | undefined): number {
  if (value === 'city') return 8.7
  if (value === 'town' || value === 'station-hub') return 9.45
  if (value === 'station') return 12.15
  return 13.1 - placeRank(value) * 0.95
}
