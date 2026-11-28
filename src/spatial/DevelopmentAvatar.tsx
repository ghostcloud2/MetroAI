import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BufferGeometry, CatmullRomCurve3, DoubleSide, Float32BufferAttribute,
  Group, MathUtils, Mesh, MeshStandardMaterial, TubeGeometry, Vector3,
} from 'three'
import { blinkAt, type AvatarMotionProps } from './avatarMotion'

const skin = '#b9c2d3'
const suit = '#25283a'
const wine = '#622239'
const trim = '#8a97ad'

type Ring = readonly [height: number, halfWidth: number, depth: number, zOffset: number]

const headRings: Ring[] = [
  [0.02, 0.095, 0.13, 0.02], [0.08, 0.17, 0.19, 0.035], [0.15, 0.22, 0.235, 0.025],
  [0.23, 0.257, 0.253, 0.01], [0.32, 0.281, 0.269, -0.005], [0.43, 0.312, 0.290, -0.013],
  [0.55, 0.325, 0.295, -0.02], [0.66, 0.328, 0.286, -0.024], [0.76, 0.314, 0.294, -0.027],
  [0.87, 0.286, 0.275, -0.042], [0.96, 0.236, 0.22, -0.050], [1.025, 0.159, 0.135, -0.049],
  [1.06, 0.001, 0.001, -0.045],
]
const torsoRings: Ring[] = [
  [0.04, 0.405, 0.25, -0.03], [0.20, 0.457, 0.294, -0.022], [0.51, 0.36, 0.25, 0],
  [0.77, 0.405, 0.258, 0], [1.03, 0.515, 0.296, 0], [1.23, 0.555, 0.263, 0],
  [1.37, 0.495, 0.204, -0.02], [1.45, 0.35, 0.175, -0.025], [1.50, 0.164, 0.139, -0.027],
]

function bell(value: number, center: number, spread: number) {
  return Math.exp(-(((value - center) / spread) ** 2))
}

function faceContour(x: number, y: number) {
  const side = Math.abs(x)
  return 0.103 * bell(x, 0, 0.076) * bell(y, 0.48, 0.102)
    + 0.082 * bell(x, 0, 0.051) * bell(y, 0.574, 0.14)
    + 0.036 * bell(side, 0.072, 0.043) * bell(y, 0.443, 0.05)
    - 0.044 * bell(side, 0.145, 0.068) * bell(y, 0.603, 0.062)
    + 0.035 * bell(side, 0.18, 0.095) * bell(y, 0.50, 0.076)
    + 0.019 * bell(side, 0.132, 0.107) * bell(y, 0.689, 0.055)
    + 0.042 * bell(x, 0, 0.136) * bell(y, 0.321, 0.097)
    + 0.025 * bell(x, 0, 0.145) * bell(y, 0.13, 0.06)
}

function sculpt(rings: Ring[], surface: 'plain' | 'face' | 'cap' = 'plain') {
  const profile = new CatmullRomCurve3(rings.map(([y, radius, depth]) => new Vector3(radius, y, depth)), false, 'centripetal')
  const vertices: number[] = []
  const indices: number[] = []
  const segments = 80
  const rows = 108

  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col < segments; col++) {
      const angle = col * Math.PI * 2 / segments
      const front = Math.cos(angle)
      const capStart = 0.42 + Math.max(0, front) * (0.30 + 0.021 * Math.sin(angle * 2))
      const t = surface === 'cap' ? MathUtils.lerp(capStart, 1, row / rows) : row / rows
      const { x: radius, y, z: depth } = profile.getPoint(t)
      const offsetIndex = Math.min(rings.length - 2, Math.floor(t * (rings.length - 1)))
      const offset = MathUtils.lerp(rings[offsetIndex][3], rings[offsetIndex + 1][3], t * (rings.length - 1) - offsetIndex)
      const shell = surface === 'cap' ? 0.016 * Math.sin(Math.PI * (0.74 * t + 0.18)) : 0
      const x = Math.sin(angle) * (radius + shell)
      const z = offset + Math.sign(front) * Math.abs(front) ** 0.78 * depth
      const face = surface === 'face' && front > 0 ? faceContour(x, y) * front : 0
      vertices.push(x, y + shell * 0.55, z + face + shell * front)
      if (row > 0) {
        const next = (col + 1) % segments
        const bottom = (row - 1) * segments
        const top = row * segments
        indices.push(bottom + col, bottom + next, top + col, bottom + next, top + next, top + col)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function line(points: [number, number, number][], thickness: number) {
  return new TubeGeometry(new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z))), 24, thickness, 8)
}

function Orb({ position, scale, color, metalness = 0, roughness = 0.38 }: {
  position: [number, number, number]
  scale: [number, number, number]
  color: string
  metalness?: number
  roughness?: number
}) {
  return (
    <mesh position={position} scale={scale}>
      <sphereGeometry args={[1, 24, 16]} />
      <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} />
    </mesh>
  )
}

function Boot({ side }: { side: number }) {
  return (
    <group position={[side * 0.23, 0, 0]} rotation-y={side * 0.09}>
      <RoundedBox args={[0.29, 0.13, 0.54]} radius={0.045} position={[0, 0.073, 0.075]}>
        <meshStandardMaterial color="#151c29" metalness={0.3} roughness={0.38} />
      </RoundedBox>
      <Orb position={[0, 0.16, 0.06]} scale={[0.139, 0.093, 0.256]} color="#242838" metalness={0.45} />
      <mesh position={[0, 0.79, -0.015]}>
        <cylinderGeometry args={[0.168, 0.116, 1.22, 24]} />
        <meshStandardMaterial color={suit} metalness={0.19} roughness={0.52} />
      </mesh>
      <mesh position-y={0.52}>
        <cylinderGeometry args={[0.137, 0.137, 0.047, 24]} />
        <meshStandardMaterial color="#323d52" metalness={0.45} />
      </mesh>
    </group>
  )
}

function Hand({ side, pointing }: { side: number; pointing: boolean }) {
  return (
    <group position={[0, -0.622, 0]}>
      <Orb position={[0, -0.084, 0.004]} scale={[0.09, 0.138, 0.051]} color={skin} metalness={0.24} />
      <Orb position={[-side * 0.086, -0.057, 0.022]} scale={[0.034, 0.093, 0.034]} color={skin} metalness={0.24} />
      {[-1.5, -0.5, 0.5, 1.5].map((digit) => {
        const extended = pointing && digit === -side * 1.5
        return (
          <group key={digit} position={[0.043 * digit, extended ? -0.197 : -0.184, extended ? 0.003 : 0.018]}
            rotation-x={extended ? 0 : pointing ? -0.67 : -0.19} rotation-z={digit * 0.055}>
            <Orb position={[0, extended ? -0.044 : -0.015, 0]} scale={[0.021, extended ? 0.103 : 0.07, 0.024]} color={skin} metalness={0.27} />
          </group>
        )
      })}
    </group>
  )
}

function Arm({ side, upper, lower, pointing }: {
  side: number
  upper: React.RefObject<Group | null>
  lower: React.RefObject<Group | null>
  pointing: boolean
}) {
  return (
    <group ref={upper} position={[side * 0.46, 2.72, -0.015]}>
      <Orb position={[0, -0.19, 0]} scale={[0.192, 0.335, 0.183]} color={wine} roughness={0.41} metalness={0.22} />
      <mesh position={[0, -0.40, 0]}>
        <cylinderGeometry args={[0.144, 0.119, 0.25, 24]} />
        <meshStandardMaterial color={suit} />
      </mesh>
      <group ref={lower} position={[0, -0.48, 0]}>
        <Orb position={[0, -0.25, 0]} scale={[0.133, 0.294, 0.129]} color={wine} roughness={0.42} metalness={0.23} />
        <mesh position-y={-0.532}>
          <cylinderGeometry args={[0.112, 0.091, 0.13, 24]} />
          <meshStandardMaterial color={suit} metalness={0.35} />
        </mesh>
        <mesh position-y={-0.587}>
          <cylinderGeometry args={[0.097, 0.094, 0.018, 24]} />
          <meshStandardMaterial color={trim} metalness={0.56} />
        </mesh>
        <Hand side={side} pointing={pointing} />
      </group>
    </group>
  )
}

export function DevelopmentAvatar({ state, mouthLevel, passengerX, pointer, reducedMotion }: AvatarMotionProps) {
  const actor = useRef<Group>(null)
  const chest = useRef<Group>(null)
  const head = useRef<Group>(null)
  const leftArm = useRef<Group>(null)
  const rightArm = useRef<Group>(null)
  const leftElbow = useRef<Group>(null)
  const rightElbow = useRef<Group>(null)
  const eyes = useRef<Group>(null)
  const leftPupil = useRef<Group>(null)
  const rightPupil = useRef<Group>(null)
  const leftBrow = useRef<Mesh>(null)
  const rightBrow = useRef<Mesh>(null)
  const lowerLip = useRef<Mesh>(null)
  const mouth = useRef<Mesh>(null)
  const gestureStart = useRef(0)
  const lastState = useRef(state)
  const shape = useMemo(() => ({
    head: sculpt(headRings, 'face'),
    cap: sculpt(headRings, 'cap'),
    torso: sculpt(torsoRings),
    upperLip: line([[-0.102, 0, -0.019], [-0.048, 0.008, 0], [-0.021, 0.013, 0.011],
      [0, 0.007, 0.014], [0.021, 0.013, 0.011], [0.048, 0.008, 0], [0.102, 0, -0.019]], 0.008),
    lowerLip: line([[-0.101, 0.004, -0.021], [-0.058, -0.007, 0.003], [0, -0.012, 0.016],
      [0.058, -0.007, 0.003], [0.101, 0.004, -0.021]], 0.009),
    collarLeft: line([[-0.16, 2.923, 0.148], [-0.196, 2.76, 0.237], [-0.068, 2.43, 0.312]], 0.007),
    collarRight: line([[0.16, 2.923, 0.148], [0.196, 2.76, 0.237], [0.068, 2.43, 0.312]], 0.007),
    zipper: line([[0, 2.45, 0.317], [0, 2.22, 0.282], [0, 1.96, 0.272], [0, 1.64, 0.29]], 0.005),
    brow: line([[-0.074, -0.003, -0.014], [-0.038, 0.014, 0.006], [0.022, 0.018, 0.003],
      [0.073, 0.004, -0.014]], 0.012),
  }), [])
  const faceMaterial = useMemo(() => new MeshStandardMaterial({
    color: skin, metalness: 0.16, roughness: 0.44, side: DoubleSide,
  }), [])

  useEffect(() => () => {
    Object.values(shape).forEach((geometry) => geometry.dispose())
    faceMaterial.dispose()
  }, [shape, faceMaterial])

  useFrame(({ clock }, delta) => {
    const elapsed = clock.elapsedTime
    if (state !== lastState.current) {
      lastState.current = state
      gestureStart.current = elapsed
    }
    const timeInState = elapsed - gestureStart.current
    const dt = Math.min(delta, 0.05)
    const ease = (from: number, to: number, speed = 5) => reducedMotion ? to : MathUtils.damp(from, to, speed, dt)
    const gaze = reducedMotion ? 0 : passengerX ?? pointer.current.x * 0.34
    const gazeY = reducedMotion ? 0 : pointer.current.y * 0.035
    const breath = reducedMotion ? 0 : Math.sin(elapsed * 1.6) * 0.009
    const listening = state === 'listening'
    const thinking = state === 'thinking'
    const speaking = state === 'speaking'
    const welcomes = !reducedMotion && state === 'welcoming' && timeInState < 2.5
    const points = !reducedMotion && state === 'pointing'
    const speakerNod = !reducedMotion && speaking ? Math.sin(elapsed * 3.2) * 0.018 : 0
    const amount = speaking ? MathUtils.clamp(mouthLevel, 0, 1) : 0

    if (actor.current) actor.current.rotation.y = ease(actor.current.rotation.y, 0.10 + gaze * 0.13)
    if (chest.current) chest.current.position.y = 1.45 + breath
    if (head.current) {
      head.current.rotation.y = ease(head.current.rotation.y, -0.10 + gaze * 0.36 + (points ? -0.22 : 0))
      const pitch = reducedMotion ? 0 : (thinking ? -0.09 : listening ? 0.05 : 0) + gazeY + speakerNod
      const tilt = reducedMotion ? 0 : listening ? 0.055 : thinking ? -0.085 : 0
      head.current.rotation.x = ease(head.current.rotation.x, pitch)
      head.current.rotation.z = ease(head.current.rotation.z, tilt)
    }
    if (eyes.current) eyes.current.scale.y = reducedMotion ? 1 : Math.max(0.10, 1 - blinkAt(elapsed) * 0.9)
    const scan = reducedMotion ? 0 : gaze * 0.021 + (thinking ? -0.012 : 0)
    if (leftPupil.current) leftPupil.current.position.x = ease(leftPupil.current.position.x, scan, 8)
    if (rightPupil.current) rightPupil.current.position.x = ease(rightPupil.current.position.x, scan, 8)
    if (leftBrow.current) leftBrow.current.position.y = ease(leftBrow.current.position.y, 0.662 + (listening ? 0.016 : 0))
    if (rightBrow.current) rightBrow.current.position.y = ease(rightBrow.current.position.y, 0.662 + (thinking ? 0.022 : 0))
    if (mouth.current) mouth.current.scale.y = ease(mouth.current.scale.y, 0.009 + amount * 0.031, 18)
    if (lowerLip.current) lowerLip.current.position.y = ease(lowerLip.current.position.y, 0.303 - amount * 0.047, 16)

    const left = leftArm.current
    const right = rightArm.current
    const lElbow = leftElbow.current
    const rElbow = rightElbow.current
    if (left && right && lElbow && rElbow) {
      left.rotation.z = ease(left.rotation.z, points ? -1.38 : -0.21)
      left.rotation.x = ease(left.rotation.x, points ? -0.12 : -0.015)
      lElbow.rotation.x = ease(lElbow.rotation.x, points ? -0.16 : -0.07)
      right.rotation.z = ease(right.rotation.z, welcomes ? 0.68 + Math.sin(timeInState * 11) * 0.11 : 0.21)
      right.rotation.x = ease(right.rotation.x, welcomes ? -0.35 : -0.015)
      rElbow.rotation.x = ease(rElbow.rotation.x, welcomes ? -2.14 : -0.07)
    }
  })

  return (
    <group ref={actor}>
      <Boot side={-1} />
      <Boot side={1} />
      <mesh position={[0, 1.422, -0.025]} scale-x={1.64}>
        <cylinderGeometry args={[0.247, 0.232, 0.24, 30]} />
        <meshStandardMaterial color={suit} roughness={0.48} metalness={0.17} />
      </mesh>
      <group ref={chest} position-y={1.45}>
        <mesh geometry={shape.torso}>
          <meshStandardMaterial color={wine} roughness={0.44} metalness={0.24} side={DoubleSide} />
        </mesh>
        <mesh position={[0, 1.506, -0.03]}>
          <cylinderGeometry args={[0.144, 0.19, 0.14, 32]} />
          <meshStandardMaterial color={suit} roughness={0.43} metalness={0.26} />
        </mesh>
        <mesh position={[0, 1.64, -0.026]}>
          <cylinderGeometry args={[0.116, 0.128, 0.23, 32]} />
          <meshStandardMaterial color={skin} roughness={0.52} metalness={0.28} />
        </mesh>
        <group position-y={-1.45}>
          <mesh geometry={shape.collarLeft}><meshStandardMaterial color={trim} metalness={0.55} roughness={0.34} /></mesh>
          <mesh geometry={shape.collarRight}><meshStandardMaterial color={trim} metalness={0.55} roughness={0.34} /></mesh>
          <mesh geometry={shape.zipper}><meshStandardMaterial color="#341724" roughness={0.6} /></mesh>
          <Arm side={-1} upper={leftArm} lower={leftElbow} pointing={state === 'pointing' && !reducedMotion} />
          <Arm side={1} upper={rightArm} lower={rightElbow} pointing={false} />
          <RoundedBox args={[0.155, 0.056, 0.018]} radius={0.008} position={[0.307, 2.72, 0.224]} rotation-y={0.30}>
            <meshStandardMaterial color="#b5c3d8" metalness={0.67} roughness={0.29} />
          </RoundedBox>
          <mesh position={[0.286, 2.721, 0.237]} rotation-y={0.3}>
            <planeGeometry args={[0.055, 0.006]} />
            <meshBasicMaterial color="#46647f" />
          </mesh>
        </group>
        <group ref={head} position={[0, 1.62, -0.023]} scale={0.88}>
          <mesh geometry={shape.head} material={faceMaterial} />
          <mesh geometry={shape.cap}>
            <meshStandardMaterial color="#242b3d" metalness={0.37} roughness={0.46} side={DoubleSide} />
          </mesh>
          {[-1, 1].map((side) =>
            <group key={side}>
              <Orb position={[side * 0.313, 0.51, -0.011]} scale={[0.069, 0.117, 0.076]} color={skin} metalness={0.24} />
              <Orb position={[side * 0.369, 0.51, 0.009]} scale={[0.015, 0.063, 0.041]} color="#3b475c" metalness={0.45} />
              <mesh ref={side < 0 ? leftBrow : rightBrow} geometry={shape.brow} position={[side * 0.139, 0.662, 0.265]} scale-x={side}>
                <meshStandardMaterial color="#596477" roughness={0.52} />
              </mesh>
              <Orb position={[side * 0.047, 0.431, 0.321]} scale={[0.021, 0.009, 0.014]} color="#6c778e" />
            </group>)}
          <group ref={eyes} position-y={0.602}>
            {[-1, 1].map((side) =>
              <group key={side} position={[side * 0.141, 0, 0.238]} rotation-y={side * 0.19}>
                <Orb position={[0, 0, 0]} scale={[0.074, 0.028, 0.041]} color="#576279" />
                <Orb position={[0, 0.001, 0.012]} scale={[0.064, 0.021, 0.038]} color="#d4dfeb" roughness={0.3} />
                <group ref={side < 0 ? leftPupil : rightPupil}>
                  <Orb position={[0, 0.001, 0.047]} scale={[0.024, 0.020, 0.012]} color="#3b788b" roughness={0.28} />
                  <Orb position={[0, 0.001, 0.057]} scale={[0.012, 0.012, 0.007]} color="#0b1828" roughness={0.22} />
                  <Orb position={[-0.006, 0.005, 0.063]} scale={[0.004, 0.004, 0.003]} color="#e6f7ff" roughness={0.21} />
                </group>
              </group>)}
          </group>
          <mesh ref={mouth} scale={[0.095, 0.009, 0.023]} position={[0, 0.307, 0.302]}>
            <sphereGeometry args={[1, 24, 16]} />
            <meshStandardMaterial color="#262432" roughness={0.57} />
          </mesh>
          <mesh geometry={shape.upperLip} position={[0, 0.315, 0.326]}>
            <meshStandardMaterial color="#707183" roughness={0.52} />
          </mesh>
          <mesh ref={lowerLip} geometry={shape.lowerLip} position={[0, 0.303, 0.326]}>
            <meshStandardMaterial color="#8c91a3" roughness={0.45} />
          </mesh>
        </group>
      </group>
    </group>
  )
}
