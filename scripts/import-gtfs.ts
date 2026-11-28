import { readFile, stat, writeFile } from 'node:fs/promises'
import { parse } from 'csv-parse/sync'
import { unzipSync } from 'fflate'
import { parseOperationalData } from '../server/departures.ts'
import type { OperationalData } from '../server/departures.ts'

const DAY = 86_400_000
const QATAR_OFFSET = 3 * 3_600_000
const dayCodes = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const requiredFiles = ['agency.txt', 'trips.txt', 'stop_times.txt', 'stops.txt']
const supportedFiles = new Set([...requiredFiles, 'calendar.txt', 'calendar_dates.txt'])

function ymd(time: number) {
  return new Date(time).toISOString().slice(0, 10).replaceAll('-', '')
}

function dateOnly(value: string, label: string): number {
  const time = Date.parse(`${value}T00:00:00Z`)
  if (!/^\d{4}-\d\d-\d\d$/u.test(value) || !Number.isFinite(time) || ymd(time) !== value.replaceAll('-', '')) {
    throw new Error(`Invalid ${label} date`)
  }
  return time
}

function seconds(value: string) {
  if (!/^\d{1,2}:[0-5]\d:[0-5]\d$/u.test(value)) throw new Error('Malformed GTFS departure time')
  const [h, m, s] = value.split(':').map(Number)
  return (h * 3600 + m * 60 + s) * 1000
}

const [feedFile, bindingsFile, firstDate, lastDate, output] = process.argv.slice(2)
if (!feedFile || !bindingsFile || !firstDate || !lastDate || !output) {
  throw new Error('Usage: npm run gtfs:import -- feed.zip bindings.json YYYY-MM-DD YYYY-MM-DD output.json')
}
const first = dateOnly(firstDate, 'first')
const last = dateOnly(lastDate, 'last')
if (last <= first || last - first > 62 * DAY) throw new Error('Schedule window must be between 1 and 62 days')

type Row = Record<string, string>
const inputSize = (await stat(feedFile)).size
if (inputSize > 20_000_000) throw new Error('GTFS archive exceeds 20 MB')
let expandedSize = 0
const archive = unzipSync(new Uint8Array(await readFile(feedFile)), {
  filter: ({ name, originalSize }) => {
    if (name === 'frequencies.txt') throw new Error('Frequency-based GTFS requires a separate schedule adapter')
    if (!supportedFiles.has(name)) return false
    expandedSize += originalSize
    if (expandedSize > 50_000_000) throw new Error('Supported GTFS files exceed 50 MB unpacked')
    return true
  },
})
if (requiredFiles.some(name => !archive[name]) || (!archive['calendar.txt'] && !archive['calendar_dates.txt'])) {
  throw new Error('GTFS ZIP lacks required agency, stops, trips, stop times or calendar files')
}
function rows(name: string): Row[] {
  return archive[name]
    ? parse(new TextDecoder().decode(archive[name]), { bom: true, columns: true, skip_empty_lines: true, max_record_size: 65_536 }) as Row[]
    : []
}
const agencies = rows('agency.txt')
if (!agencies.length || agencies.some(row => !['Asia/Qatar', 'Asia/Riyadh'].includes(row.agency_timezone))) {
  throw new Error('The Qatar schedule importer requires UTC+03:00 Gulf service calendars')
}

const data: OperationalData = parseOperationalData(JSON.stringify({
  ...JSON.parse(await readFile(bindingsFile, 'utf8')),
  effectiveFrom: new Date(first - QATAR_OFFSET).toISOString(),
  effectiveUntil: new Date(last - QATAR_OFFSET).toISOString(),
  tripHeadsigns: {},
  departures: [],
}))
const validStops = new Set(rows('stops.txt').map(row => row.stop_id))
const stationByStop = new Map<string, { stationId: string; platform?: string }>()
for (const [stationId, stops] of Object.entries(data.stops)) {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/u.test(stationId)) throw new Error('Invalid kiosk station ID')
  for (const binding of stops) {
    if (!validStops.has(binding.stopId) || stationByStop.has(binding.stopId)) throw new Error('Unknown or duplicated GTFS stop mapping')
    stationByStop.set(binding.stopId, { stationId, platform: binding.platform })
  }
}
const trips = rows('trips.txt')
const calendars = rows('calendar.txt')
const modifications = new Map<string, Map<string, boolean>>()
for (const row of rows('calendar_dates.txt')) {
  const exceptions = modifications.get(row.date) ?? new Map<string, boolean>()
  if (row.exception_type !== '1' && row.exception_type !== '2') throw new Error('Unsupported GTFS calendar exception')
  exceptions.set(row.service_id, row.exception_type === '1')
  modifications.set(row.date, exceptions)
}

const stopsByTrip = new Map<string, { stationId: string; platform?: string; time: number; sequence: string }[]>()
for (const row of rows('stop_times.txt')) {
  const binding = stationByStop.get(row.stop_id)
  if (!binding || !row.departure_time || row.pickup_type === '1') continue
  const calls = stopsByTrip.get(row.trip_id) ?? []
  calls.push({ ...binding, time: seconds(row.departure_time), sequence: row.stop_sequence })
  stopsByTrip.set(row.trip_id, calls)
}

const headsigns: Record<string, string> = Object.create(null)
for (let date = first - 4 * DAY; date < last; date += DAY) {
  const key = ymd(date)
  const day = dayCodes[new Date(date).getUTCDay()]
  const active = new Set(calendars.filter(row => row.start_date <= key && key <= row.end_date && row[day] === '1').map(row => row.service_id))
  for (const [service, enabled] of modifications.get(key) ?? []) {
    if (enabled) active.add(service)
    else active.delete(service)
  }
  for (const trip of trips) {
    if (!active.has(trip.service_id) || !trip.trip_headsign?.trim()) continue
    headsigns[trip.trip_id] = trip.trip_headsign
    for (const call of stopsByTrip.get(trip.trip_id) ?? []) {
      const time = date - QATAR_OFFSET + call.time
      if (time < first - QATAR_OFFSET || time >= last - QATAR_OFFSET) continue
      if (data.departures.length >= 400_000) throw new Error('Schedule contains too many entries')
      data.departures.push({
        id: `${trip.trip_id}-${key}-${call.sequence}`,
        stationId: call.stationId,
        destination: trip.trip_headsign,
        departureTime: new Date(time).toISOString(),
        platform: call.platform,
        tripId: trip.trip_id,
        serviceDate: key,
      })
    }
  }
}
if (!data.departures.length) throw new Error('No departures in the selected date window and mapped stations')
data.tripHeadsigns = headsigns
const serialized = JSON.stringify(data)
parseOperationalData(serialized)
await writeFile(output, serialized, { flag: 'wx' })
console.log(`Wrote ${data.departures.length} departures from the verified GTFS schedule`)
