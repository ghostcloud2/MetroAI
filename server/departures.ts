import GtfsRealtimeBindings from 'gtfs-realtime-bindings'
import { unavailableBoard } from '../src/operations.ts'
import type { Departure, DepartureBoard, ServiceAlert } from '../src/operations.ts'
import { providerUrl, readBounded } from './network.ts'

interface StopBinding {
  stopId: string
  platform?: string
}

interface ScheduleRecord {
  id: string
  stationId: string
  destination: string
  departureTime: string
  platform?: string
  tripId?: string
  serviceDate?: string
}

export interface OperationalData {
  source: string
  effectiveFrom: string
  effectiveUntil: string
  stops: Record<string, StopBinding[]>
  tripHeadsigns: Record<string, string>
  departures: ScheduleRecord[]
}

const CACHE_MS = 20_000
const FRESH_MS = 120_000
const WINDOW_MS = 90 * 60_000
const LIMIT = 12

function textContent(value: unknown, max = 200): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function timestamp(value: unknown): value is string {
  return typeof value === 'string' && /(?:Z|[+-]\d{2}:\d{2})$/u.test(value) && Number.isFinite(Date.parse(value))
}

export function parseOperationalData(contents: string): OperationalData {
  const data: unknown = JSON.parse(contents)
  if (!object(data) || !textContent(data.source, 160) || !timestamp(data.effectiveFrom) ||
    !timestamp(data.effectiveUntil) || Date.parse(data.effectiveUntil) <= Date.parse(data.effectiveFrom) ||
    !object(data.stops) || !object(data.tripHeadsigns) || !Array.isArray(data.departures)) {
    throw new Error('Invalid operational data contract')
  }
  for (const bindings of Object.values(data.stops)) {
    if (!Array.isArray(bindings) || !bindings.every(binding => object(binding) && textContent(binding.stopId) &&
      (binding.platform === undefined || textContent(binding.platform, 40)))) throw new Error('Invalid operational stop binding')
  }
  if (!Object.values(data.tripHeadsigns).every(value => textContent(value))) throw new Error('Invalid trip headsign')
  for (const record of data.departures as unknown[]) {
    if (!object(record) || !textContent(record.id) || !textContent(record.stationId) || !textContent(record.destination) ||
      !timestamp(record.departureTime) || (record.platform !== undefined && !textContent(record.platform, 40)) ||
      (record.tripId !== undefined && !textContent(record.tripId)) ||
      (record.serviceDate !== undefined && (typeof record.serviceDate !== 'string' || !/^\d{8}$/u.test(record.serviceDate)))) {
      throw new Error('Invalid scheduled departure record')
    }
  }
  return data as unknown as OperationalData
}

type Feed = ReturnType<typeof GtfsRealtimeBindings.transit_realtime.FeedMessage.decode>

function toMillis(value: unknown): number {
  const seconds = typeof value === 'object' && value !== null && 'toString' in value
    ? Number(value.toString()) : Number(value)
  return Number.isSafeInteger(seconds) && seconds > 0 && seconds < 8e12 ? seconds * 1000 : NaN
}

function visibleRows(items: Departure[], now: number): Departure[] {
  return items.filter(item => {
    const time = Date.parse(item.departureTime)
    return time >= now && time <= now + WINDOW_MS
  }).sort((left, right) => left.departureTime.localeCompare(right.departureTime)).slice(0, LIMIT)
}

function effective(data: OperationalData, now: number) {
  return now >= Date.parse(data.effectiveFrom) && now < Date.parse(data.effectiveUntil)
}

function translation(translations: { text: string; language?: string | null }[] | null | undefined) {
  return translations?.find(item => item.language?.split('-')[0] === 'en')?.text ?? translations?.[0]?.text
}

function freshFeedStamp(feed: Feed, now: number): number | undefined {
  const stamp = toMillis(feed.header.timestamp)
  if (Number.isFinite(stamp) && now - stamp <= FRESH_MS && stamp - now <= 30_000 &&
    feed.header.incrementality !== GtfsRealtimeBindings.transit_realtime.FeedHeader.Incrementality.DIFFERENTIAL) return stamp
}

function realtimeBoard(feed: Feed, data: OperationalData, stationId: string, now: number): DepartureBoard | undefined {
  const stamp = freshFeedStamp(feed, now)
  if (stamp === undefined) return
  const bindings = data.stops[stationId]
  if (!Object.hasOwn(data.stops, stationId) || !bindings?.length) return
  const platformByStop = new Map(bindings.map(binding => [binding.stopId, binding.platform]))
  const rows: Departure[] = []
  const alerts: ServiceAlert[] = []
  const tripRelationship = GtfsRealtimeBindings.transit_realtime.TripDescriptor.ScheduleRelationship
  const stopRelationship = GtfsRealtimeBindings.transit_realtime.TripUpdate.StopTimeUpdate.ScheduleRelationship

  for (const entity of feed.entity) {
    if (entity.isDeleted) continue
    const alert = entity.alert
    const applies = alert?.informedEntity?.some(scope =>
      scope.stopId ? platformByStop.has(scope.stopId) : !scope.trip && !scope.routeId && scope.routeType == null)
    if (alert && applies && (!alert.activePeriod?.length || alert.activePeriod.some(period =>
      (!period.start || toMillis(period.start) <= now) && (!period.end || toMillis(period.end) > now)))) {
      const title = translation(alert.headerText?.translation)
      const description = translation(alert.descriptionText?.translation)
      if (title) alerts.push({ id: entity.id, title: title.slice(0, 200), description: description?.slice(0, 1000) })
    }

    const update = entity.tripUpdate
    const tripId = update?.trip.tripId
    if (!update || !tripId || update.trip.scheduleRelationship === tripRelationship.CANCELED ||
      update.trip.scheduleRelationship === tripRelationship.DELETED || !Object.hasOwn(data.tripHeadsigns, tripId)) continue
    for (const stop of update.stopTimeUpdate ?? []) {
      const { stopId, stopSequence, departure, scheduleRelationship } = stop
      if (!stopId || !platformByStop.has(stopId) || scheduleRelationship === stopRelationship.SKIPPED ||
        scheduleRelationship === stopRelationship.NO_DATA) continue
      const time = toMillis(departure?.time)
      if (!Number.isFinite(time) || time < now || time > now + WINDOW_MS) continue
      rows.push({
        id: `${entity.id}-${stopSequence ?? stopId}`,
        destination: data.tripHeadsigns[tripId],
        departureTime: new Date(time).toISOString(),
        platform: platformByStop.get(stopId),
        status: departure?.uncertainty ? 'estimated' : 'live',
      })
    }
  }

  const items = visibleRows(rows, now)
  if (!items.length && !alerts.length) return
  return { stationId, status: items.some(item => item.status === 'live') || alerts.length ? 'live' : 'estimated',
    items, alerts: alerts.slice(0, LIMIT), source: data.source, updatedAt: new Date(stamp).toISOString() }
}

export function createDepartureProvider(options: {
  data?: OperationalData
  realtimeUrl?: string
  bearer?: string
  request?: typeof fetch
  now?: () => number
}) {
  const url = providerUrl(options.realtimeUrl)
  const request = options.request ?? fetch
  const clock = options.now ?? Date.now
  let cached: { expires: number; feed: Promise<Feed | undefined> } | undefined

  function realtime(now: number) {
    if (!url) return Promise.resolve(undefined)
    if (!cached || cached.expires <= now) {
      cached = {
        expires: now + CACHE_MS,
        feed: request(url, {
          headers: options.bearer ? { Authorization: `Bearer ${options.bearer}` } : undefined,
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        }).then(response => readBounded(response, 8_000_000))
          .then(bytes => GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(bytes))
          .catch(() => undefined),
      }
    }
    return cached.feed
  }

  const byStation = new Map<string, ScheduleRecord[]>()
  for (const row of options.data?.departures ?? []) {
    let records = byStation.get(row.stationId)
    if (!records) {
      records = []
      byStation.set(row.stationId, records)
    }
    records.push(row)
  }

  function suppressedTrips(feed: Feed | undefined, stationStops: StopBinding[], now: number) {
    const suppressed = new Set<string>()
    if (!feed || freshFeedStamp(feed, now) === undefined) return suppressed
    const stopIds = new Set(stationStops.map(binding => binding.stopId))
    const tripRelationship = GtfsRealtimeBindings.transit_realtime.TripDescriptor.ScheduleRelationship
    const stopRelationship = GtfsRealtimeBindings.transit_realtime.TripUpdate.StopTimeUpdate.ScheduleRelationship
    for (const { isDeleted, tripUpdate } of feed.entity) {
      const trip = tripUpdate?.trip
      if (isDeleted || !trip?.tripId || !tripUpdate) continue
      const cancelled = trip.scheduleRelationship === tripRelationship.CANCELED || trip.scheduleRelationship === tripRelationship.DELETED
      const skipped = tripUpdate.stopTimeUpdate?.some(stop =>
        stop.stopId && stopIds.has(stop.stopId) && stop.scheduleRelationship === stopRelationship.SKIPPED)
      if (cancelled || skipped) suppressed.add(JSON.stringify([trip.tripId, trip.startDate || null]))
    }
    return suppressed
  }

  return async (stationId: string): Promise<DepartureBoard> => {
    const data = options.data
    const now = clock()
    if (!data || !effective(data, now) || !Object.hasOwn(data.stops, stationId)) return unavailableBoard(stationId)
    const feed = await realtime(now)
    if (feed) {
      const board = realtimeBoard(feed, data, stationId, now)
      if (board) return board
    }
    const suppressed = suppressedTrips(feed, data.stops[stationId], now)
    const items = visibleRows((byStation.get(stationId) ?? []).filter(row => !row.tripId ||
      (!suppressed.has(JSON.stringify([row.tripId, null])) && !suppressed.has(JSON.stringify([row.tripId, row.serviceDate]))))
      .map(({ id, destination, departureTime, platform }) => ({
        id, destination, departureTime: new Date(departureTime).toISOString(), platform, status: 'scheduled',
      })), now)
    return { stationId, status: 'scheduled', items, source: data.source }
  }
}
