import type { Feature, FeatureCollection, LineString, Point } from 'geojson'
import { lines, stations } from '../transit'
import type { Journey } from '../transit'
import { stationLocations } from './stationLocations'
import type { Coordinates } from './stationLocations'

type SegmentProperties = { color: string; status: string }
type StationProperties = { id: string; name: string; color: string; status: string; interchange: boolean }

function adjacentLines(stationIds: readonly string[], properties: SegmentProperties): Feature<LineString, SegmentProperties>[] {
  return stationIds.flatMap((id, index) => {
    const from = stationLocations[id]?.coordinates
    const to = stationLocations[stationIds[index + 1]]?.coordinates
    if (!from || !to) return []
    return [{ type: 'Feature', geometry: { type: 'LineString', coordinates: [from, to] }, properties }]
  })
}

export const networkGeometry: FeatureCollection<LineString, SegmentProperties> = {
  type: 'FeatureCollection',
  features: lines.flatMap((line) => line.patterns.flatMap((pattern) =>
    adjacentLines(pattern.stationIds, { color: line.color, status: pattern.status }),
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
        color: lines.find((line) => line.id === leg.lineId)?.color ?? '#d5def1',
        status: 'open',
      })
    }) ?? [],
  }
}

export function getJourneyCoordinates(journey: Journey | null): Coordinates[] {
  return journey?.stationIds.flatMap((id) => {
    const coordinates = stationLocations[id]?.coordinates
    return coordinates ? [coordinates] : []
  }) ?? []
}
