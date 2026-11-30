import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { type AnimationAction, AnimationMixer, type Group, MathUtils } from 'three'
import type { ItemOf } from '../schemas'
import { type Grade, useKit } from './kit'
import { strideLength } from './stride'

const FADE = 0.22
type ActorProps = { item: ItemOf<'actor'>; grade: Grade; still: boolean }

/** 모델의 클립을 전환하며 정해진 곳을 오간다: 머물기 → 방향 전환 → 걷기 → 다음 행동 */
export function Actor({ item, grade, still }: ActorProps) {
  const ids = useMemo(() => [item.model], [item.model])
  const { object, size, clips } = useKit(ids, grade)[0]!
  const scale = item.height / size.y
  const root = useRef<Group>(null)

  const pace = useMemo(() => {
    const walk = clips.find((clip) => clip.name === 'walk')
    if (!walk) return 1
    const stride = strideLength(object, walk) ?? size.y * 0.5
    return (item.speed * walk.duration) / (stride * scale)
  }, [object, clips, size, scale, item.speed])

  const first = item.stops[0]!
  const mixer = useRef<AnimationMixer | null>(null)
  const life = useRef({
    current: null as AnimationAction | null,
    walking: false,
    stop: 0,
    step: 1,
    wait: first.wait,
    heading: MathUtils.degToRad(first.face ?? 45),
  })

  function play(name: string) {
    const clip =
      clips.find((item) => item.name === name) ?? clips.find((item) => item.name === 'idle')
    const { current } = life.current
    if (!mixer.current || !clip) return
    const next = mixer.current.clipAction(clip)
    if (next === current) return
    next.reset().setEffectiveWeight(1)
    next.timeScale = name === 'walk' ? pace : 1
    if (current) {
      next.fadeIn(FADE)
      current.fadeOut(FADE)
    }
    next.play()
    life.current.current = next
  }

  // 믹서를 만들고 지우는 일을 한곳에서 해서, 다시 연결돼도 지운 믹서를 쓰지 않게 한다.
  useEffect(() => {
    const state = life.current
    const created = new AnimationMixer(object)
    mixer.current = created
    play(state.walking ? 'walk' : item.stops[state.stop]!.act)
    // 여러 명이 똑같이 움직이지 않도록 시작 시점을 어긋나게 한다.
    const offset = Math.abs(first.at[0] * 1.7 + first.at[1] * 2.3)
    if (state.current) state.current.time = offset % state.current.getClip().duration
    // 움직임을 줄여도 기본 자세(팔 벌린 모습)로 남지 않게 한 번은 적용한다.
    created.update(0)
    return () => {
      created.stopAllAction()
      created.uncacheRoot(object)
      mixer.current = null
      state.current = null
    }
    // play는 매번 새로 만들어지지만 모델이 바뀔 때만 다시 준비하면 된다.
  }, [object, clips])

  useFrame((_, frame) => {
    const body = root.current
    if (!body || still) return
    const delta = Math.min(frame, 0.1)
    const state = life.current
    const target = item.stops[state.stop]!

    if (state.walking) {
      const dx = target.at[0] - body.position.x
      const dz = target.at[1] - body.position.z
      const distance = Math.hypot(dx, dz)
      state.heading = Math.atan2(dx, dz)
      const turning = Math.abs(angleBetween(body.rotation.y, state.heading))
      // 방향을 어느 정도 튼 뒤에 나아가서 옆으로 미끄러지지 않게 한다.
      const move = turning > 0.6 ? 0 : item.speed * delta
      if (distance <= move || distance < 0.01) {
        body.position.set(target.at[0], 0, target.at[1])
        state.walking = false
        state.wait = target.wait
        if (target.face !== undefined) state.heading = MathUtils.degToRad(target.face)
        if (target.wait > 0) play(target.act)
      } else {
        body.position.x += (dx / distance) * move
        body.position.z += (dz / distance) * move
      }
    } else if (item.stops.length > 1) {
      state.wait -= delta
      if (state.wait <= 0) {
        if (!item.stops[state.stop + state.step]) state.step *= -1
        state.stop += state.step
        state.walking = true
        play('walk')
      }
    }
    body.rotation.y += angleBetween(body.rotation.y, state.heading) * (1 - Math.exp(-9 * delta))
    mixer.current?.update(delta)
  })

  return (
    <group
      ref={root}
      position={[first.at[0], 0, first.at[1]]}
      rotation-y={MathUtils.degToRad(first.face ?? 45)}
      scale={scale}
    >
      <primitive object={object} />
    </group>
  )
}

/** from에서 to까지 가까운 쪽으로 도는 각도 */
function angleBetween(from: number, to: number) {
  return MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI
}
