import { Canvas, useFrame } from '@react-three/fiber'
import { Component, lazy, Suspense, useEffect, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import { DevelopmentAvatar } from './DevelopmentAvatar'
import { StageCamera, StationStage } from './StationStage'
import type { AvatarMotionProps } from './avatarMotion'

const ModelAvatar = lazy(() => import('./ModelAvatar').then(({ ModelAvatar }) => ({ default: ModelAvatar })))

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

export function WebGLScene({ host, url, ...avatarProps }: AvatarMotionProps & {
  host: RefObject<HTMLDivElement | null>
  url: string | null
}) {
  const fallback = <DevelopmentAvatar {...avatarProps} />
  return (
    <SceneBoundary fallback={<SceneFallback />}>
      <Canvas frameloop={avatarProps.reducedMotion ? 'demand' : 'always'} dpr={[1, 1.6]}
        camera={{ fov: 32, near: 0.1, far: 45 }}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        fallback={<SceneFallback />}>
        <FirstFrame host={host} />
        <StageCamera />
        <StationStage state={avatarProps.state} />
        {url ? (
          <SceneBoundary fallback={fallback}>
            <Suspense fallback={fallback}><ModelAvatar url={url} {...avatarProps} /></Suspense>
          </SceneBoundary>
        ) : fallback}
      </Canvas>
    </SceneBoundary>
  )
}
