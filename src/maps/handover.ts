export const routingPreferences = ['fewest-stops', 'fewest-transfers', 'accessible'] as const
export type RoutingPreference = (typeof routingPreferences)[number]

export interface HandoverJourney {
  originId: string
  destinationId: string
  preference: RoutingPreference
  alternative?: number
}

const stationId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function readHandoverQuery(search = window.location.search): HandoverJourney | null {
  const value = new URLSearchParams(search).get('journey')
  if (!value || value.length > 160) return null

  const [originId, destinationId, preference, alternative, ...extra] = value.split(',')
  if (
    extra.length ||
    (alternative !== undefined && !/^[0-2]$/.test(alternative)) ||
    !originId ||
    !destinationId ||
    originId === destinationId ||
    !stationId.test(originId) ||
    !stationId.test(destinationId) ||
    !routingPreferences.some((option) => option === preference)
  ) {
    return null
  }
  return {
    originId,
    destinationId,
    preference: preference as RoutingPreference,
    ...(alternative !== undefined ? { alternative: Number(alternative) } : {}),
  }
}

export function createHandoverUrl(journey: HandoverJourney, site = window.location.href): string {
  const url = new URL(site)
  url.search = ''
  url.hash = ''
  const values = [journey.originId, journey.destinationId, journey.preference]
  if (journey.alternative !== undefined) values.push(String(journey.alternative))
  url.searchParams.set('journey', values.join(','))
  return url.toString()
}

export function handoverSite(current = window.location.href): string {
  const configured = import.meta.env.VITE_PUBLIC_APP_ORIGIN?.trim()
  if (!configured) return current

  try {
    const url = new URL(configured)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return current
    return new URL(new URL(current).pathname, url.origin).toString()
  } catch {
    return current
  }
}
