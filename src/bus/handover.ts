import { getStation } from '../transit'
import { getNearbyBusStops } from './index'

export interface BusHandover {
  stationId: string
  stopId: string
}

const maxSelectionLength = 160

function validBusSelection(selection: BusHandover) {
  const { stationId, stopId } = selection
  if (!stationId || !stopId || stationId.includes(',') || stopId.includes(',') ||
    stationId.length + stopId.length + 1 > maxSelectionLength) return false
  return Boolean(getStation(stationId)) && getNearbyBusStops(stationId).some(({ stop }) => stop.id === stopId)
}

export function readBusHandoverQuery(search = window.location.search): BusHandover | null {
  const query = new URLSearchParams(search)
  const values = query.getAll('bus')
  if (query.has('journey') || values.length !== 1 || values[0].length > maxSelectionLength) return null

  const [stationId, stopId, ...extra] = values[0].split(',')
  if (extra.length) return null
  const selection = { stationId, stopId }
  return validBusSelection(selection) ? selection : null
}

export function createBusHandoverUrl(selection: BusHandover, site = window.location.href): string | null {
  if (!validBusSelection(selection)) return null

  let url: URL
  try {
    url = new URL(site)
  } catch {
    return null
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) return null

  url.search = ''
  url.hash = ''
  url.searchParams.set('bus', `${selection.stationId},${selection.stopId}`)
  return url.toString()
}
