import { describe, expect, it } from 'vitest'
import { findDirectBusRides } from './rides'

describe('direct bus options', () => {
  it('uses the actual published airport boarding and next named rail interchange', () => {
    const rides = findDirectBusRides('hamad-international-airport-t1', 'oqba-ibn-nafie')
    expect(rides).toContainEqual(expect.objectContaining({
      route: expect.objectContaining({ id: '757', kind: 'karwa' }),
      boarding: expect.objectContaining({ stopId: '49604', stopOrder: 1 }),
      alighting: expect.objectContaining({ stopId: '48102', stopOrder: 4 }),
      stops: 3,
    }))
    expect(findDirectBusRides('oqba-ibn-nafie', 'hamad-international-airport-t1').some(({ route }) => route.id === '757')).toBe(false)
  })

  it('uses the closest positive pair of calls on a published direction', () => {
    const rides = findDirectBusRides('education-city', 'qatar-national-library')
    expect(rides).toContainEqual(expect.objectContaining({
      route: expect.objectContaining({ id: 'L501' }),
      boarding: expect.objectContaining({ stopOrder: 50 }),
      alighting: expect.objectContaining({ stopOrder: 52 }),
      stops: 2,
    }))
    const distances = rides.map(ride => ride.stops)
    expect(distances).toEqual([...distances].sort((a, b) => a - b))
  })

  it('requires two different recognized stations and operator-sourced boardings', () => {
    expect(findDirectBusRides('msheireb', 'msheireb')).toEqual([])
    expect(findDirectBusRides('msheireb', 'unknown')).toEqual([])
    expect(findDirectBusRides('the-white-palace', 'msheireb')).toEqual([])
  })
})
