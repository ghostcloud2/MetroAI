import { useMemo } from 'react'
import { BufferGeometry, CatmullRomCurve3, Vector3 } from 'three'
import { useThree } from '@react-three/fiber'
import type { AvatarState } from './avatarMotion'

function TunnelRib({ depth, level }: { depth: number; level: number }) {
  const edge = useMemo(() => new CatmullRomCurve3([
    new Vector3(-2.72, -0.16, 0), new Vector3(-2.72, 1.32, 0), new Vector3(-2.54, 2.78, 0),
    new Vector3(-2.0, 3.74, 0), new Vector3(-1.22, 4.28, 0), new Vector3(0, 4.46, 0),
    new Vector3(1.22, 4.28, 0), new Vector3(2.0, 3.74, 0), new Vector3(2.54, 2.78, 0),
    new Vector3(2.72, 1.32, 0), new Vector3(2.72, -0.16, 0),
  ]), [])
  const blue = level % 2 === 0
  return (
    <group position-z={depth}>
      <mesh>
        <tubeGeometry args={[edge, 48, 0.105, 5, false]} />
        <meshStandardMaterial color="#263347" metalness={0.48} roughness={0.45} transparent opacity={0.63} />
      </mesh>
      <mesh position-z={0.108}>
        <tubeGeometry args={[edge, 48, 0.012, 5, false]} />
        <meshBasicMaterial color={blue ? '#759bc4' : '#b07796'} transparent opacity={blue ? 0.36 : 0.26} />
      </mesh>
    </group>
  )
}

function StageLine({ from, to, color, opacity }: {
  from: [number, number, number]; to: [number, number, number]; color: string; opacity: number
}) {
  const geometry = useMemo(() => new BufferGeometry().setFromPoints([new Vector3(...from), new Vector3(...to)]), [from, to])
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </lineSegments>
  )
}

export function StageCamera() {
  const { camera, size } = useThree()
  // Frame the same 4.1-unit guide on wall displays and portrait kiosks.
  const aspect = Math.max(0.2, size.width / Math.max(1, size.height))
  const z = Math.max(8.1, 4.05 / aspect)
  camera.position.set(0, 2.57, z)
  camera.lookAt(0, 2.12, 0)
  return null
}

export function StationStage({ state }: { state: AvatarState }) {
  const active = state !== 'idle'
  const bright = state === 'speaking' || state === 'welcoming'
  return (
    <>
      <hemisphereLight args={['#b9d3ff', '#4d263e', 1.9]} />
      <directionalLight position={[-2.8, 5.2, 4]} color="#f2dddc" intensity={2.48} />
      <directionalLight position={[2.5, 3.55, 1.7]} color="#82b4ff" intensity={1.65} />
      <pointLight position={[0.8, 3.9, -2.2]} color="#a6c8ff" intensity={20} distance={8} decay={2} />
      <pointLight position={[-1.7, 1.7, -1.6]} color="#ab4b77" intensity={12} distance={6} decay={2} />
      {[0, 1, 2, 3, 4].map((index) => <TunnelRib key={index} level={index} depth={index * -2.25 - 1} />)}
      <group position={[0, -0.065, 0]}>
        <mesh rotation-x={-Math.PI / 2} scale={[3.9, 3.1, 1]}>
          <circleGeometry args={[1, 72]} />
          <meshBasicMaterial color="#131928" transparent opacity={0.59} depthWrite={false} />
        </mesh>
        <mesh position-y={0.016} rotation-x={-Math.PI / 2} scale={[1.05, 0.63, 1]}>
          <circleGeometry args={[1, 72]} />
          <meshBasicMaterial color="#0b101f" transparent opacity={0.88} depthWrite={false} />
        </mesh>
        {[1.26, 1.38, 1.62].map((radius, index) => (
          <mesh key={radius} position-y={0.025} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[radius - 0.01, radius, 96, 1, index === 1 ? Math.PI * 0.16 : 0,
              index === 1 ? Math.PI * 1.68 : Math.PI * 2]} />
            <meshBasicMaterial color={active ? '#9ed8ed' : '#789dc2'} transparent opacity={bright ? 0.72 : 0.36} depthWrite={false} />
          </mesh>
        ))}
        {[-2.6, -2.1, 2.1, 2.6].map((x) => (
          <StageLine key={x} from={[x, 0.011, 2]} to={[x, 0.011, -12]} color="#899fc1" opacity={0.28} />
        ))}
        {[1.7, 0.2, -1.5, -3.1, -4.8, -6.5].map((z) => (
          <StageLine key={z} from={[-2.72, 0.01, z]} to={[2.72, 0.01, z]} color="#5d7190" opacity={0.23} />
        ))}
      </group>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 2.28, 0, -1.25]}>
          <mesh position-y={0.58}>
            <boxGeometry args={[0.075, 1.18, 0.085]} />
            <meshStandardMaterial color="#253045" metalness={0.65} roughness={0.36} />
          </mesh>
          <mesh position={[0, 0.9, 0.048]}>
            <planeGeometry args={[0.026, 0.36]} />
            <meshBasicMaterial color="#b79cb3" transparent opacity={0.58} />
          </mesh>
        </group>
      ))}
    </>
  )
}
