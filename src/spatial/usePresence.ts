import { useCallback, useEffect, useRef, useState } from 'react'
import type { ObjectDetector } from '@mediapipe/tasks-vision'
import { PresenceGate } from './presenceGate'

type Status = 'off' | 'loading' | 'watching' | 'present' | 'error'

interface PresenceView {
  status: Status
  personCount: number
  passengerX: number | null
  error: string | null
}

interface PresenceCallbacks {
  onArrival?: () => void
  onDeparture?: () => void
}

interface DetectionSession {
  gate: PresenceGate
  timer?: number
  stream?: MediaStream
  video?: HTMLVideoElement
  detector?: ObjectDetector
}

const initialView: PresenceView = { status: 'off', personCount: 0, passengerX: null, error: null }

function release(session: DetectionSession) {
  window.clearTimeout(session.timer)
  session.stream?.getTracks().forEach((track) => {
    track.onended = null
    track.stop()
  })
  if (session.video) {
    session.video.pause()
    session.video.srcObject = null
  }
  session.detector?.close()
}

export function usePresence(options: PresenceCallbacks = {}) {
  const callbacks = useRef(options)
  const active = useRef<DetectionSession | null>(null)
  const [view, setView] = useState(initialView)

  useEffect(() => { callbacks.current = options }, [options])

  const disable = useCallback(() => {
    const session = active.current
    active.current = null
    if (session) {
      release(session)
      if (session.gate.present) callbacks.current.onDeparture?.()
    }
    setView(initialView)
  }, [])

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) disable() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', disable)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', disable)
      const session = active.current
      active.current = null
      if (session) release(session)
    }
  }, [disable])

  const enable = useCallback(async () => {
    if (active.current) return
    if (!navigator.mediaDevices?.getUserMedia) {
      setView({ ...initialView, status: 'error', error: 'Camera access requires a secure browser context.' })
      return
    }

    const session: DetectionSession = { gate: new PresenceGate() }
    active.current = session
    setView({ ...initialView, status: 'loading' })
    const fail = (message: string) => {
      if (active.current !== session) return
      active.current = null
      release(session)
      setView({ ...initialView, status: 'error', error: message })
      if (session.gate.present) callbacks.current.onDeparture?.()
    }

    try {
      const { FilesetResolver, ObjectDetector } = await import('@mediapipe/tasks-vision')
      if (active.current !== session) return
      const assets = new URL(`${import.meta.env.BASE_URL}presence/`, window.location.origin)
      const fileset = await FilesetResolver.forVisionTasks(new URL('wasm', assets).href)
      if (active.current !== session) return
      const detector = await ObjectDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: new URL('person-detector.tflite', assets).href, delegate: 'CPU' },
        runningMode: 'VIDEO',
        categoryAllowlist: ['person'],
        scoreThreshold: 0.55,
        maxResults: 6,
      })
      if (active.current !== session) {
        detector.close()
        return
      }
      session.detector = detector

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 24 } },
      })
      if (active.current !== session) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      session.stream = stream
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => fail('The camera was disconnected. You can continue using touch.')
      })
      const video = document.createElement('video')
      session.video = video
      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      await video.play()
      if (active.current !== session) return

      let lastFrame = -1
      let lastFrameAt = performance.now()
      setView({ ...initialView, status: 'watching' })
      const detect = () => {
        if (active.current !== session) return
        const now = performance.now()
        try {
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.currentTime !== lastFrame) {
            lastFrame = video.currentTime
            lastFrameAt = now
            const { detections } = detector.detectForVideo(video, now)
            const people = detections.flatMap(({ boundingBox }) => boundingBox
              ? [{
                  x: boundingBox.originX / video.videoWidth,
                  y: boundingBox.originY / video.videoHeight,
                  width: boundingBox.width / video.videoWidth,
                  height: boundingBox.height / video.videoHeight,
                }]
              : [])
            const next = session.gate.sample(people, now)
            setView({
              status: next.present ? 'present' : 'watching',
              passengerX: next.passengerX,
              personCount: next.personCount,
              error: null,
            })
            if (next.arrived) callbacks.current.onArrival?.()
            if (next.departed) callbacks.current.onDeparture?.()
          } else if (now - lastFrameAt >= 4_000) {
            fail('The camera stopped sending frames. You can continue using touch.')
            return
          }
        } catch {
          fail('Local camera detection stopped. You can continue using touch.')
          return
        }
        session.timer = window.setTimeout(detect, 250)
      }
      detect()
    } catch (error) {
      const permissionError = error instanceof DOMException && ['NotAllowedError', 'NotFoundError', 'NotReadableError'].includes(error.name)
      fail(permissionError
        ? 'The camera is unavailable or permission was declined. You can continue using touch.'
        : 'Local presence detection is unavailable. You can continue using touch.')
    }
  }, [])

  return {
    ...view,
    present: view.status === 'present',
    enabled: view.status === 'loading' || view.status === 'watching' || view.status === 'present',
    enable,
    disable,
  }
}
