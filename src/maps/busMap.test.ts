import { describe, expect, it } from 'vitest'
import { busStopSource, getNearbyBusStops } from '../bus'
import { mapBusStops } from './BusMapControls'

describe('map bus overlay', () => {
  it('scopes markers to the selected rail station', () => {
    const nearby = mapBusStops(['msheireb'])
    expect(nearby).toHaveLength(8)
    expect(nearby.every((entry) => entry.stationId === 'msheireb' &&
      entry.distanceMeters <= busStopSource.maxDistanceMeters)).toBe(true)
    expect(mapBusStops(['unknown'])).toEqual([])
  })

  it('draws a shared bus location once, with its closest scoped rail station', () => {
    const nearby = mapBusStops(['legtaifiya', 'legtaifiya-tram'])
    expect(nearby).toHaveLength(1)
    expect(nearby[0].stationId).toBe('legtaifiya-tram')
  })

  it('includes a linked stop beyond the displayed nearest results only within its station scope', () => {
    const shared = getNearbyBusStops('msheireb')[9].stop.id
    expect(mapBusStops(['msheireb'], shared)).toContainEqual(
      expect.objectContaining({ stop: expect.objectContaining({ id: shared }) }),
    )
    expect(mapBusStops(['al-wakra'], shared).some((entry) => entry.stop.id === shared)).toBe(false)
  })
})
