import { providerUrl, readBounded } from './network.ts'

type Coordinate = [lng: number, lat: number]
export type WalkingRoute = { status: 'unavailable' } | {
  status: 'available'
  distanceMeters: number
  durationSeconds: number
  geometry: { type: 'LineString'; coordinates: Coordinate[] }
}

function isCoordinate(lng: number, lat: number) {
  return Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90
}

export function parseCoordinate(value: unknown): Coordinate | undefined {
  if (!Array.isArray(value) || value.length !== 2) return
  const [lng, lat] = value
  if (typeof lng !== 'number' || typeof lat !== 'number') return
  // Limit provider requests to Greater Doha.
  if (isCoordinate(lng, lat) && lng >= 50.9 && lng <= 51.9 && lat >= 24.9 && lat <= 25.9) return [lng, lat]
}

export function decodePolyline6(encoded: string): Coordinate[] {
  if (encoded.length > 350_000) throw new Error('Route geometry exceeds size limit')
  const coordinates: Coordinate[] = []
  let index = 0
  let latitude = 0
  let longitude = 0
  function delta() {
    let result = 0
    let shift = 0
    while (index < encoded.length && shift < 30) {
      const byte = encoded.charCodeAt(index++) - 63
      if (byte < 0 || byte > 63) break
      result += (byte & 31) * 2 ** shift
      if (byte < 32) return result % 2 ? -(result + 1) / 2 : result / 2
      shift += 5
    }
    throw new Error('Malformed Valhalla geometry')
  }
  while (index < encoded.length) {
    latitude += delta()
    longitude += delta()
    const lng = longitude / 1e6
    const lat = latitude / 1e6
    if (!isCoordinate(lng, lat)) throw new Error('Out-of-range route coordinate')
    coordinates.push([lng, lat])
  }
  if (coordinates.length < 2) throw new Error('Route geometry is incomplete')
  return coordinates
}

export function createWalkingProvider(rawUrl?: string, bearer?: string, request: typeof fetch = fetch) {
  const url = providerUrl(rawUrl)
  return async (from: Coordinate, to: Coordinate): Promise<WalkingRoute> => {
    if (!url) return { status: 'unavailable' }
    try {
      const response = await request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
        body: JSON.stringify({ locations: [from, to].map(([lon, lat]) => ({ lon, lat })), costing: 'pedestrian', units: 'kilometers' }),
        signal: AbortSignal.timeout(5000),
        redirect: 'error',
      })
      const data = JSON.parse(new TextDecoder().decode(await readBounded(response, 1_000_000))) as {
        trip?: { summary?: { length: number; time: number }; legs?: Array<{ shape: string }> }
      }
      const summary = data.trip?.summary
      const leg = data.trip?.legs?.[0]
      if (!summary || !leg || typeof leg.shape !== 'string' || !Number.isFinite(summary.length) ||
        !Number.isFinite(summary.time) || summary.length < 0 || summary.time < 0) return { status: 'unavailable' }
      return {
        status: 'available',
        distanceMeters: Math.round(summary.length * 1000),
        durationSeconds: Math.round(summary.time),
        geometry: { type: 'LineString', coordinates: decodePolyline6(leg.shape) },
      }
    } catch {
      return { status: 'unavailable' }
    }
  }
}
