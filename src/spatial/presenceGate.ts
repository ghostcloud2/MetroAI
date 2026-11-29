export interface PersonBox {
  x: number
  y: number
  width: number
  height: number
}

interface Candidate {
  x: number
  y: number
  height: number
  observedX: number
  since: number
  lastSeen: number
}

const arrivalDwellMs = 1_750
const departureDwellMs = 4_000
const sampleGapMs = 950

export class PresenceGate {
  present = false
  private candidates: Candidate[] = []
  private lastOccupied = 0

  sample(people: PersonBox[], now: number) {
    const occupied = people.filter((box) => {
      const center = box.x + box.width / 2
      return center >= 0.18 && center <= 0.82 && box.height >= 0.29
    })

    // Compare positions with fixed dwell anchors. Moving slowly across the
    // frame cannot extend a candidate indefinitely as a rolling mean would.
    const unmatched = this.candidates.filter((candidate) => now - candidate.lastSeen <= sampleGapMs)
    this.candidates = occupied.map((box) => {
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      const match = unmatched.findIndex((candidate) =>
        Math.abs(x - candidate.x) <= 0.095 &&
        Math.abs(y - candidate.y) <= 0.12 &&
        Math.abs(box.height - candidate.height) <= 0.16,
      )
      if (match < 0) return { x, y, height: box.height, observedX: x, since: now, lastSeen: now }
      const [candidate] = unmatched.splice(match, 1)
      return { ...candidate, observedX: x, lastSeen: now }
    })
    // Preserve brief detector misses without treating a missed sample as evidence.
    const stable = this.candidates.filter((candidate) => now - candidate.since >= arrivalDwellMs)
    this.candidates.push(...unmatched.slice(0, Math.max(0, 6 - this.candidates.length)))
    if (stable.length > 0) this.lastOccupied = now

    const arrived = !this.present && stable.length > 0
    const departed = this.present && now - this.lastOccupied >= departureDwellMs
    this.present = (this.present || arrived) && !departed

    // Camera images are unmirrored. Invert x to get the display-facing gaze.
    const passengerX = this.present && people.length === 1 && stable.length === 1
      ? 1 - 2 * stable[0].observedX
      : null
    return { arrived, departed, present: this.present, personCount: people.length, passengerX }
  }
}
