import type { Feature, FeatureCollection, LineString, Point } from 'geojson'
import { lines, stations } from '../transit'
import type { Journey, LineId, ServiceStatus } from '../transit'
import { stationLocations } from './stationLocations'
import type { Coordinates } from './stationLocations'
import trackGeometry from './trackGeometry.json'

export type SegmentProperties = {
  lineId: LineId
  patternId: string
  color: string
  status: ServiceStatus
  quality: 'mapped' | 'schematic'
  fromId: string
  toId: string
  osmRelation?: number
  osmCorridor?: 'purple-planned'
}
type StationProperties = { id: string; name: string; color: string; status: string; interchange: boolean }

type MappedTrack = { coordinates: number[][]; relation?: number; corridor?: string }
const segments: Readonly<Record<string, MappedTrack | undefined>> = trackGeometry.segments
type LineContext = Pick<SegmentProperties, 'lineId' | 'patternId' | 'color' | 'status'>

function adjacentLines(stationIds: readonly string[], properties: LineContext): Feature<LineString, SegmentProperties>[] {
  return stationIds.flatMap((id, index) => {
    const nextId = stationIds[index + 1]
    if (!nextId) return []
    const mapped = segments[`${properties.patternId}:${id}:${nextId}`]
    const reverse = mapped ? undefined : segments[`${properties.patternId}:${nextId}:${id}`]
    const track = mapped ?? reverse
    const from = stationLocations[id]?.coordinates
    const to = stationLocations[nextId]?.coordinates
    const fallback = from && to ? [from, to] : undefined
    const coordinates = mapped?.coordinates ?? (reverse ? [...reverse.coordinates].reverse() : fallback)
    if (!coordinates) return []
    return [{
      type: 'Feature',
      geometry: { type: 'LineString', coordinates },
      properties: {
        ...properties,
        fromId: id,
        toId: nextId,
        quality: track ? 'mapped' : 'schematic',
        osmRelation: track?.relation,
        osmCorridor: track?.corridor === 'purple-planned' ? track.corridor : undefined,
      },
    }]
  })
}

export const networkGeometry: FeatureCollection<LineString, SegmentProperties> = {
  type: 'FeatureCollection',
  features: lines.flatMap((line) => line.patterns.flatMap((pattern) =>
    adjacentLines(pattern.stationIds, {
      lineId: line.id,
      patternId: pattern.id,
      color: line.color,
      status: pattern.status,
    }),
  )),
}

export const stationGeometry: FeatureCollection<Point, StationProperties> = {
  type: 'FeatureCollection',
  features: stations.flatMap<Feature<Point, StationProperties>>((station) => {
    const coordinates = stationLocations[station.id]?.coordinates
    if (!coordinates) return []
    return [{
      type: 'Feature',
      geometry: { type: 'Point', coordinates },
      properties: {
        id: station.id,
        name: station.name,
        color: lines.find((line) => line.id === station.lines[0])?.color ?? '#838ca8',
        status: station.status,
        interchange: station.lines.length > 1,
      },
    }]
  }).sort((left, right) => Number(left.properties.status === 'open') - Number(right.properties.status === 'open')),
}

export function journeyGeometry(journey: Journey | null): FeatureCollection<LineString, SegmentProperties> {
  return {
    type: 'FeatureCollection',
    features: journey?.legs.flatMap((leg) => {
      if (leg.type !== 'ride') return []
      return adjacentLines(leg.stationIds, {
        lineId: leg.lineId,
        patternId: leg.patternId,
        color: lines.find((line) => line.id === leg.lineId)?.color ?? '#d5def1',
        status: 'open',
      })
    }) ?? [],
  }
}

export function getJourneyCoordinates(journey: Journey | null): Coordinates[] {
  const stations = journey?.stationIds.flatMap((id) => {
    const coordinates = stationLocations[id]?.coordinates
    return coordinates ? [coordinates] : []
  }) ?? []
  const tracks = journeyGeometry(journey).features.flatMap((feature) =>
    feature.geometry.coordinates.map<Coordinates>(([longitude, latitude]) => [longitude, latitude]),
  )
  return [...stations, ...tracks]
}
