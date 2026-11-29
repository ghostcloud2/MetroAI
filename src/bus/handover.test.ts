import { describe, expect, it } from 'vitest'
import { createBusHandoverUrl, readBusHandoverQuery } from './handover'
import { getNearbyBusStops } from './index'

const stationId = 'msheireb'
const site = 'https://metro.example/?session=removed#old'

function validSelection() {
  const nearby = getNearbyBusStops(stationId).find(({ stop }) => stop.id)
  if (!nearby) throw new Error('The bundled Msheireb bus mapping must supply a nearby stop')
  return { stationId, stopId: nearby.stop.id }
}

describe('mapped bus stop handover', () => {
  it('round-trips a station and mapped stop with no other query or hash fields', () => {
    const selection = validSelection()
    const result = createBusHandoverUrl(selection, site)
    expect(result).not.toBeNull()
    const url = new URL(result!)
    expect([...url.searchParams.keys()]).toEqual(['bus'])
    expect(url.hash).toBe('')
    expect(readBusHandoverQuery(url.search)).toEqual(selection)
  })

  it('rejects a real mapped stop paired with a different station', () => {
    const selection = validSelection()
    const wrongStation = 'hamad-international-airport-t1'
    expect(getNearbyBusStops(wrongStation).some(({ stop }) => stop.id === selection.stopId)).toBe(false)
    expect(readBusHandoverQuery(`?bus=${wrongStation},${selection.stopId}`)).toBeNull()
    expect(createBusHandoverUrl({ ...selection, stationId: wrongStation }, site)).toBeNull()
  })

  it('keeps the existing rail handover as the only selection in a mixed URL', () => {
    const selection = validSelection()
    expect(readBusHandoverQuery(`?journey=msheireb,lusail-qnb,fewest-stops&bus=${selection.stationId},${selection.stopId}`)).toBeNull()
  })

  it.each([
    '',
    '?bus=',
    '?bus=msheireb',
    '?bus=msheireb,unknown-stop',
    '?bus=unknown-station,unknown-stop',
    '?bus=msheireb,unknown-stop,extra',
    '?bus=msheireb,%00',
    `?bus=${'a'.repeat(161)}`,
  ])('rejects a missing, unrecognized or malformed selection (%s)', (search) => {
    expect(readBusHandoverQuery(search)).toBeNull()
  })

  it('rejects duplicate bus parameters and invalid sharing origins', () => {
    const selection = validSelection()
    const repeated = `bus=${selection.stationId},${selection.stopId}`
    expect(readBusHandoverQuery(`?${repeated}&${repeated}`)).toBeNull()
    expect(createBusHandoverUrl(selection, 'javascript:alert(1)')).toBeNull()
    expect(createBusHandoverUrl(selection, 'https://account:secret@metro.example/')).toBeNull()
    expect(createBusHandoverUrl(selection, '/invalid-site')).toBeNull()
  })
})
