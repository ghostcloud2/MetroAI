import type { LineString } from 'geojson'
import type { Coordinates } from './stationLocations'

export interface WalkingRoute {
  geometry: LineString
  distanceMeters: number
  durationSeconds: number
}

type WalkingResult =
  | { status: 'available'; route: WalkingRoute }
  | { status: 'unavailable'; message: string }

export function requestPassengerLocation(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location is unavailable on this device.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve([coords.longitude, coords.latitude]),
      () => reject(new Error('Location permission was denied or a position could not be obtained.')),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 },
    )
  })
}

export async function fetchWalkingRoute(from: Coordinates, to: Coordinates, signal: AbortSignal): Promise<WalkingResult> {
  const response = await fetch('/api/walking', {
    method: 'POST',
    body: JSON.stringify({ from, to }),
    headers: { 'Content-Type': 'application/json' },
    signal,
    cache: 'no-store',
  })
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    return { status: 'unavailable', message: 'Walking directions are unavailable.' }
  }

  const data = await response.json()
  if (data.status !== 'available') return { status: 'unavailable', message: 'Walking directions are unavailable.' }
  return {
    status: 'available',
    route: { geometry: data.geometry, distanceMeters: data.distanceMeters, durationSeconds: data.durationSeconds },
  }
}
