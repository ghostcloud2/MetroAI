import { Canvas, useFrame } from '@react-three/fiber'
import { Component, lazy, Suspense, useEffect, useRef, useSyncExternalStore } from 'react'
import type { PointerEvent, ReactNode, RefObject } from 'react'
import { DevelopmentAvatar } from './DevelopmentAvatar'
import { StageCamera, StationStage } from './StationStage'
import type { AvatarMotionProps } from './avatarMotion'
import './spatial.css'

export type { AvatarState } from './avatarMotion'

const ModelAvatar = lazy(() => import('./ModelAvatar').then(({ ModelAvatar }) => ({ default: ModelAvatar })))
const motionQuery = '(prefers-reduced-motion: reduce)'
const preference = () => window.matchMedia(motionQuery).matches
const subscribe = (callback: () => void) => {
  const query = window.matchMedia(motionQuery)
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

function modelUrl() {
  const path = import.meta.env.VITE_AVATAR_GLB?.trim()
  if (!path?.startsWith('/')) return null
  const url = new URL(path, window.location.origin)
  return url.origin === window.location.origin && url.pathname.toLowerCase().endsWith('.glb') ? url.href : null
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function SceneFallback() {
  return <div className="spatial-fallback" data-testid="spatial-fallback"><div /></div>
}

function FirstFrame({ host }: { host: RefObject<HTMLDivElement | null> }) {
  const frame = useRef<number | null>(null)
  useFrame(() => {
    if (frame.current === null) {
      frame.current = requestAnimationFrame(() => host.current?.setAttribute('data-scene-ready', 'true'))
    }
  })
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
  }, [])
  return null
}

type Props = Pick<AvatarMotionProps, 'state'> & Partial<Pick<AvatarMotionProps, 'mouthLevel' | 'passengerX'>>

export function SpatialScene({ state, mouthLevel = 0, passengerX = null }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const reducedMotion = useSyncExternalStore(subscribe, preference, () => false)
  const avatarProps = { state, mouthLevel, passengerX, pointer, reducedMotion }
  const fallback = <DevelopmentAvatar {...avatarProps} />
  const url = modelUrl()
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    pointer.current.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1
    pointer.current.y = 1 - ((event.clientY - bounds.top) / bounds.height) * 2
  }

  return (
    <div ref={host} className="spatial-scene" aria-hidden="true" data-avatar-state={state}
      onPointerMove={onPointerMove} onPointerLeave={() => { pointer.current = { x: 0, y: 0 } }}>
      <SceneBoundary fallback={<SceneFallback />}>
        <Canvas frameloop={reducedMotion ? 'demand' : 'always'} dpr={[1, 1.6]} camera={{ fov: 32, near: 0.1, far: 45 }}
          gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
          fallback={<SceneFallback />}>
          <FirstFrame host={host} />
          <StageCamera />
          <StationStage state={state} />
          {url ? (
            <SceneBoundary fallback={fallback}>
              <Suspense fallback={fallback}><ModelAvatar url={url} {...avatarProps} /></Suspense>
            </SceneBoundary>
          ) : fallback}
        </Canvas>
      </SceneBoundary>
    </div>
  )
}
