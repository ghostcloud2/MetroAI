import { describe, expect, it, vi } from 'vitest'
import { createWalkingProvider, decodePolyline6, parseCoordinate } from './walking.ts'

describe('pedestrian routing boundary', () => {
  it('accepts bounded numeric Doha coordinates and rejects arbitrary origins', () => {
    expect(parseCoordinate([51.505, 25.282])).toEqual([51.505, 25.282])
    for (const value of [[0, 0], [NaN, 25.282], [51.505, 25.282, 2], 'https://example.com', [51.505, '25.282x']]) {
      expect(parseCoordinate(value)).toBeUndefined()
    }
  })

  it('does not invent walking geometry when no provider is available', async () => {
    expect(await createWalkingProvider()([51.5, 25.2], [51.6, 25.3])).toEqual({ status: 'unavailable' })
    const request = vi.fn<typeof fetch>(async () => new Response('missing', { status: 404 }))
    expect(await createWalkingProvider('https://valhalla.example/route', undefined, request)([51.5, 25.2], [51.6, 25.3]))
      .toEqual({ status: 'unavailable' })
    expect(request).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ method: 'POST', redirect: 'error' }))
  })

  it('decodes longitude and latitude and rejects malformed shapes', () => {
    expect(decodePolyline6('??AC')).toEqual([[0, 0], [0.000002, 0.000001]])
    expect(() => decodePolyline6('~')).toThrow('Malformed Valhalla geometry')
  })
})
