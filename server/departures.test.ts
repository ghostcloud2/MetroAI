import GtfsRealtimeBindings from 'gtfs-realtime-bindings'
import { describe, expect, it, vi } from 'vitest'
import { createDepartureProvider, parseOperationalData } from './departures.ts'

const now = Date.parse('2026-11-28T16:00:00Z')
const schedule = {
  source: 'Operator test fixture',
  effectiveFrom: '2026-11-28T00:00:00+03:00',
  effectiveUntil: '2026-11-29T00:00:00+03:00',
  stops: { msheireb: [{ stopId: 'test-stop', platform: '2' }] },
  tripHeadsigns: { 'test-trip': 'Test destination' },
  departures: [{
    id: 'scheduled-fixture', stationId: 'msheireb', destination: 'Test destination',
    departureTime: '2026-11-28T19:10:00+03:00', tripId: 'test-trip', serviceDate: '20261128',
  }],
}
const { FeedMessage, TripDescriptor, TripUpdate } = GtfsRealtimeBindings.transit_realtime
const seconds = now / 1000

function feed(timestamp = seconds, options: { cancelled?: boolean; estimated?: boolean; skipped?: boolean } = {}) {
  return FeedMessage.encode({
    header: { gtfsRealtimeVersion: '2.0', timestamp },
    entity: [{
      id: 'fixture-entity',
      tripUpdate: {
        trip: {
          tripId: 'test-trip', startDate: '20261128',
          scheduleRelationship: options.cancelled ? TripDescriptor.ScheduleRelationship.CANCELED : undefined,
        },
        stopTimeUpdate: [{
          stopId: 'test-stop', departure: { time: seconds + 300, uncertainty: options.estimated ? 20 : 0 },
          scheduleRelationship: options.skipped ? TripUpdate.StopTimeUpdate.ScheduleRelationship.SKIPPED : undefined,
        }],
      },
    }],
  }).finish()
}

function makeProvider(bytes: Uint8Array, fetchMock = vi.fn<typeof fetch>(async () => new Response(Uint8Array.from(bytes)))) {
  return createDepartureProvider({ data: schedule, realtimeUrl: 'https://feeds.example/gtfs', request: fetchMock, now: () => now })
}

describe('departure provenance', () => {
  it('returns unavailable without authorized data or outside the effective date', async () => {
    expect(await createDepartureProvider({})('msheireb')).toEqual({ stationId: 'msheireb', items: [], status: 'unavailable' })
    expect((await createDepartureProvider({ data: schedule, now: () => now + 86_400_000 })('msheireb')).status).toBe('unavailable')
  })

  it('uses the configured schedule and never labels the row live for stale or invalid feeds', async () => {
    for (const bytes of [feed(seconds - 300), new Uint8Array([255, 255])]) {
      const board = await makeProvider(bytes)('msheireb')
      expect(board.items[0]).toMatchObject({ status: 'scheduled', departureTime: '2026-11-28T16:10:00.000Z' })
      expect(board.items[0]).not.toHaveProperty('tripId')
    }
  })

  it('reads fresh protobuf predictions, distinguishes estimates and coalesces provider calls', async () => {
    const bytes = feed()
    const request = vi.fn<typeof fetch>(async () => new Response(Uint8Array.from(bytes)))
    const departures = makeProvider(bytes, request)
    const boards = await Promise.all([departures('msheireb'), departures('msheireb')])
    expect(request).toHaveBeenCalledTimes(1)
    expect(boards[0].items[0]).toMatchObject({ status: 'live', platform: '2', departureTime: '2026-11-28T16:05:00.000Z' })
    const estimated = await makeProvider(feed(seconds, { estimated: true }))('msheireb')
    expect(estimated.status).toBe('estimated')
    expect(estimated.items[0].status).toBe('estimated')
  })

  it('suppresses cancelled trips and explicitly skipped stops in the scheduled fallback', async () => {
    for (const flag of [{ cancelled: true }, { skipped: true }]) {
      const board = await makeProvider(feed(seconds, flag))('msheireb')
      expect(board.items).toEqual([])
    }
  })

  it('rejects malformed configuration and insecure or embedded provider credentials', () => {
    expect(() => parseOperationalData('{"departures":[]}')).toThrow('Invalid operational data contract')
    expect(() => createDepartureProvider({ realtimeUrl: 'http://feeds.example' })).toThrow('HTTPS')
    expect(() => createDepartureProvider({ realtimeUrl: 'https://user:pass@feeds.example' })).toThrow('credentials')
  })
})
