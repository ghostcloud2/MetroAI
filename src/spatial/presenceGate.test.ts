import { describe, expect, it } from 'vitest'
import { PresenceGate, type PersonBox } from './presenceGate'

const passenger: PersonBox = { x: 0.37, y: 0.20, width: 0.25, height: 0.68 }

describe('local presence dwell', () => {
  it('greets after stable dwell and reports one departure after successive misses', () => {
    const gate = new PresenceGate()
    for (let now = 0; now < 1750; now += 250) {
      expect(gate.sample([passenger], now).arrived).toBe(false)
    }
    expect(gate.sample([passenger], 1750)).toMatchObject({ arrived: true, present: true, personCount: 1 })
    expect(gate.sample([passenger], 2000).arrived).toBe(false)
    expect(gate.sample([], 3500).present).toBe(true)
    expect(gate.sample([], 6000)).toMatchObject({ departed: true, present: false })
    expect(gate.sample([], 6250).departed).toBe(false)
  })

  it('ignores people moving through the zone and people too far away', () => {
    const gate = new PresenceGate()
    for (let tick = 0; tick < 11; tick++) {
      const passer = { ...passenger, x: 0.02 + tick * 0.065 }
      expect(gate.sample([passer], tick * 250).present).toBe(false)
    }
    expect(gate.sample([{ ...passenger, height: 0.18 }], 2750).present).toBe(false)
  })

  it('counts visible people while avoiding a single gaze target during group use', () => {
    const gate = new PresenceGate()
    const group = [passenger, { ...passenger, x: 0.64 }]
    for (let now = 0; now < 1750; now += 250) gate.sample(group, now)
    expect(gate.sample(group, 1750)).toMatchObject({ present: true, personCount: 2, passengerX: null })
    expect(gate.sample([passenger], 2000).passengerX).not.toBeNull()
  })

  it('requires fresh dwell after the camera stops yielding samples', () => {
    const gate = new PresenceGate()
    gate.sample([passenger], 0)
    expect(gate.sample([passenger], 3000).arrived).toBe(false)
  })
})
