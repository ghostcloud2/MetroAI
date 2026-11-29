import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import type { AvatarMotionProps } from './avatarMotion'
import { createFaceRenderer, portraitBlink, portraitFraming, portraitHeight, portraitWidth } from './portraitMotion'

interface PortraitProps extends AvatarMotionProps {
  host: RefObject<HTMLDivElement | null>
  onUnavailable: () => void
}

const frameInterval = 1_000 / 30

export function PortraitScene({ host, onUnavailable, ...pose }: PortraitProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const props = useRef(pose)
  const requestPaint = useRef<() => void>(() => {})

  useEffect(() => {
    props.current = pose
    requestPaint.current()
  }, [pose])

  useEffect(() => {
    const surface = canvas.current
    const target = surface?.getContext('2d', { alpha: false })
    if (!surface || !target) {
      onUnavailable()
      return
    }

    const image = new Image()
    let drawFace: ReturnType<typeof createFaceRenderer> = null
    let frame = 0
    let lastFrame = 0
    let time = 0
    let lastState: AvatarMotionProps['state'] = 'idle'
    let stateAge = 0
    let turn = 0
    let pitch = 0
    let mouth = 0
    let initialized = false

    const schedule = () => {
      if (!frame && drawFace && !document.hidden) frame = window.requestAnimationFrame(paint)
    }

    function paint(now: number) {
      frame = 0
      if (!surface || !target || !drawFace) return
      const { state, mouthLevel, passengerX, pointer, reducedMotion } = props.current
      if (!reducedMotion && initialized && now - lastFrame < frameInterval - 2) {
        schedule()
        return
      }
      const dt = Math.min(0.09, Math.max(0, (now - lastFrame) / 1000))
      lastFrame = now
      time += dt
      stateAge = state !== lastState ? 0 : stateAge + dt
      lastState = state
      const bounds = frameSize
      if (!bounds.width || !bounds.height) return

      const turnTarget = reducedMotion ? 0 : (passengerX ?? pointer.current.x * 0.36)
        + (state === 'pointing' ? -0.55 : 0) + Math.sin(time * 0.61) * 0.1
      const breath = reducedMotion ? 0 : Math.sin(time * 1.34)
      const welcome = state === 'welcoming' && stateAge < 1.4 ? Math.sin(stateAge / 1.4 * Math.PI) : 0
      const pitchTarget = reducedMotion ? 0 : pointer.current.y * 0.25 + welcome * 0.85
        + (state === 'listening' ? 0.22 : state === 'thinking' ? -0.34 : 0)
      const mouthTarget = state === 'speaking' && Number.isFinite(mouthLevel) ? Math.min(1, Math.max(0, mouthLevel)) : 0
      const ease = (current: number, next: number, speed: number) =>
        reducedMotion ? next : current + (next - current) * (1 - Math.exp(-dt * speed))
      turn = ease(turn, turnTarget, 4.5)
      pitch = ease(pitch, pitchTarget, 6)
      mouth = ease(mouth, mouthTarget, mouthTarget > mouth ? 16 : 11)

      const { scale, x, y } = portraitFraming(bounds.width, bounds.height, document.documentElement.dir === 'rtl')
      target.setTransform(bounds.dpr * scale, 0, 0, bounds.dpr * scale, x * bounds.dpr, y * bounds.dpr)
      target.drawImage(image, 0, 0, portraitWidth, portraitHeight)
      const blink = reducedMotion ? 0 : portraitBlink(time)
      if (Math.abs(turn) > 0.014 || Math.abs(pitch) > 0.014 || Math.abs(breath) > 0.014 || blink > 0 || mouth > 0.018) {
        drawFace(target, { blink, mouth, turn, pitch, breath })
      }
      if (!initialized) {
        initialized = true
        host.current?.setAttribute('data-scene-ready', 'true')
      }
      if (!reducedMotion) schedule()
    }

    let frameSize = { width: 0, height: 0, dpr: 1 }
    const resize = (width: number, height: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      surface.width = Math.max(1, Math.ceil(width * dpr))
      surface.height = Math.max(1, Math.ceil(height * dpr))
      frameSize = { width, height, dpr }
      schedule()
    }
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width, entry.contentRect.height))
    observer.observe(surface)
    const visibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(frame)
        frame = 0
      } else schedule()
    }
    document.addEventListener('visibilitychange', visibility)
    requestPaint.current = schedule
    image.decoding = 'async'
    image.onload = () => {
      if (image.naturalWidth !== portraitWidth || image.naturalHeight !== portraitHeight) {
        onUnavailable()
        return
      }
      drawFace = createFaceRenderer(image)
      if (!drawFace) {
        onUnavailable()
        return
      }
      const bounds = surface.getBoundingClientRect()
      resize(bounds.width, bounds.height)
    }
    image.onerror = onUnavailable
    image.src = `${import.meta.env.BASE_URL}models/metroai-guide.webp`

    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      image.onload = null
      image.onerror = null
      requestPaint.current = () => {}
    }
  }, [host, onUnavailable])

  return <canvas className="portrait-canvas" data-portrait-renderer="canvas2d" ref={canvas} />
}
