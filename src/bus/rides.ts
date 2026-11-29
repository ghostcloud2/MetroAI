import { getStation } from '../transit'
import { getBusServicesForStation } from './services'
import type { BusBoarding, BusService } from './services'

export interface BusRide {
  route: BusService
  boarding: BusBoarding
  alighting: BusBoarding
  stops: number
}

function shortestRideOnRoute(route: BusService, originId: string, destinationId: string): BusRide | undefined {
  const origins = route.boarding.filter(stop => stop.railStationId === originId)
  const destinations = route.boarding.filter(stop => stop.railStationId === destinationId)
  let shortest: BusRide | undefined

  for (const boarding of origins) {
    for (const alighting of destinations) {
      if (boarding.stopOrder === undefined || alighting.stopOrder === undefined ||
        boarding.stopId === alighting.stopId) continue
      const stops = alighting.stopOrder - boarding.stopOrder
      if (stops > 0 && (!shortest || stops < shortest.stops)) {
        shortest = { route, boarding, alighting, stops }
      }
    }
  }
  return shortest
}

export function findDirectBusRides(originId: string, destinationId: string): BusRide[] {
  if (originId === destinationId || !getStation(originId) || !getStation(destinationId)) return []

  return getBusServicesForStation(originId).flatMap(route => {
    const ride = shortestRideOnRoute(route, originId, destinationId)
    return ride ? [ride] : []
  }).sort((left, right) => left.stops - right.stops || left.route.id.localeCompare(right.route.id, 'en', { numeric: true }))
}
