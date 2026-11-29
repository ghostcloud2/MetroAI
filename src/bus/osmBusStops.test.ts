import { describe, expect, it } from 'vitest'
import { stationLocations, type Coordinates } from '../maps/stationLocations'
import { stations } from '../transit'
import snapshot from './osmBusStops.json'

function distance(from: Coordinates, to: number[]): number {
  const radians = Math.PI / 180
  const distanceX = (from[0] - to[0]) * Math.cos((from[1] + to[1]) * radians / 2)
  return 6_371_000 * radians * Math.hypot(distanceX, from[1] - to[1])
}

describe('OpenStreetMap bus infrastructure', () => {
  const stops = new Map(snapshot.stops.map(stop => [stop.id, stop]))
  const nearby: Record<string, { stopId: string; distanceMeters: number }[]> = snapshot.nearby

  it('accounts for every rail station, including those with no mapped point', () => {
    expect(Object.keys(nearby).sort()).toEqual(stations.map(station => station.id).sort())
    expect(nearby['qatar-university']).toEqual([])
    expect(nearby['hamad-international-airport-t1']).toContainEqual({ stopId: 'node/4417111990', distanceMeters: 395 })
    expect(stops.get('node/4417111990')?.name).toBe('Hamad Airport Bus Pavilion')
  })

  it('keeps deduplicated physical positions linked to real OSM objects', () => {
    expect(snapshot.source).toMatchObject({ license: 'ODbL-1.0', maxDistanceMeters: 800 })
    expect(snapshot.source.sha256).toMatch(/^[a-f\d]{64}$/)
    expect(stops.size).toBe(snapshot.stops.length)
    const sourceIds = snapshot.stops.flatMap(stop => {
      expect(stop.sourceIds).toContain(stop.id)
      return stop.sourceIds
    })
    expect(new Set(sourceIds).size).toBe(sourceIds.length)
    expect(sourceIds.every(id => /^(node|way|relation)\/\d+$/.test(id))).toBe(true)
  })

  it('sorts nearby positions by geometric distance within the published radius', () => {
    for (const [stationId, matches] of Object.entries(nearby)) {
      const location = stationLocations[stationId]
      expect(location, stationId).toBeDefined()
      if (!location) continue
      let previous = 0
      for (const { stopId, distanceMeters } of matches) {
        const stop = stops.get(stopId)
        expect(stop, stopId).toBeDefined()
        if (!stop) continue
        expect(distanceMeters).toBeGreaterThanOrEqual(previous)
        expect(distanceMeters).toBeLessThanOrEqual(snapshot.source.maxDistanceMeters)
        expect(Math.abs(distance(location.coordinates, stop.coordinates) - distanceMeters)).toBeLessThan(0.51)
        previous = distanceMeters
      }
    }
  })
})
