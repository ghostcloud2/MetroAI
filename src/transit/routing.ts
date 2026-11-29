import { getStation, lines, type LineId } from './network'

export type RoutePreference = 'fewest-stops' | 'fewest-transfers' | 'accessible'

export interface JourneyOptions {
  preference?: RoutePreference
}

export interface RideLeg {
  type: 'ride'
  lineId: LineId
  patternId: string
  fromId: string
  toId: string
  directionId: string
  stationIds: string[]
}

export interface TransferLeg {
  type: 'transfer'
  fromId: string
  toId: string
  fromLineId: LineId
  toLineId: LineId
}

export type JourneyLeg = RideLeg | TransferLeg

export interface Journey {
  legs: JourneyLeg[]
  stops: number
  transfers: number
  stationIds: string[]
  accessibility: 'unknown' | 'verified'
}

interface ServiceStop {
  id: string
  stationId: string
  lineId: LineId
  patternId: string
  directionId: string
  edges: Edge[]
}

interface Edge {
  from: ServiceStop
  to: ServiceStop
  type: 'ride' | 'transfer'
}

interface Cost {
  stops: number
  transfers: number
  unverifiedTransfers: number
}

interface RoutePath {
  cost: Cost
  edges: Edge[]
}

const connectedStations = new Map([
  ['legtaifiya', 'legtaifiya-tram'],
  ['legtaifiya-tram', 'legtaifiya'],
])

const branchInterchanges = new Map<LineId, string>([
  ['red', 'oqba-ibn-nafie'],
  ['green', 'msheireb'],
])

function buildGraph(): ReadonlyMap<string, readonly ServiceStop[]> {
  const stopsByStation = new Map<string, ServiceStop[]>()

  for (const line of lines) {
    for (const pattern of line.patterns.filter(pattern => pattern.status === 'open')) {
      const stoppingAt = pattern.stationIds.filter(stationId => !pattern.nonStoppingStationIds?.includes(stationId))
      const directions = pattern.direction === 'one-way' ? [stoppingAt] : [stoppingAt, [...stoppingAt].reverse()]
      for (const [direction, stops] of directions.entries()) {
        const directionId = stops.at(-1)
        if (!directionId) continue

        let previousStop: ServiceStop | undefined
        for (const [index, stationId] of stops.entries()) {
          const stop: ServiceStop = {
            id: [pattern.id, direction, index].join(':'),
            stationId,
            lineId: line.id,
            patternId: pattern.id,
            directionId,
            edges: [],
          }
          const stationStops = stopsByStation.get(stationId) ?? []
          stationStops.push(stop)
          stopsByStation.set(stationId, stationStops)
          previousStop?.edges.push({ from: previousStop, to: stop, type: 'ride' })
          previousStop = stop
        }
      }
    }
  }

  for (const [stationId, stops] of stopsByStation) {
    const connectionId = connectedStations.get(stationId)
    const connectedStops = connectionId ? stopsByStation.get(connectionId) ?? [] : []

    for (const stop of stops) {
      for (const target of [...stops, ...connectedStops]) {
        if (stop.patternId === target.patternId) continue
        if (stop.lineId === target.lineId && branchInterchanges.get(stop.lineId) !== stationId) continue
        if (!target.edges.some(edge => edge.type === 'ride')) continue
        stop.edges.push({ from: stop, to: target, type: 'transfer' })
      }
    }
  }

  return stopsByStation
}

const graph = buildGraph()
const emptyCost: Cost = { stops: 0, transfers: 0, unverifiedTransfers: 0 }

function compareCost(left: Cost, right: Cost, preference: RoutePreference): number {
  const stops = left.stops - right.stops
  const transfers = left.transfers - right.transfers
  if (preference === 'accessible') {
    return left.unverifiedTransfers - right.unverifiedTransfers || transfers || stops
  }
  return preference === 'fewest-transfers' ? transfers || stops : stops || transfers
}

function search(originId: string, destinationId: string, preference: RoutePreference, exclude?: Edge): RoutePath | null {
  const startStops = graph.get(originId)
  if (!startStops || !graph.has(destinationId)) return null

  const queue = startStops.map(stop => ({ stop, cost: emptyCost }))
  const best = new Map(startStops.map(stop => [stop.id, emptyCost]))
  const previous = new Map<string, Edge>()

  while (queue.length) {
    queue.sort((left, right) => compareCost(right.cost, left.cost, preference))
    const entry = queue.pop()
    if (!entry || best.get(entry.stop.id) !== entry.cost) continue

    if (entry.stop.stationId === destinationId) {
      const edges: Edge[] = []
      let edge = previous.get(entry.stop.id)
      while (edge) {
        edges.push(edge)
        edge = previous.get(edge.from.id)
      }
      return { cost: entry.cost, edges: edges.reverse() }
    }

    for (const edge of entry.stop.edges) {
      if (edge === exclude) continue
      if (edge.type === 'transfer' && exclude?.type === 'transfer' &&
        edge.from.stationId === exclude.from.stationId && edge.to.stationId === exclude.to.stationId &&
        edge.from.lineId === exclude.from.lineId && edge.to.lineId === exclude.to.lineId) continue
      const cost = { ...entry.cost }
      if (edge.type === 'ride') {
        cost.stops += 1
      } else {
        cost.transfers += 1
        if (edge.from.stationId !== edge.to.stationId) cost.unverifiedTransfers += 1
      }

      const known = best.get(edge.to.id)
      if (known && compareCost(cost, known, preference) >= 0) continue
      best.set(edge.to.id, cost)
      previous.set(edge.to.id, edge)
      queue.push({ stop: edge.to, cost })
    }
  }

  return null
}

function toJourney(originId: string, path: RoutePath): Journey {
  const legs: JourneyLeg[] = []
  const stationIds = [originId]
  for (const { from, to, type } of path.edges) {
    const fromId = from.stationId
    const toId = to.stationId
    if (fromId !== toId) stationIds.push(toId)

    if (type === 'transfer') {
      legs.push({ type, fromId, toId, fromLineId: from.lineId, toLineId: to.lineId })
      continue
    }

    const last = legs.at(-1)
    if (last?.type === 'ride') {
      last.toId = toId
      last.stationIds.push(toId)
    } else {
      legs.push({
        type, fromId, toId, stationIds: [fromId, toId],
        lineId: from.lineId, patternId: from.patternId, directionId: from.directionId,
      })
    }
  }

  return {
    legs,
    stationIds,
    stops: path.cost.stops,
    transfers: path.cost.transfers,
    accessibility: path.cost.unverifiedTransfers ? 'unknown' : 'verified',
  }
}

export function planJourney(originId: string, destinationId: string, options: JourneyOptions = {}): Journey | null {
  const result = search(originId, destinationId, options.preference ?? 'fewest-stops')
  return result ? toJourney(originId, result) : null
}

export function planAlternatives(originId: string, destinationId: string, options: JourneyOptions = {}): Journey[] {
  const preference = options.preference ?? 'fewest-stops'
  const primary = search(originId, destinationId, preference)
  if (!primary) return []

  const candidates = new Map<string, RoutePath>()
  const primaryJourney = toJourney(originId, primary)
  for (const edge of primary.edges) {
    const result = search(originId, destinationId, preference, edge)
    if (!result || result.cost.stops > primary.cost.stops + 4 || result.cost.transfers > primary.cost.transfers + 1) {
      continue
    }

    const journey = toJourney(originId, result)
    if (journey.stationIds.join() === primaryJourney.stationIds.join() && journey.transfers > primaryJourney.transfers) {
      continue
    }

    candidates.set(JSON.stringify(journey.legs), result)
  }

  return [...candidates.values()]
    .sort((left, right) => compareCost(left.cost, right.cost, preference))
    .slice(0, 3)
    .map(path => toJourney(originId, path))
}

export function isRoutableStation(stationId: string): boolean {
  return getStation(stationId)?.status === 'open' && graph.has(stationId)
}
