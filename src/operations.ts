export type DataStatus = 'live' | 'scheduled' | 'estimated' | 'unavailable'

export interface Departure {
  id: string
  destination: string
  departureTime: string
  platform?: string
  status: Exclude<DataStatus, 'unavailable'>
}

export interface ServiceAlert {
  id: string
  title: string
  description?: string
}

export interface DepartureBoard {
  stationId: string
  status: DataStatus
  items: Departure[]
  alerts?: ServiceAlert[]
  source?: string
  updatedAt?: string
}

export const unavailableBoard = (stationId: string): DepartureBoard => ({
  stationId,
  status: 'unavailable',
  items: [],
})

export async function getDepartures(stationId: string, signal?: AbortSignal): Promise<DepartureBoard> {
  try {
    const response = await fetch(`/api/departures?${new URLSearchParams({ stationId })}`, { signal })
    if (!response.ok) return unavailableBoard(stationId)
    const board = await response.json() as DepartureBoard
    if (board.stationId !== stationId || !Array.isArray(board.items)) return unavailableBoard(stationId)
    return board
  } catch {
    return unavailableBoard(stationId)
  }
}
