import { getLine, getStation, railStationConnections } from '../transit'
import type { Station, TransitLine } from '../transit'
import { getBusServicesForHub, getBusServicesForStation } from './services'
import type { BusService } from './services'
import { busHubs } from './hubs'
import type { BusHub } from './hubs'
import data from './osmBusStops.json'

export { busHubs, busHubSource } from './hubs'

export interface BusStopSource {
  url: string
  retrievedOn: string
  license: string
  maxDistanceMeters: number
}

export interface MappedBusStop {
  id: string
  name: string | null
  nameAr: string | null
  aliases: readonly string[]
  coordinates: [longitude: number, latitude: number]
  kind: 'stop' | 'platform' | 'station'
  sourceIds: readonly string[]
}

export interface NearbyBusStop {
  stop: MappedBusStop
  distanceMeters: number
}

type BusStopDataset = {
  source: BusStopSource
  stops: MappedBusStop[]
  nearby: Record<string, Array<{ stopId: string; distanceMeters: number }>>
}

export interface BusTerminalConnection extends BusHub {
  routes: readonly BusService[]
}

export interface BusConnections {
  station: Station
  railLines: readonly TransitLine[]
  interchanges: readonly Station[]
  verifiedRoutes: readonly BusService[]
  terminals: readonly BusTerminalConnection[]
  nearbyStops: readonly NearbyBusStop[]
  mapping: BusStopSource
  departuresStatus: 'unavailable'
}

const snapshot = data as unknown as BusStopDataset
const stopById = new Map(snapshot.stops.map(stop => [stop.id, stop]))
const nearbyByStation = new Map(Object.entries(snapshot.nearby).map(([stationId, matches]) => [
  stationId,
  matches.flatMap(({ stopId, distanceMeters }) => {
    const stop = stopById.get(stopId)
    return stop ? [{ stop, distanceMeters }] : []
  }),
]))

export const busStopSource = snapshot.source

export const busOperatorLinks = {
  metrolink: { name: 'Qatar Rail Metrolink', url: 'https://metrotram.qa/' },
  karwa: { name: 'Mowasalat Karwa bus network', url: 'https://www.mowasalat.com/mowasalat/public-transportation/' },
} as const

export function getMappedBusStop(id: string): MappedBusStop | undefined {
  return stopById.get(id)
}

export function getNearbyBusStops(stationId: string): readonly NearbyBusStop[] {
  return nearbyByStation.get(stationId) ?? []
}

export function getBusConnections(stationId: string): BusConnections | undefined {
  const station = getStation(stationId)
  if (!station) return
  const connectedId = railStationConnections.get(stationId)
  const interchange = connectedId ? getStation(connectedId) : undefined
  return {
    station,
    railLines: station.lines.flatMap(id => {
      const line = getLine(id)
      return line ? [line] : []
    }),
    interchanges: interchange ? [interchange] : [],
    verifiedRoutes: getBusServicesForStation(stationId),
    terminals: busHubs.filter(hub => hub.railStationIds.includes(stationId))
      .map(hub => ({ ...hub, routes: getBusServicesForHub(hub.id) })),
    nearbyStops: getNearbyBusStops(stationId),
    mapping: busStopSource,
    departuresStatus: 'unavailable',
  }
}
