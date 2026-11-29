import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { strToU8, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { parseOperationalData } from './departures.ts'

const run = promisify(execFile)

it('imports a valid zip with Qatar calendar exceptions and after-midnight departures', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'metroai-gtfs-'))
  const output = join(folder, 'operations.json')
  try {
    const fixture: Record<string, string> = {
      'agency.txt': 'agency_name,agency_url,agency_timezone\nTest Operator,https://example.test,Asia/Qatar\n',
      'trips.txt': 'route_id,service_id,trip_id,trip_headsign\nR1,weekday,regular,Fixture regular\nR1,exception,extended,"Fixture, late rail"\n',
      'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type\nregular,12:00:00,12:01:00,stop-1,1,0\nextended,25:00:00,25:01:00,stop-1,1,0\n',
      'stops.txt': 'stop_id,stop_name,stop_lat,stop_lon\nstop-1,Fixture Stop,25.28,51.52\n',
      'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nweekday,1,1,1,1,1,1,1,20261128,20261128\n',
      'calendar_dates.txt': 'service_id,date,exception_type\nweekday,20261128,2\nexception,20261128,1\n',
    }
    const feed = join(folder, 'feed.zip')
    const bindings = join(folder, 'bindings.json')
    await Promise.all([
      writeFile(feed, zipSync(Object.fromEntries(Object.entries(fixture).map(([file, data]) => [file, strToU8(data)])))),
      writeFile(bindings, JSON.stringify({ source: 'Test archive', stops: { msheireb: [{ stopId: 'stop-1', platform: 'fixture' }] } })),
    ])
    await run(process.execPath, ['--import', 'tsx', 'scripts/import-gtfs.ts', feed, bindings, '2026-11-29', '2026-11-30', output])
    const result = parseOperationalData(await readFile(output, 'utf8'))
    expect(result.effectiveFrom).toBe('2026-11-28T21:00:00.000Z')
    expect(result.departures).toEqual([{
      id: 'extended-20261128-1',
      stationId: 'msheireb',
      destination: 'Fixture, late rail',
      departureTime: '2026-11-28T22:01:00.000Z',
      platform: 'fixture',
      tripId: 'extended',
      serviceDate: '20261128',
    }])
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}, 15_000)
