export type AvatarState = 'idle' | 'welcoming' | 'listening' | 'thinking' | 'speaking' | 'pointing'

export interface AvatarMotionProps {
  state: AvatarState
  mouthLevel: number
  passengerX: number | null
  pointer: { current: { x: number; y: number } }
  reducedMotion: boolean
}

export function blinkAt(time: number) {
  const cycle = (time + 0.7) % 5.2
  return Math.max(0, 1 - Math.abs(cycle - 0.14) / 0.14)
}
