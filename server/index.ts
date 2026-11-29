import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getBusConnections } from '../src/bus/index.ts'
import { findDirectBusRides } from '../src/bus/rides.ts'
import { busServiceSource } from '../src/bus/services.ts'
import { fareGuidance, getServiceNotices, getStation, operatingHours, planJourney, searchStations, stations } from '../src/transit/index.ts'
import { createDepartureProvider, parseOperationalData } from './departures.ts'
import { createLocalVoiceProvider } from './localVoice.ts'
import { attachVoiceServer } from './voice.ts'
import type { VoiceStatus } from '../src/voice/protocol.ts'
import { createWalkingProvider, parseCoordinate } from './walking.ts'

const env = process.env
const port = Number(env.PORT ?? 8787)
const host = env.HOST ?? '127.0.0.1'
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const stationIds = new Set(stations.map(station => station.id))
const firebaseProjectId = env.FIREBASE_PROJECT_ID
const loopbackBind = host === '127.0.0.1' || host === '::1'
if (firebaseProjectId && (env.FIREBASE_AUTH_EMULATOR_HOST || env.FIRESTORE_EMULATOR_HOST) &&
  (!loopbackBind || env.METROAI_PUBLIC_ORIGIN || firebaseProjectId !== 'demo-metroai' ||
  env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' || env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8089')) {
  throw new Error('Firebase Admin emulators require the demo project and loopback-only preview')
}
const firebaseApp = firebaseProjectId ? initializeApp({ credential: applicationDefault(), projectId: firebaseProjectId }) : undefined

async function verifyKioskToken(token: string): Promise<false | { stationId: string }> {
  if (!firebaseApp) return false
  try {
    const claims = await getAuth(firebaseApp).verifyIdToken(token, true)
    const { tenantId, stationId, role, uid } = claims
    const slug = /^[a-z0-9][a-z0-9-]{0,63}$/u
    if (role !== 'kiosk' || typeof tenantId !== 'string' || typeof stationId !== 'string' ||
      !slug.test(tenantId) || !slug.test(stationId) || uid.includes('/')) return false
    const firestore = getFirestore(firebaseApp)
    const tenant = firestore.collection('tenants').doc(tenantId)
    const [membership, station] = await firestore.getAll(tenant.collection('members').doc(uid), tenant.collection('stations').doc(stationId))
    const member = membership.data()
    if (member?.active !== true || member.role !== role || member.stationId !== stationId || station.get('active') !== true) return false
    return { stationId }
  } catch {
    return false
  }
}

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(body))
}

const dataPath = env.METROAI_OPERATIONAL_DATA
const departures = createDepartureProvider({
  data: dataPath ? parseOperationalData(await readFile(dataPath, 'utf8')) : undefined,
  realtimeUrl: env.GTFS_REALTIME_URL,
  bearer: env.GTFS_REALTIME_BEARER,
})
const selectedVoice = env.METROAI_VOICE_PROVIDER || (env.GEMINI_API_KEY ? 'gemini' : 'local')
if (selectedVoice !== 'local' && selectedVoice !== 'gemini') {
  throw new Error('METROAI_VOICE_PROVIDER must be local or gemini')
}
const localVoice = selectedVoice === 'local' ? createLocalVoiceProvider({
  stationId: env.VITE_STATION_ID,
  getDepartures: departures,
}) : undefined
const allowLoopback = loopbackBind && (selectedVoice === 'local' || env.METROAI_VOICE_LOCAL_DEV === '1')
const geminiLanguages = ['en', 'ar', 'hi', 'ur', 'ml', 'ta', 'ne', 'bn', 'fil', 'sw', 'fr']
const voiceStatus: VoiceStatus = localVoice?.status ?? (env.GEMINI_API_KEY ? {
  provider: 'gemini', microphone: true, text: true, spokenLanguages: geminiLanguages, outputLanguages: geminiLanguages,
} : { provider: 'unavailable', microphone: false, text: false, spokenLanguages: [], outputLanguages: [] })
const walking = createWalkingProvider(env.VALHALLA_ROUTE_URL, env.VALHALLA_BEARER)

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.geojson': 'application/geo+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
}

async function staticSite(request: IncomingMessage, response: ServerResponse, pathname: string) {
  const file = pathname === '/' || /^\/operator(?:\/kiosk)?\/?$/u.test(pathname)
    ? resolve(dist, 'index.html')
    : resolve(dist, `.${decodeURIComponent(pathname)}`)
  if (!file.startsWith(`${resolve(dist)}${sep}`) || file.split(sep).some(part => part.startsWith('.'))) {
    return json(response, 404, { error: 'Not found' })
  }
  const info = await stat(file).catch(() => undefined)
  if (!info?.isFile()) return json(response, 404, { error: 'Not found' })
  response.writeHead(200, {
    'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  if (request.method === 'HEAD') response.end()
  else createReadStream(file).on('error', () => response.destroy()).pipe(response)
}

const quota = new Map<string, { until: number; count: number }>()
function allowProviderRequest(address: string) {
  const now = Date.now()
  if (quota.size > 2_000) {
    for (const [key, entry] of quota) if (entry.until <= now) quota.delete(key)
    if (quota.size > 2_000 && !quota.has(address)) return false
  }
  let entry = quota.get(address)
  if (!entry || entry.until <= now) {
    entry = { until: now + 60_000, count: 0 }
    quota.set(address, entry)
  }
  return ++entry.count <= 60
}

async function dispatch(request: IncomingMessage, response: ServerResponse) {
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('X-Frame-Options', 'DENY')
  response.setHeader('Referrer-Policy', 'no-referrer')
  response.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)')
  const url = new URL(request.url ?? '/', 'http://localhost')
  const providerRoute = url.pathname === '/api/departures' || url.pathname === '/api/walking'
  const validMethod = url.pathname === '/api/walking' ? request.method === 'POST'
    : request.method === 'GET' || (request.method === 'HEAD' && !providerRoute)
  if (!validMethod) return json(response, 405, { error: 'Method not allowed' })

  if (url.pathname === '/api/health') return json(response, 200, { status: 'ok' })
  if (url.pathname === '/api/voice/status') return json(response, 200, voiceStatus)
  if (url.pathname === '/api/bus-connections') {
    const connections = getBusConnections(url.searchParams.get('stationId') ?? '')
    if (!connections) return json(response, 400, { error: 'Unknown rail station' })
    return json(response, 200, connections)
  }

  if (url.pathname === '/api/bus-rides') {
    const from = url.searchParams.get('from') ?? ''
    const to = url.searchParams.get('to') ?? ''
    if (from === to || !stationIds.has(from) || !stationIds.has(to)) {
      return json(response, 400, { error: 'Select two different rail stations' })
    }
    return json(response, 200, { from, to, rides: findDirectBusRides(from, to), source: busServiceSource })
  }

  if (providerRoute) {
    if (request.headers['sec-fetch-site'] === 'cross-site') return json(response, 403, { error: 'Cross-site requests are unavailable' })
    if (!allowProviderRequest(request.socket.remoteAddress ?? 'unknown')) return json(response, 429, { error: 'Try again in a minute' })
    if (url.pathname === '/api/departures') {
      const stationId = url.searchParams.get('stationId') ?? ''
      if (!stationIds.has(stationId)) return json(response, 400, { error: 'Unknown station' })
      return json(response, 200, await departures(stationId))
    }
    if (url.search || request.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return json(response, 400, { error: 'Expected JSON coordinates' })
    }
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of request.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
      size += chunk.length
      if (size > 1024) {
        response.setHeader('Connection', 'close')
        return json(response, 413, { error: 'Request exceeds size limit' })
      }
      chunks.push(chunk)
    }
    let body: { from?: unknown; to?: unknown } | null
    try {
      body = JSON.parse(Buffer.concat(chunks).toString())
    } catch {
      return json(response, 400, { error: 'Invalid JSON' })
    }
    const from = parseCoordinate(body?.from)
    const to = parseCoordinate(body?.to)
    if (!from || !to) return json(response, 400, { error: 'Invalid Doha coordinates' })
    return json(response, 200, await walking(from, to))
  }
  if (url.pathname.startsWith('/api/')) return json(response, 404, { error: 'Not found' })
  await staticSite(request, response, url.pathname)
}

const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000, maxHeaderSize: 8192 }, (request, response) => {
  void dispatch(request, response).catch(error => {
    if (response.headersSent) return response.destroy()
    if (error instanceof URIError) return json(response, 400, { error: 'Invalid path' })
    json(response, 500, { error: 'Service unavailable' })
  })
})

const allowedOrigin = env.METROAI_PUBLIC_ORIGIN ? new URL(env.METROAI_PUBLIC_ORIGIN) : undefined
if (allowedOrigin && (allowedOrigin.protocol !== 'https:' || allowedOrigin.origin !== env.METROAI_PUBLIC_ORIGIN)) {
  throw new Error('METROAI_PUBLIC_ORIGIN must be an exact HTTPS origin')
}

attachVoiceServer(server, {
  allowedOrigin: allowedOrigin?.origin,
  allowLoopback,
  localProvider: localVoice,
  apiKey: env.GEMINI_API_KEY,
  model: env.GEMINI_LIVE_MODEL,
  verifyToken: verifyKioskToken,
  stationId: env.VITE_STATION_ID,
  tools: {
    planJourney(originId, destinationId) {
      const journey = planJourney(originId, destinationId)
      return journey ? { ok: true, journey } : { ok: false, message: 'No verified route is available.' }
    },
    showStation(stationId) {
      const station = getStation(stationId)
      return station ? { ok: true, station } : { ok: false }
    },
    searchStations(query) {
      return { stations: searchStations(query).slice(0, 8) }
    },
    getBusConnections(stationId) {
      const connections = getBusConnections(stationId)
      if (!connections) return { ok: false, message: 'Unknown rail station.' }
      return {
        ok: true,
        station: connections.station,
        departuresStatus: connections.departuresStatus,
        routeCount: connections.verifiedRoutes.length,
        verifiedRoutes: connections.verifiedRoutes.slice(0, 12).map(route => ({
          id: route.id, name: route.name, kind: route.kind, sourceUrl: route.sourceUrl,
          boarding: route.boarding.filter(stop => stop.railStationId === stationId).slice(0, 3),
        })),
        terminals: connections.terminals.map(({ name, relationship }) => ({ name, relationship })),
        nearbyStops: connections.nearbyStops.slice(0, 6),
      }
    },
    async getPassengerInfo(topic, stationId) {
      if (topic === 'fares') return { source: fareGuidance }
      if (topic === 'operating-hours') return { hours: operatingHours, notices: getServiceNotices(new Date()) }
      if (topic === 'departures' && stationId && stationIds.has(stationId)) return { board: await departures(stationId) }
      return { status: 'unavailable', message: 'Please check official Qatar Rail information or ask station staff.' }
    },
  },
})

server.listen(port, host, () => console.log(`MetroAI server listening on ${host}:${port}`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(error => process.exit(error ? 1 : 0))
    setTimeout(() => process.exit(1), 3000).unref()
  })
}
