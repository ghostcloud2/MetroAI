import { describe, expect, it } from 'vitest'
import { createHandoverUrl, readHandoverQuery } from './handover'

describe('journey handover', () => {
  const journey = {
    originId: 'msheireb',
    destinationId: 'hamad-international-airport-t1',
    preference: 'fewest-transfers' as const,
  }

  it('carries only the passenger-selected journey in the URL', () => {
    const link = createHandoverUrl(journey, 'https://kiosk.example/metro/?station=secret#kiosk')
    const url = new URL(link)
    expect(url.pathname).toBe('/metro/')
    expect(url.hash).toBe('')
    expect([...url.searchParams.keys()]).toEqual(['journey'])
    expect(readHandoverQuery(url.search)).toEqual(journey)
  })

  it('preserves an explicitly selected alternative', () => {
    const alternative = { ...journey, alternative: 1 }
    const link = new URL(createHandoverUrl(alternative, 'https://kiosk.example/'))
    expect(readHandoverQuery(link.search)).toEqual(alternative)
  })

  it.each([
    '',
    '?journey=msheireb,msheireb,fewest-stops',
    '?journey=msheireb,airport,fastest',
    '?journey=msheireb,../airport,fewest-stops',
    '?journey=msheireb,airport,fewest-stops,added',
    '?journey=%3Cscript%3E,airport,fewest-stops',
  ])('rejects malformed handovers (%s)', (search) => {
    expect(readHandoverQuery(search)).toBeNull()
  })
})
