import { describe, expect, it } from 'vitest'
import { lines, planJourney, stations } from '../transit'
import { getJourneyCoordinates, journeyGeometry, networkGeometry, stationGeometry } from './geometry'
import { stationLocations } from './stationLocations'
import trackGeometry from './trackGeometry.json'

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

  it('covers all seven lines with linked OSM way geometry and keeps Purple planned', () => {
    const expectedCount = lines.reduce((total, line) => total + line.patterns.reduce((subtotal, pattern) =>
      subtotal + pattern.stationIds.length - 1, 0), 0)
    expect(networkGeometry.features).toHaveLength(expectedCount)
    expect(new Set(networkGeometry.features.map((feature) => feature.properties.lineId))).toEqual(new Set(lines.map((line) => line.id)))
    for (const feature of networkGeometry.features) {
      const { lineId, quality, status, osmRelation, osmCorridor } = feature.properties
      expect(quality).toBe('mapped')
      if (lineId === 'purple') {
        expect(status).toBe('planned')
        expect(osmCorridor).toBe('purple-planned')
      } else {
        expect(osmRelation).toBeGreaterThan(0)
      }
    }
    for (const segment of Object.values(trackGeometry.segments)) {
      expect(segment.osmWays.length).toBeGreaterThan(0)
      expect(segment.coordinates.length).toBeGreaterThanOrEqual(2)
    }
    expect(planJourney('lusail-boulevard', 'al-saad-plaza')).toBeNull()
  })

  it('uses the curved airport track and reverses each segment for the return ride', () => {
    const from = 'oqba-ibn-nafie'
    const to = 'hamad-international-airport-t1'
    const forward = journeyGeometry(planJourney(from, to)).features[0]
    const reverse = journeyGeometry(planJourney(to, from)).features[0]
    expect(forward.properties).toMatchObject({ fromId: from, toId: to, quality: 'mapped', osmRelation: 10402958 })
    expect(forward.geometry.coordinates.length).toBeGreaterThan(20)
    expect(reverse.geometry.coordinates).toEqual([...forward.geometry.coordinates].reverse())
    expect(getJourneyCoordinates(planJourney(from, to))).toContainEqual(forward.geometry.coordinates[10])
  })
})
