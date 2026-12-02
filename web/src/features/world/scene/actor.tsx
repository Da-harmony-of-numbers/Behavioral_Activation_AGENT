import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { type AnimationAction, AnimationMixer, type Group, MathUtils } from 'three'
import type { Look } from '../people/looks'
import type { At, ItemOf } from '../schemas'
import { type Grade, useKit } from './kit'
import { PersonBody } from './person'
import { seeded } from './scatter'
import { strideLength } from './stride'

const FADE = 0.22
/** 제자리 주변을 돌아다니는 반경 */
const ROAM = 1.3
/** 돌아다닐 때 걷는 속도의 비율. 정해진 길을 오갈 때보다 느긋하게 걷는다. */
const STROLL = 0.7
/** 걷거나 쉬는 데 쓰지 않는, 무언가를 하는 클립 */
const RESTING = new Set(['walk', 'idle', 'sit'])
/** 직접 그리는 사람이 할 수 있는 행동 */
const PERSON_ACTS = ['interact-left', 'interact-right', 'emote-yes']

/** 그 자리에 서거나 지나갈 수 없으면 true */
export type Blocked = (at: At) => boolean

type Actor = ItemOf<'actor'>
type ActorProps = {
  item: Actor
  grade: Grade
  still: boolean
  blocked?: Blocked
  /** 사람이면 그릴 생김새. 없으면 모델(동물)을 쓴다. */
  look?: Look
  onSelect?: () => void
  selected?: boolean
}
type Goal = { at: At; act: string; wait: number; face?: number }
/** 행동을 바꿀 때 부른다. 걷기는 빠르기 비율을 함께 준다. */
type Play = (name: string, speed?: number) => void

/** 사람은 직접 그린 몸으로, 동물은 Kenney 모델의 클립으로 움직인다. */
export function Actor(props: ActorProps) {
  return props.look ? <PersonActor {...props} look={props.look} /> : <KitActor {...props} />
}

function PersonActor({
  item,
  still,
  blocked,
  look,
  onSelect,
  selected,
}: ActorProps & { look: Look }) {
  const act = useRef({ name: item.stops[0]!.act, walking: false })
  const root = useWander(item, still, blocked, PERSON_ACTS, true, (name) => {
    act.current = { name, walking: name === 'walk' }
  })
  const first = item.stops[0]!
  return (
    <group
      ref={root}
      position={[first.at[0], 0, first.at[1]]}
      rotation-y={MathUtils.degToRad(first.face ?? 45)}
      scale={item.height}
    >
      <PersonBody look={look} act={act} still={still} onSelect={onSelect} selected={selected} />
    </group>
  )
}

function KitActor({ item, grade, still, blocked }: ActorProps) {
  const ids = useMemo(() => [item.model], [item.model])
  const { object, size, clips } = useKit(ids, grade)[0]!
  const scale = item.height / size.y

  const pace = useMemo(() => {
    const walk = clips.find((clip) => clip.name === 'walk')
    if (!walk) return 1
    const stride = strideLength(object, walk) ?? size.y * 0.5
    return (item.speed * walk.duration) / (stride * scale)
  }, [object, clips, size, scale, item.speed])

  /** 이 모델이 할 수 있는 행동 */
  const acts = useMemo(
    () => clips.map((clip) => clip.name).filter((name) => !RESTING.has(name)),
    [clips],
  )
  const canWalk = useMemo(() => clips.some((clip) => clip.name === 'walk'), [clips])
  const first = item.stops[0]!
  const mixer = useRef<AnimationMixer | null>(null)
  const current = useRef<AnimationAction | null>(null)
  const playing = useRef({ name: first.act, speed: 1 })

  const play: Play = (name, speed = 1) => {
    playing.current = { name, speed }
    const clip = clips.find((c) => c.name === name) ?? clips.find((c) => c.name === 'idle')
    if (!mixer.current || !clip) return
    const next = mixer.current.clipAction(clip)
    next.timeScale = name === 'walk' ? pace * speed : 1
    if (next === current.current) return
    next.reset().setEffectiveWeight(1)
    if (current.current) {
      next.fadeIn(FADE)
      current.current.fadeOut(FADE)
    }
    next.play()
    current.current = next
  }
  const root = useWander(item, still, blocked, acts, canWalk, play)

  // 믹서를 만들고 지우는 일을 한곳에서 해서, 다시 연결돼도 지운 믹서를 쓰지 않게 한다.
  useEffect(() => {
    const created = new AnimationMixer(object)
    mixer.current = created
    play(playing.current.name, playing.current.speed)
    // 여러 마리가 똑같이 움직이지 않도록 시작 시점을 어긋나게 한다.
    const offset = Math.abs(first.at[0] * 1.7 + first.at[1] * 2.3)
    if (current.current) current.current.time = offset % current.current.getClip().duration
    // 움직임을 줄여도 기본 자세로 남지 않게 한 번은 적용한다.
    created.update(0)
    return () => {
      created.stopAllAction()
      created.uncacheRoot(object)
      mixer.current = null
      current.current = null
    }
    // play는 매번 새로 만들어지지만 모델이 바뀔 때만 다시 준비하면 된다.
  }, [object, clips])

  useFrame((_, frame) => {
    if (!still) mixer.current?.update(Math.min(frame, 0.1))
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

/**
 * 저마다 움직이는 규칙.
 *   정해진 곳(stops)을 차례로 들르고, 들른 곳에서 가끔 다른 행동을 한다.
 *   머무는 곳이 한 곳뿐이면 그 둘레를 제멋대로 거닐다가, 이것저것 하다가, 제자리로 돌아온다.
 * 사람마다 다른 난수를 써서 같은 박자로 움직이지 않는다. 몸을 붙일 그룹을 돌려준다.
 */
function useWander(
  item: Actor,
  still: boolean,
  blocked: Blocked | undefined,
  acts: string[],
  canWalk: boolean,
  play: Play,
) {
  const root = useRef<Group>(null)
  const first = item.stops[0]!
  const random = useMemo(
    () =>
      seeded(Math.round(Math.abs(first.at[0] * 977 + first.at[1] * 613)) + item.model.length),
    [first.at, item.model],
  )
  const life = useRef({
    walking: false,
    stop: 0,
    step: 1,
    /** 지금 향하거나 머무는 곳 */
    goal: first as Goal,
    speed: item.speed,
    // 처음 기다리는 시간도 사람마다 다르게 한다.
    wait: first.wait * (0.4 + Math.abs(Math.sin(first.at[0] * 3.1 + first.at[1])) * 1.2),
    heading: MathUtils.degToRad(first.face ?? 45),
  })

  /** 지금 서 있는 곳에서 갈 수 있는, 제자리 둘레의 빈 곳 */
  function roamSpot(from: At): At | null {
    for (let tries = 0; tries < 8; tries++) {
      const a = random() * Math.PI * 2
      const r = ROAM * (0.35 + random() * 0.65)
      const to: At = [first.at[0] + Math.cos(a) * r, first.at[1] + Math.sin(a) * r]
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.35) continue
      if (!blocked || clearPath(from, to, blocked)) return to
    }
    return null
  }

  /** 머물던 곳을 떠나 다음에 무엇을 할지 고른다. 걸어가야 하면 true */
  function nextGoal(body: Group) {
    const state = life.current
    const here: At = [body.position.x, body.position.z]
    const something = () => acts[Math.floor(random() * acts.length)] ?? 'idle'

    // 정해진 길이 있으면 그 길을 따라가고, 들르는 곳마다 가끔 다른 행동을 한다.
    if (item.stops.length > 1) {
      if (!item.stops[state.stop + state.step]) state.step *= -1
      state.stop += state.step
      const stop = item.stops[state.stop]!
      const act = stop.act === 'idle' && random() < 0.4 ? something() : stop.act
      state.goal = { ...stop, act, wait: stop.wait * (0.6 + random() * 0.8) }
      state.speed = item.speed
      return true
    }

    const home = Math.hypot(here[0] - first.at[0], here[1] - first.at[1]) < 0.05
    const choice = random()
    // 밖에 나가 있으면 대개 제자리로 돌아온다.
    if (!home && choice < 0.55) {
      state.goal = { ...first, wait: first.wait * (0.8 + random() * 1.2) }
      state.speed = item.speed * STROLL
      return true
    }
    // 제자리에서만 둘레의 빈 곳으로 거닐어 간다. 같은 길로 돌아오므로 돌아올 때도 막히지 않는다.
    const spot = canWalk && home && choice < 0.6 ? roamSpot(here) : null
    if (spot) {
      state.goal = {
        at: spot,
        act: random() < 0.6 ? something() : 'idle',
        wait: 1.5 + random() * 3,
        face: random() * 360,
      }
      state.speed = item.speed * STROLL
      return true
    }
    // 아니면 그 자리에서 몸을 돌려 다른 일을 한다.
    state.goal = {
      at: here,
      act: random() < 0.7 ? something() : home ? first.act : 'idle',
      wait: 1.8 + random() * 2.5,
      face: (MathUtils.radToDeg(state.heading) + (random() - 0.5) * 160 + 360) % 360,
    }
    return false
  }

  useFrame((_, frame) => {
    const body = root.current
    if (!body || still) return
    const delta = Math.min(frame, 0.1)
    const state = life.current
    const goal = state.goal

    if (state.walking) {
      const dx = goal.at[0] - body.position.x
      const dz = goal.at[1] - body.position.z
      const distance = Math.hypot(dx, dz)
      state.heading = Math.atan2(dx, dz)
      const turning = Math.abs(angleBetween(body.rotation.y, state.heading))
      // 방향을 어느 정도 튼 뒤에 나아가서 옆으로 미끄러지지 않게 한다.
      const move = turning > 0.6 ? 0 : state.speed * delta
      if (distance <= move || distance < 0.01) {
        body.position.set(goal.at[0], 0, goal.at[1])
        state.walking = false
        state.wait = goal.wait
        if (goal.face !== undefined) state.heading = MathUtils.degToRad(goal.face)
        play(goal.act)
      } else {
        body.position.x += (dx / distance) * move
        body.position.z += (dz / distance) * move
      }
    } else {
      state.wait -= delta
      if (state.wait <= 0) {
        if (nextGoal(body)) {
          state.walking = true
          play('walk', state.speed / item.speed)
        } else {
          state.wait = state.goal.wait
          if (state.goal.face !== undefined) state.heading = MathUtils.degToRad(state.goal.face)
          play(state.goal.act)
        }
      }
    }
    body.rotation.y += angleBetween(body.rotation.y, state.heading) * (1 - Math.exp(-9 * delta))
  })
  return root
}

/**
 * 두 곳 사이를 걸어가는 동안 막힌 곳을 지나지 않는가. 일하던 자리는 집이나 밭에 붙어 있을 수
 * 있으므로 출발점 바로 곁은 보지 않는다.
 */
function clearPath(from: At, to: At, blocked: Blocked) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const steps = Math.ceil(length / 0.2)
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    if (t * length < 0.45) continue
    if (blocked([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]))
      return false
  }
  return true
}

/** from에서 to까지 가까운 쪽으로 도는 각도 */
function angleBetween(from: number, to: number) {
  return MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI
}
