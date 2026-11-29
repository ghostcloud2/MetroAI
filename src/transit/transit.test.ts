import { describe, expect, it } from 'vitest'
import {
  fareGuidance, getLine, getServiceNotices, getStation, lines, operatingHours, planAlternatives, planJourney,
  searchStations, stations, unavailableDepartureProvider, unavailableDepartures,
} from './index'

describe('Qatar Rail network snapshot', () => {
  it('covers 37 distinct metro stations and six open tram stations', () => {
    expect(stations.filter(station => station.network === 'metro')).toHaveLength(37)
    expect(stations.filter(station => station.network === 'tram')).toHaveLength(25)
    expect(stations.filter(station => station.network === 'tram' && station.status === 'open')).toHaveLength(6)
    expect(new Set(stations.map(station => station.id)).size).toBe(stations.length)
    for (const line of lines) {
      for (const pattern of line.patterns) {
        for (const stationId of pattern.stationIds) {
          expect(getStation(stationId)?.lines).toContain(line.id)
        }
      }
    }
  })

  it('represents each of the seven lines with a published service status', () => {
    expect(lines.map(line => [line.id, line.patterns.map(pattern => pattern.status)])).toEqual([
      ['red', ['open', 'open']],
      ['green', ['open', 'open']],
      ['gold', ['open']],
      ['orange', ['open', 'suspended']],
      ['pink', ['suspended']],
      ['turquoise', ['suspended']],
      ['purple', ['planned']],
    ])
  })

  it('includes the planned Purple route and keeps unopened Pink and Turquoise stops planned', () => {
    expect(getLine('purple')?.patterns[0]).toMatchObject({
      status: 'planned',
      stationIds: ['lusail-qnb-tram', 'grand-masjed', 'lusail-boulevard', 'downtown-lusail', 'al-saad-plaza'],
    })
    expect(getStation('downtown-lusail')).toMatchObject({ status: 'suspended', lines: ['orange', 'turquoise', 'purple'] })
    expect(getStation('grand-masjed')).toMatchObject({ status: 'planned', lines: ['turquoise', 'purple'] })
    expect(getStation('al-saad-plaza')).toMatchObject({ status: 'planned', lines: ['pink', 'purple'] })
    expect(getLine('turquoise')?.patterns[0]?.stationIds.slice(-3)).toEqual([
      'lusail-stadium', 'grand-masjed', 'lusail-qnb-tram',
    ])
    expect(planJourney('legtaifiya-tram', 'grand-masjed')).toBeNull()
    expect(planJourney('legtaifiya-tram', 'al-saad-plaza')).toBeNull()
  })

  it('finds stations by Arabic, Latin aliases and destination names', () => {
    expect(searchStations('مطار حمد الدولي')[0]?.id).toBe('hamad-international-airport-t1')
    expect(searchStations('HIA')[0]?.id).toBe('hamad-international-airport-t1')
    expect(searchStations('Place Vendôme')[0]?.id).toBe('tarfat-south')
    expect(searchStations('legtaifiya tram')[0]?.id).toBe('legtaifiya-tram')
  })
})

describe('deterministic journey planner', () => {
  it('boards the airport branch from Msheireb and records direction', () => {
    expect(planJourney('msheireb', 'hamad-international-airport-t1')).toMatchObject({
      transfers: 0,
      stops: 5,
      legs: [{
        type: 'ride',
        lineId: 'red',
        directionId: 'hamad-international-airport-t1',
        stationIds: [
          'msheireb', 'al-doha-al-jadeda', 'umm-ghuwailina', 'al-matar-al-qadeem',
          'oqba-ibn-nafie', 'hamad-international-airport-t1',
        ],
      }],
    })
  })

  it('changes at Oqba Ibn Nafie between the airport and Al Wakra branches', () => {
    const trip = planJourney('al-wakra', 'hamad-international-airport-t1')
    expect(trip?.transfers).toBe(1)
    expect(trip?.legs[1]).toEqual({
      type: 'transfer', fromId: 'oqba-ibn-nafie', toId: 'oqba-ibn-nafie', fromLineId: 'red', toLineId: 'red',
    })
  })

  it('changes Green Line services at Msheireb for Al Mansoura', () => {
    const trip = planJourney('education-city', 'al-mansoura')
    expect(trip?.transfers).toBe(1)
    expect(trip?.legs[1]).toEqual({
      type: 'transfer', fromId: 'msheireb', toId: 'msheireb', fromLineId: 'green', toLineId: 'green',
    })
  })

  it('returns alternatives at the documented transfer stations', () => {
    const trip = planJourney('qatar-university', 'education-city', { preference: 'fewest-transfers' })
    expect(trip?.legs[1]).toMatchObject({ type: 'transfer', fromId: 'al-bidda', toId: 'al-bidda' })
    const options = planAlternatives('qatar-university', 'education-city')
    expect(options.some(option => option.legs[1]?.fromId === 'msheireb')).toBe(true)
    expect(planAlternatives('qatar-university', 'education-city')).toEqual(options)
  })

  it('transfers to the active tram segment at Legtaifiya and excludes suspended and planned stops', () => {
    const trip = planJourney('msheireb', 'tarfat-south', { preference: 'accessible' })
    expect(trip?.accessibility).toBe('unknown')
    expect(trip?.legs[1]).toEqual({
      type: 'transfer', fromId: 'legtaifiya', toId: 'legtaifiya-tram', fromLineId: 'red', toLineId: 'orange',
    })
    expect(planJourney('msheireb', 'lusail-qnb-tram')).toBeNull()
    expect(planJourney('msheireb', 'lusail-boulevard')).toBeNull()
  })

  it('handles unknown stations and journeys with identical endpoints', () => {
    expect(planJourney('missing', 'msheireb')).toBeNull()
    expect(planJourney('msheireb', 'msheireb')).toEqual({
      stops: 0, transfers: 0, legs: [], stationIds: ['msheireb'], accessibility: 'verified',
    })
  })
})

describe('passenger guidance sources', () => {
  it('describes regular hours and published fares with effective dates', () => {
    expect(fareGuidance.standard.single).toBe(2)
    expect(fareGuidance.source.effectiveDate).toBe('2024-08-05')
    expect(operatingHours.metro.friday.opens).toBe('09:00')
    expect(operatingHours.status).toBe('scheduled')
  })

  it('shows verified schedule exceptions only during their Qatar service windows', () => {
    expect(getServiceNotices(new Date('2026-11-29T23:59:59Z'), 'metro'))
      .toMatchObject([{ id: 'grand-prix-hours-2026' }])
    expect(getServiceNotices(new Date('2026-11-30T00:00:00Z'), 'metro')).toEqual([])
    expect(getServiceNotices(new Date('2026-11-30T00:00:00Z'), 'tram'))
      .toMatchObject([{ id: 'lusail-tram-at-grade-suspension' }])
  })

  it('returns an empty, unavailable board when no provider is authorised', async () => {
    const board = await unavailableDepartureProvider.getDepartures('msheireb')
    expect(board).toEqual(unavailableDepartures('msheireb'))
    expect(board.status).toBe('unavailable')
    expect(board.departures).toEqual([])
  })
})
