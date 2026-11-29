import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Box3, Group, LoopOnce, LoopRepeat, MathUtils, Mesh, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { blinkAt, type AvatarMotionProps, type AvatarState } from './avatarMotion'

const clips: Record<AvatarState, string> = {
  idle: 'idle',
  welcoming: 'welcome',
  listening: 'listen',
  thinking: 'think',
  speaking: 'speak',
  pointing: 'point',
}

export function ModelAvatar({ url, state, mouthLevel, passengerX, pointer, reducedMotion }: AvatarMotionProps & { url: string }) {
  const { scene, animations } = useGLTF(url, false, false)
  const avatar = useMemo(() => {
    const body = clone(scene)
    const bounds = new Box3().setFromObject(body)
    if (bounds.isEmpty()) throw new Error('The avatar does not contain renderable geometry.')
    const center = bounds.getCenter(new Vector3())
    const scale = 4.12 / Math.max(0.001, bounds.max.y - bounds.min.y)
    const morphs: { mesh: Mesh; blink: number | undefined; mouth: number | undefined }[] = []
    body.traverse((node) => {
      if (!(node instanceof Mesh) || !node.morphTargetDictionary) return
      const { jawOpen, MouthOpen, eyeBlink, Blink } = node.morphTargetDictionary
      morphs.push({ mesh: node, blink: eyeBlink ?? Blink, mouth: jawOpen ?? MouthOpen })
    })
    return {
      body,
      scale,
      offset: new Vector3(-center.x * scale, -bounds.min.y * scale, -center.z * scale),
      morphs,
      gaze: body.getObjectByName('HeadGaze') ?? body.getObjectByName('head_gaze'),
    }
  }, [scene])
  const actor = useRef<Group>(null)
  const { actions, mixer, names } = useAnimations(animations, avatar.body)
  const name = names.find((candidate) => candidate.toLowerCase() === clips[state])
    ?? names.find((candidate) => candidate.toLowerCase() === 'idle')

  useEffect(() => {
    if (reducedMotion) {
      mixer.stopAllAction()
      return
    }
    const action = name ? actions[name] : null
    if (!action) return
    const gesture = ['welcome', 'point'].includes(name?.toLowerCase() ?? '')
    action.setLoop(gesture ? LoopOnce : LoopRepeat, gesture ? 1 : Infinity)
    action.clampWhenFinished = gesture
    action.reset().fadeIn(0.26).play()
    return () => { action.fadeOut(0.26) }
  }, [actions, mixer, name, reducedMotion])

  useFrame(({ clock }, delta) => {
    const target = reducedMotion ? 0 : passengerX ?? pointer.current.x * 0.34
    const ease = (from: number, to: number, speed: number) => reducedMotion ? to : MathUtils.damp(from, to, speed, delta)
    if (actor.current) {
      actor.current.rotation.y = ease(actor.current.rotation.y, target * 0.12, 5)
    }
    if (avatar.gaze) {
      avatar.gaze.rotation.y = ease(avatar.gaze.rotation.y, target * 0.34, 5)
    }
    for (const { mesh, blink, mouth } of avatar.morphs) {
      const values = mesh.morphTargetInfluences
      if (!values) continue
      if (blink !== undefined) values[blink] = reducedMotion ? 0 : blinkAt(clock.elapsedTime)
      if (mouth !== undefined) {
        const level = state === 'speaking' ? MathUtils.clamp(mouthLevel, 0, 1) : 0
        values[mouth] = ease(values[mouth], level, 16)
      }
    }
  })

  return (
    <group ref={actor}>
      <group scale={avatar.scale} position={avatar.offset}>
        <primitive object={avatar.body} />
      </group>
    </group>
  )
}
