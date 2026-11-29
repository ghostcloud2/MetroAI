import { describe, expect, it } from 'vitest'
import { planJourney, stations } from '../transit'
import { busHubs, busStopSource, getBusConnections, getMappedBusStop } from './index'

describe('rail and bus connections', () => {
  it('returns a sourced profile for every displayed rail station and rejects unknown IDs', () => {
    for (const station of stations) {
      const result = getBusConnections(station.id)
      expect(result?.station).toBe(station)
      expect(result?.railLines.map(line => line.id)).toEqual(station.lines)
      expect(result?.departuresStatus).toBe('unavailable')
      expect(result?.mapping).toBe(busStopSource)
    }
    expect(stations.filter(station => station.network === 'metro')).toHaveLength(37)
    expect(getBusConnections('unknown')).toBeUndefined()
  })

  it('lists each nearby mapped stop once, in distance order, with OSM provenance', () => {
    let mapped = 0
    for (const station of stations) {
      const stops = getBusConnections(station.id)!.nearbyStops
      expect(new Set(stops.map(({ stop }) => stop.id)).size).toBe(stops.length)
      const distances = stops.map(({ distanceMeters }) => distanceMeters)
      expect(distances).toEqual([...distances].sort((a, b) => a - b))
      for (const { stop, distanceMeters } of stops) {
        mapped++
        expect(getMappedBusStop(stop.id)).toBe(stop)
        expect(stop.id).toMatch(/^(node|way|relation)\/\d+$/)
        expect(stop.sourceIds.length).toBeGreaterThan(0)
        expect(stop.coordinates[0]).toBeGreaterThan(50)
        expect(stop.coordinates[0]).toBeLessThan(52)
        expect(stop.coordinates[1]).toBeGreaterThan(24)
        expect(stop.coordinates[1]).toBeLessThan(27)
        expect(distanceMeters).toBeGreaterThanOrEqual(0)
        expect(distanceMeters).toBeLessThanOrEqual(busStopSource.maxDistanceMeters)
      }
    }
    expect(mapped).toBeGreaterThan(0)
  })

  it('keeps formal bus terminals, rail transfers and current rail service distinct', () => {
    expect(busHubs).toHaveLength(8)
    expect(getBusConnections('msheireb')?.terminals).toContainEqual(expect.objectContaining({
      name: 'Msheireb Bus Station', relationship: 'rail-interchange',
    }))
    expect(getBusConnections('education-city')?.terminals).toContainEqual(expect.objectContaining({
      name: 'Education City Bus Station', relationship: 'area-terminal',
    }))
    expect(getBusConnections('legtaifiya')?.interchanges).toContainEqual(expect.objectContaining({
      id: 'legtaifiya-tram', status: 'open',
    }))
    expect(getBusConnections('lusail-qnb')?.interchanges).toContainEqual(expect.objectContaining({
      id: 'lusail-qnb-tram', status: 'suspended',
    }))
    expect(planJourney('msheireb', 'lusail-qnb-tram')).toBeNull()
  })
})
