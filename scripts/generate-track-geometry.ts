import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { lines } from '../src/transit/network'
import { stationLocations, type Coordinates } from '../src/maps/stationLocations'

type OsmMember = { type: 'node' | 'way' | 'relation'; ref: number; role: string }
type OsmNode = { type: 'node'; id: number; lon: number; lat: number }
type OsmWay = { type: 'way'; id: number; nodes: number[]; tags: Record<string, string> }
type OsmRelation = { type: 'relation'; id: number; members: OsmMember[]; timestamp: string; tags: Record<string, string> }
type OsmElement = OsmNode | OsmWay | OsmRelation

interface TrackEdge {
  node: number
  way: number
  meters: number
}

interface TrackRelation {
  id: number
  coordinates: Map<number, Coordinates>
  stops: CoordinatesByNode[]
  graph: Map<number, TrackEdge[]>
}

interface CoordinatesByNode {
  id: number
  coordinates: Coordinates
}

type RailPath = {
  nodes: number[]
  ways: number[]
  meters: number
}

type StoredSegment = {
  relation?: number
  corridor?: 'purple-planned'
  osmStops: [number, number]
  osmWays: number[]
  coordinates: Coordinates[]
}

const archiveDirectory = process.argv[2]
const corridorFile = process.argv[3]
if (!archiveDirectory) {
  throw new Error('Provide a directory containing downloaded OpenStreetMap relation /full.json files.')
}
const snapshotDates: Record<number, string> = {
  9573801: '2026-11-28',
  10402958: '2026-11-28',
  10403416: '2026-11-28',
  10322045: '2026-11-28',
  10563807: '2026-11-28',
  10563808: '2026-11-28',
  10563806: '2026-11-29',
}
const relationByPattern: Record<string, number | undefined> = {
  'red-al-wakra': 9573801,
  'red-airport': 10402958,
  'green-al-riffa': 10403416,
  'green-al-mansoura': 10403416,
  gold: 10322045,
  'orange-underground': 10563807,
  'orange-surface': 10563807,
  pink: 10563808,
  turquoise: 10563806,
}

function metersBetween([aX, aY]: Coordinates, [bX, bY]: Coordinates) {
  // Equirectangular local distances keep route ordering stable at Doha scale.
  return 111_195 * Math.hypot((bX - aX) * Math.cos((aY + bY) * Math.PI / 360), bY - aY)
}

async function loadRelation(id: number) {
  const data = JSON.parse(await readFile(resolve(archiveDirectory, `${id}.json`), 'utf8')) as { elements: OsmElement[] }
  const relation = data.elements.find((element): element is OsmRelation => element.type === 'relation' && element.id === id)
  if (!relation || !['subway', 'light_rail'].includes(relation.tags.route)) {
    throw new Error(`OSM relation ${id} has no supported railway route.`)
  }
  const nodeCoordinates = new Map(
    data.elements.filter((element): element is OsmNode => element.type === 'node')
      .map<readonly [number, Coordinates]>((node) => [node.id, [node.lon, node.lat]]),
  )
  const ways = new Map(data.elements.filter((element): element is OsmWay => element.type === 'way')
    .map((way) => [way.id, way]))
  const graph = new Map<number, TrackEdge[]>()
  function addEdge(from: number, edge: TrackEdge) {
    const edges = graph.get(from)
    if (edges) edges.push(edge)
    else graph.set(from, [edge])
  }

  for (const member of relation.members) {
    if (member.type !== 'way' || (member.role && !['forward', 'backward'].includes(member.role))) continue
    const way = ways.get(member.ref)
    if (!way || way.tags.railway !== relation.tags.route) {
      throw new Error(`OSM relation ${id} has a non-track way ${member.ref}.`)
    }
    for (let index = 1; index < way.nodes.length; index++) {
      const previous = way.nodes[index - 1]
      const next = way.nodes[index]
      const previousPosition = nodeCoordinates.get(previous)
      const nextPosition = nodeCoordinates.get(next)
      if (!previousPosition || !nextPosition) throw new Error(`OSM way ${way.id} is incomplete.`)
      const meters = metersBetween(previousPosition, nextPosition)
      addEdge(previous, { node: next, way: way.id, meters })
      addEdge(next, { node: previous, way: way.id, meters })
    }
  }
  const stopIds = new Set(relation.members.filter((item) => item.type === 'node' && item.role.startsWith('stop'))
    .map((item) => item.ref))
  const stops = [...stopIds].flatMap((stopId) => {
    const coordinates = nodeCoordinates.get(stopId)
    return graph.has(stopId) && coordinates ? [{ id: stopId, coordinates }] : []
  })
  return {
    relation: { id, coordinates: nodeCoordinates, graph, stops } satisfies TrackRelation,
    versionedOn: relation.timestamp.slice(0, 10),
  }
}

function matchStops(id: string, track: TrackRelation) {
  const station = stationLocations[id]
  if (!station) return []
  return track.stops
    .map((stop) => ({ id: stop.id, meters: metersBetween(station.coordinates, stop.coordinates) }))
    .filter((stop) => stop.meters <= 75)
    .sort((left, right) => left.meters - right.meters || left.id - right.id)
}

function shortestTrack(graph: TrackRelation['graph'], from: number, to: number): RailPath | null {
  if (from === to) return null
  const pending = new Set([from])
  const settled = new Set<number>()
  const distances = new Map([[from, 0]])
  const predecessors = new Map<number, { node: number; way: number }>()
  while (pending.size > 0) {
    let current = from
    let best = Infinity
    for (const node of pending) {
      const distance = distances.get(node)!
      if (distance < best) {
        current = node
        best = distance
      }
    }
    if (current === to) {
      const nodes = [to]
      const ways: number[] = []
      while (nodes[0] !== from) {
        const predecessor = predecessors.get(nodes[0])!
        nodes.unshift(predecessor.node)
        ways.unshift(predecessor.way)
      }
      return { nodes, ways: [...new Set(ways)], meters: best }
    }
    pending.delete(current)
    settled.add(current)
    for (const edge of graph.get(current) ?? []) {
      const nextDistance = best + edge.meters
      if (!settled.has(edge.node) && nextDistance < (distances.get(edge.node) ?? Infinity)) {
        distances.set(edge.node, nextDistance)
        predecessors.set(edge.node, { node: current, way: edge.way })
        pending.add(edge.node)
      }
    }
  }
  return null
}

function trackBetween(track: TrackRelation, from: string, to: string) {
  const fromStops = matchStops(from, track)
  const toStops = matchStops(to, track)
  let best: RailPath | null = null
  let bestRank = Infinity
  for (const start of fromStops) {
    for (const end of toStops) {
      const path = shortestTrack(track.graph, start.id, end.id)
      if (!path) continue
      const rank = path.meters + 2 * (start.meters + end.meters)
      if (rank < bestRank) {
        bestRank = rank
        best = path
      }
    }
  }
  return best
}

const purpleWays = [683971970, 683971973, 683971974, 1349545826, 762120793, 1100949603]
const purpleStops: [stationId: string, osmNode: number, coordinates: Coordinates][] = [
  ['lusail-qnb-tram', 6407206832, [51.4877881, 25.4139433]],
  ['grand-masjed', 6407206839, [51.4914831, 25.4146501]],
  ['lusail-boulevard', 7045269032, [51.4971243, 25.4155191]],
  // OSM names the eastbound construction platform Crescent Junction, alongside the existing Downtown Lusail stop.
  ['downtown-lusail', 7045269026, [51.5004038, 25.4161382]],
  ['al-saad-plaza', 7124389147, [51.505941, 25.4174686]],
]
const samePosition = (a: Coordinates, b: Coordinates) => a[0] === b[0] && a[1] === b[1]

async function loadPurpleCorridor(file: string) {
  const data = JSON.parse(await readFile(file, 'utf8')) as {
    features: { properties: { osm_id: string; railway: string }; geometry: { type: string; coordinates: Coordinates[] } }[]
  }
  const ways = new Map(data.features.filter((feature) => feature.properties.railway === 'light_rail' &&
    feature.geometry.type === 'LineString').map((feature) => [Number(feature.properties.osm_id), feature.geometry.coordinates]))
  const coordinates: Coordinates[] = []
  const edgeWays: number[] = []
  for (const wayId of purpleWays) {
    const way = ways.get(wayId)
    if (!way || way.length < 2) throw new Error(`Planned Purple corridor OSM way ${wayId} is missing.`)
    const previous = coordinates.at(-1)
    if (!previous) {
      const start = purpleStops[0][2]
      coordinates.push(...(samePosition(way[0], start) ? way : [...way].reverse()))
    } else {
      const ordered = samePosition(previous, way[0]) ? way : [...way].reverse()
      if (!samePosition(previous, ordered[0])) throw new Error(`Planned Purple corridor breaks at OSM way ${wayId}.`)
      coordinates.push(...ordered.slice(1))
    }
    edgeWays.push(...Array<number>(way.length - 1).fill(wayId))
  }

  const segments = new Map<string, StoredSegment>()
  let startIndex = coordinates.findIndex((point) => samePosition(point, purpleStops[0][2]))
  for (let index = 1; index < purpleStops.length; index++) {
    const [from, fromNode] = purpleStops[index - 1]
    const [to, toNode, toPosition] = purpleStops[index]
    const endIndex = coordinates.findIndex((point) => samePosition(point, toPosition))
    if (startIndex < 0 || endIndex <= startIndex) {
      throw new Error(`Planned Purple corridor stops are missing or out of order at ${from} → ${to}.`)
    }
    segments.set(`purple-planned:${from}:${to}`, {
      corridor: 'purple-planned',
      osmStops: [fromNode, toNode],
      osmWays: [...new Set(edgeWays.slice(startIndex, endIndex))],
      coordinates: coordinates.slice(startIndex, endIndex + 1),
    })
    startIndex = endIndex
  }
  return segments
}

const archive = new Map(await Promise.all(Object.keys(snapshotDates).map(async (key) => {
  const id = Number(key)
  return [id, await loadRelation(id)] as const
})))
const sourceRelations = Object.fromEntries([...archive].map(([id, entry]) => [id, {
  url: `https://www.openstreetmap.org/relation/${id}`,
  retrievedOn: snapshotDates[id],
  versionedOn: entry.versionedOn,
}]))
const segments: Record<string, StoredSegment> = {}
const purple = corridorFile ? await loadPurpleCorridor(corridorFile) : new Map<string, StoredSegment>()
const missing: string[] = []

for (const line of lines) {
  for (const pattern of line.patterns) {
    const relationId = relationByPattern[pattern.id]
    const track = relationId ? archive.get(relationId)?.relation : undefined
    for (let index = 1; index < pattern.stationIds.length; index++) {
      const from = pattern.stationIds[index - 1]
      const to = pattern.stationIds[index]
      const key = `${pattern.id}:${from}:${to}`
      const corridor = purple.get(key)
      if (corridor) {
        segments[key] = corridor
        continue
      }
      const path = track && trackBetween(track, from, to)
      if (!track || !path) {
        missing.push(key)
        continue
      }
      segments[key] = {
        relation: track.id,
        osmStops: [path.nodes[0], path.nodes.at(-1)!],
        osmWays: path.ways,
        coordinates: path.nodes.map((node) => track.coordinates.get(node)!),
      }
    }
  }
}

await writeFile('src/maps/trackGeometry.json', `{${[
  '"license":"ODbL-1.0"',
  `"sourceRelations":${JSON.stringify(sourceRelations)}`,
  `"sourceCorridors":${JSON.stringify(purple.size ? {
    'purple-planned': {
      topology: 'https://mot.gov.qa/sites/default/files/news/en/lusail%20tram%20lines.pdf',
      extract: 'https://download.openstreetmap.fr/extracts/asia/qatar-latest.osm.pbf',
      retrievedOn: '2026-11-29',
    },
  } : {})}`,
  `"segments":{\n${Object.entries(segments).map(([id, segment]) =>
    `  ${JSON.stringify(id)}:${JSON.stringify(segment)}`).join(',\n')}\n}`,
].join(',\n')}\n}\n`)
console.log(`${Object.keys(segments).length} segments matched to OSM railway ways.`)
if (missing.length) console.info(`No continuous relation match for ${missing.join(', ')}.`)
