import { describe, expect, it } from 'vitest'
import { portraitBlink, portraitFraming, portraitHeight, portraitWidth } from './portraitMotion'

describe('portrait framing', () => {
  it.each([[390, 440], [640, 780], [1000, 700], [1400, 650]])(
    'covers the viewport at %i × %i',
    (width, height) => {
      const { scale, x, y } = portraitFraming(width, height)
      expect(x).toBeLessThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(0)
      expect(x + portraitWidth * scale).toBeGreaterThanOrEqual(width)
      expect(y + portraitHeight * scale).toBeGreaterThanOrEqual(height)
    },
  )

  it('positions the face opposite the wide-layout copy in both reading directions', () => {
    const width = 1000
    const ltr = portraitFraming(width, 700)
    const rtl = portraitFraming(width, 700, true)
    expect((ltr.x + 775 * ltr.scale) / width).toBeCloseTo(0.61, 2)
    expect((rtl.x + 775 * rtl.scale) / width).toBeCloseTo(0.39, 2)
  })

  it('holds open eyes between brief blink windows', () => {
    expect(portraitBlink(0)).toBe(0)
    expect(portraitBlink(3.45)).toBe(1)
    expect(portraitBlink(4)).toBe(0)
    expect(portraitBlink(8.75)).toBe(1)
  })
})
