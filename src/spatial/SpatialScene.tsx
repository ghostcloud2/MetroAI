import { lazy, Suspense, useCallback, useRef, useState, useSyncExternalStore } from 'react'
import type { PointerEvent } from 'react'
import type { AvatarMotionProps } from './avatarMotion'
import { PortraitScene } from './PortraitScene'
import './spatial.css'

export type { AvatarState } from './avatarMotion'

const WebGLScene = lazy(() => import('./WebGLScene').then(({ WebGLScene }) => ({ default: WebGLScene })))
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

type Props = Pick<AvatarMotionProps, 'state'> & Partial<Pick<AvatarMotionProps, 'mouthLevel' | 'passengerX'>>

export function SpatialScene({ state, mouthLevel = 0, passengerX = null }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const reducedMotion = useSyncExternalStore(subscribe, preference, () => false)
  const [portraitUnavailable, setPortraitUnavailable] = useState(false)
  const onPortraitUnavailable = useCallback(() => setPortraitUnavailable(true), [])
  const avatarProps = { state, mouthLevel, passengerX, pointer, reducedMotion }
  const url = modelUrl()
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    pointer.current.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1
    pointer.current.y = 1 - ((event.clientY - bounds.top) / bounds.height) * 2
  }

  return (
    <div ref={host} className="spatial-scene" aria-hidden="true" data-avatar-state={state}
      onPointerMove={onPointerMove} onPointerLeave={() => { pointer.current = { x: 0, y: 0 } }}>
      {url || portraitUnavailable ? (
        <Suspense fallback={null}><WebGLScene host={host} url={url} {...avatarProps} /></Suspense>
      ) : (
        <PortraitScene host={host} onUnavailable={onPortraitUnavailable} {...avatarProps} />
      )}
    </div>
  )
}
