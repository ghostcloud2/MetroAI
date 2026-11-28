import { describe, expect, it } from 'vitest'
import { planJourney, stations } from '../transit'
import { getJourneyCoordinates, journeyGeometry, networkGeometry, stationGeometry } from './geometry'
import { stationLocations } from './stationLocations'

describe('passenger map', () => {
  it('gives every open station a source-traceable position in the rail service area', () => {
    const mappedStations = new Set(stationGeometry.features.map((feature) => feature.properties.id))
    for (const station of stations.filter((station) => station.status === 'open')) {
      expect(mappedStations.has(station.id), station.id).toBe(true)
      const location = stationLocations[station.id]!
      expect(location.osmNode).toBeGreaterThan(0)
      expect(location.coordinates[0]).toBeGreaterThan(51)
      expect(location.coordinates[0]).toBeLessThan(52)
      expect(location.coordinates[1]).toBeGreaterThan(25)
      expect(location.coordinates[1]).toBeLessThan(26)
    }
  })

  it('exposes suspended rail on the reference map and active legs on a passenger route', () => {
    const journey = planJourney('msheireb', 'hamad-international-airport-t1')
    expect(journey).not.toBeNull()
    expect(networkGeometry.features.some((feature) => feature.properties.status === 'suspended')).toBe(true)
    expect(journeyGeometry(journey).features).toHaveLength(journey?.stops ?? 0)
    expect(journeyGeometry(journey).features.every((feature) => feature.properties.status === 'open')).toBe(true)
    expect(getJourneyCoordinates(journey)).toContainEqual(stationLocations['hamad-international-airport-t1']?.coordinates)
  })
})
