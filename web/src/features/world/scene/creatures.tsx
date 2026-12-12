import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  type Group,
  type Mesh,
  SphereGeometry,
} from 'three'
import type { ItemOf } from '../schemas'

/**
 * 튜토리얼에서 진화하는 생물. 동글동글한 몸과 큰 머리에, 멀찍이 떨어진 점 눈과 일자 입으로
 * 무표정하고 멍한 얼굴을 그린다. 모두 size(키)에 비례하고 +x를 바라본다.
 * 원생생물 → 물고기 → 우파루파(양서류) → 아기 공룡(파충류) → 여우(포유류) → 아기 원숭이(유인원).
 * 물풀과 산호는 물속 배경이다.
 */
type Creature = ItemOf<'creature'>
type Kind = Creature['kind']
type V3 = [number, number, number]

type Part = {
  shape: 'ball' | 'cone' | 'rod'
  /** ball: 반지름, cone·rod: [반지름, 길이] */
  size: number | [number, number]
  at: V3
  color: string
  scale?: V3
  turn?: V3
  /** 눈을 깜빡일 때 함께 감기는 조각 */
  blink?: boolean
  /** 빛을 받지 않고 늘 밝은 조각(눈의 반짝임) */
  shine?: boolean
}

/** 같은 모양은 한 번만 만든다. 조각을 매끈하게 보이도록 면을 넉넉히 나눈다. */
const shapes = new Map<string, BufferGeometry>()
function shapeOf({ shape, size }: Part) {
  const key = `${shape}${size}`
  let geometry = shapes.get(key)
  if (geometry) return geometry
  if (shape === 'ball') geometry = new SphereGeometry(size as number, 20, 14)
  else if (shape === 'cone') {
    const [r, h] = size as [number, number]
    geometry = new ConeGeometry(r, h, 16)
  } else {
    const [r, h] = size as [number, number]
    geometry = new CylinderGeometry(r, r, h, 12)
  }
  shapes.set(key, geometry)
  return geometry
}

const INK = '#3a2f3a'

/** 조각을 쉽게 쌓는 도구 */
function kit() {
  const parts: Part[] = []
  const ball = (at: V3, r: number, color: string, scale?: V3, turn?: V3) =>
    parts.push({ shape: 'ball', size: r, at, color, scale, turn })
  const cone = (at: V3, r: number, h: number, color: string, turn?: V3, scale?: V3) =>
    parts.push({ shape: 'cone', size: [r, h], at, color, turn, scale })
  const rod = (at: V3, r: number, h: number, color: string, turn?: V3) =>
    parts.push({ shape: 'rod', size: [r, h], at, color, turn })
  /**
   * 멍한 얼굴: x는 얼굴 앞면, y는 눈 높이, gap은 두 눈 사이의 반, r은 눈 크기.
   * 작고 까만 점 눈 두 개를 멀찍이 떨어뜨리고, 짧은 일자 입을 그어 무표정하고 덤덤하게 그린다.
   */
  const face = (x: number, y: number, gap: number, r: number) => {
    for (const side of [-1, 1])
      parts.push({
        shape: 'ball',
        size: r * 0.5,
        at: [x, y, side * gap * 1.35],
        color: INK,
        scale: [0.6, 1, 1],
        blink: true,
      })
    parts.push({
      shape: 'rod',
      size: [r * 0.14, r * 1],
      // 둥근 얼굴 안으로 묻히지 않게 조금 앞으로 낸다.
      at: [x + r * 0.55, y - r * 1.35, 0],
      color: INK,
      turn: [Math.PI / 2, 0, 0],
    })
  }
  return { parts, ball, cone, rod, face }
}

const PAINT: Record<Kind, (w: number) => Part[]> = {
  // 원생생물: 말랑한 젤리 방울. 정수리의 반짝임, 더듬이 하나, 몸 아래의 작은 발
  protist(w) {
    const { parts, ball, rod, face } = kit()
    const r = w * 0.4
    ball([0, r, 0], r, '#9ff0cf', [1.05, 0.95, 1.05])
    ball([-r * 0.2, r * 1.62, -r * 0.3], r * 0.28, '#e6fff4', [1, 0.5, 1])
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      ball([Math.cos(a) * r * 0.75, r * 0.18, Math.sin(a) * r * 0.75], r * 0.2, '#7fdcb6')
    }
    rod([-r * 0.1, r * 2.05, 0], r * 0.05, r * 0.4, '#7fdcb6', [0, 0, 0.3])
    ball([-r * 0.2, r * 2.3, 0], r * 0.14, '#ffe08a')
    face(r * 1.02, r * 1.1, r * 0.32, r * 0.17)
    return parts
  },
  // 물고기: 동그란 복어 같은 몸, 하트 모양 꼬리, 동그란 지느러미
  fish(w) {
    const { parts, ball, face } = kit()
    const r = w * 0.36
    ball([0, r * 1.2, 0], r, '#ffb36b', [1.1, 1, 0.9])
    ball([r * 0.25, r * 0.85, 0], r * 0.7, '#ffe2bf', [1, 0.7, 0.85])
    for (const side of [-1, 1])
      ball(
        [-r * 1.25, r * 1.2 + side * r * 0.3, 0],
        r * 0.42,
        '#ff8f5a',
        [0.6, 1, 0.3],
        [0, 0, side * 0.6],
      )
    ball([-r * 0.1, r * 2.1, 0], r * 0.32, '#ff8f5a', [1.2, 0.8, 0.3])
    for (const side of [-1, 1])
      ball(
        [r * 0.1, r * 0.95, side * r * 0.9],
        r * 0.25,
        '#ff8f5a',
        [1.1, 0.6, 0.3],
        [side * 0.5, 0, 0],
      )
    face(r * 1.0, r * 1.35, r * 0.38, r * 0.2)
    return parts
  },
  // 양서류: 분홍 우파루파. 큰 머리 양옆의 아가미 깃, 짧은 다리와 납작한 꼬리
  amphibian(w) {
    const { parts, ball, face } = kit()
    const r = w * 0.3
    const pink = '#ffb8cc'
    ball([-r * 0.7, r * 0.75, 0], r * 0.8, pink, [1.3, 0.85, 0.9])
    ball([r * 0.55, r * 1.1, 0], r, pink, [1, 0.9, 1.05])
    ball([-r * 2, r * 0.8, 0], r * 0.55, '#ffa3bc', [1.5, 0.8, 0.3])
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        ball(
          [r * 0.2, r * (1.5 + i * 0.32), side * r * (1 + i * 0.05)],
          r * 0.22,
          '#ff7fa3',
          [0.5, 0.6, 1.5],
          [side * (0.4 - i * 0.3), 0, 0],
        )
      for (const x of [-1.2, 0])
        ball([x * r, r * 0.2, side * r * 0.65], r * 0.22, pink, [1, 0.9, 1])
    }
    face(r * 1.45, r * 1.2, r * 0.45, r * 0.17)
    return parts
  },
  // 파충류: 아기 공룡. 큰 머리, 동글한 몸, 등의 노란 뿔, 짧은 꼬리
  reptile(w) {
    const { parts, ball, cone, face } = kit()
    const r = w * 0.28
    const green = '#8fd27a'
    ball([-r * 0.3, r * 1.05, 0], r, green, [1.25, 1, 1])
    ball([-r * 0.2, r * 0.85, 0], r * 0.75, '#e6f5b8', [1.1, 0.9, 1.05])
    ball([r * 1.05, r * 1.85, 0], r * 0.85, green, [1.1, 1, 1])
    ball([r * 1.7, r * 1.6, 0], r * 0.45, '#e6f5b8', [0.8, 0.7, 1])
    cone([-r * 1.7, r * 0.75, 0], r * 0.5, r * 1.4, green, [0, 0, Math.PI / 2 + 0.3])
    for (let i = 0; i < 4; i++)
      cone(
        [r * (0.9 - i * 0.65), r * (2.65 - i * 0.35), 0],
        r * 0.2,
        r * 0.38,
        '#ffd36b',
        [0, 0, 0.25],
      )
    for (const x of [-0.9, 0.4])
      for (const side of [-1, 1])
        ball([x * r, r * 0.25, side * r * 0.7], r * 0.3, green, [1, 0.9, 1])
    face(r * 2.05, r * 2.1, r * 0.38, r * 0.17)
    return parts
  },
  // 포유류: 아기 여우. 큰 머리와 세모 귀, 흰 주둥이, 복슬한 꼬리
  mammal(w) {
    const { parts, ball, cone, face } = kit()
    const r = w * 0.3
    const orange = '#ffa560'
    ball([-r * 0.4, r * 0.85, 0], r * 0.85, orange, [1.15, 1, 1])
    ball([-r * 0.2, r * 0.7, 0], r * 0.55, '#fff1e0', [1, 0.9, 1.1])
    ball([r * 0.8, r * 1.75, 0], r * 0.9, orange)
    ball([r * 1.45, r * 1.5, 0], r * 0.42, '#fff1e0', [1, 0.75, 1.2])
    ball([r * 1.8, r * 1.58, 0], r * 0.1, INK)
    for (const side of [-1, 1]) {
      cone([r * 0.7, r * 2.75, side * r * 0.5], r * 0.32, r * 0.65, orange, [side * 0.25, 0, 0])
      cone([r * 0.76, r * 2.7, side * r * 0.5], r * 0.18, r * 0.4, '#fff1e0', [
        side * 0.25,
        0,
        0,
      ])
      for (const x of [-1, 0.2]) ball([x * r, r * 0.18, side * r * 0.5], r * 0.22, '#e0844a')
    }
    ball([-r * 1.5, r * 1.35, 0], r * 0.5, orange, [1.3, 0.85, 0.85], [0, 0, 0.8])
    ball([-r * 1.95, r * 1.8, 0], r * 0.28, '#fff1e0')
    face(r * 1.85, r * 2.05, r * 0.42, r * 0.17)
    return parts
  },
  // 유인원: 아기 원숭이. 밝은 주둥이, 큰 귀, 동그란 배와 짧은 팔다리
  ape(w) {
    const { parts, ball, face } = kit()
    const r = w * 0.27
    const brown = '#a8784e'
    const skin = '#ffd9b5'
    ball([0, r * 1.05, 0], r * 0.9, brown, [0.95, 1.05, 1])
    ball([r * 0.4, r * 1.0, 0], r * 0.55, skin, [0.8, 1, 1])
    ball([r * 0.1, r * 2.4, 0], r, brown)
    for (const side of [-1, 1]) {
      ball([0, r * 2.45, side * r * 1.05], r * 0.35, brown, [0.6, 1, 1])
      ball([r * 0.05, r * 2.45, side * r * 1.1], r * 0.2, skin, [0.6, 1, 1])
      ball(
        [r * 0.3, r * 1.2, side * r * 0.95],
        r * 0.26,
        brown,
        [1, 1.6, 1],
        [side * 0.4, 0, -0.3],
      )
      ball([r * 0.1, r * 0.2, side * r * 0.45], r * 0.28, brown)
    }
    ball([r * 0.8, r * 2.05, 0], r * 0.42, skin, [0.8, 0.65, 1.15])
    face(r * 1.2, r * 2.6, r * 0.36, r * 0.18)
    return parts
  },
  // 물풀: 동글동글한 잎이 위로 이어진 줄기 세 가닥
  kelp(w) {
    const { parts, ball } = kit()
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * w * 0.18
      const z = (i % 2) * w * 0.12
      for (let k = 0; k < 4 + i; k++)
        ball(
          [x + Math.sin(k) * w * 0.05, w * (0.12 + k * 0.2), z],
          w * (0.1 - k * 0.008),
          i % 2 ? '#5fcf8f' : '#7fe0a3',
          [0.7, 1.4, 0.7],
        )
    }
    return parts
  },
  // 산호: 끝이 동그란 분홍 가지
  coral(w) {
    const { parts, ball, rod } = kit()
    rod([0, w * 0.2, 0], w * 0.08, w * 0.4, '#ff9fb8')
    for (const [x, z, tilt] of [
      [0.14, 0, 0.6],
      [-0.12, 0.1, -0.5],
      [0, -0.14, 0.4],
    ] as const) {
      rod([x * w, w * 0.5, z * w], w * 0.06, w * 0.35, '#ffb3c6', [z * 3, 0, -tilt])
      ball([x * w * 2, w * 0.68, z * w * 2], w * 0.1, '#ffd6e0')
    }
    return parts
  },
}

/** 물풀과 산호처럼 헤엄치지 않고 제자리에서 흔들리는 것 */
const ROOTED = new Set<Kind>(['kelp', 'coral'])

/** 제자리에서 숨 쉬듯 통통 튀고 가끔 눈을 깜빡이는 생물. roam이 있으면 둘레를 천천히 맴돈다. */
export function CreatureBody({ item, still }: { item: Creature; still: boolean }) {
  const body = useRef<Group>(null)
  const parts = useMemo(() => PAINT[item.kind](item.size), [item.kind, item.size])
  const eyes = useRef<(Mesh | null)[]>([])
  // 여러 마리가 같은 박자로 움직이지 않게 자리로 박자를 어긋나게 한다.
  const phase = item.at[0] * 1.7 + item.at[1] * 0.9
  useFrame(({ clock }) => {
    const g = body.current
    if (!g || still) return
    const t = clock.elapsedTime + phase
    if (ROOTED.has(item.kind)) {
      g.rotation.z = Math.sin(t * 1.1) * 0.12
      g.rotation.x = Math.sin(t * 0.8) * 0.08
      return
    }
    // 통통 튀듯 오르내리며 살짝 눌렸다 늘어난다.
    const hop = Math.abs(Math.sin(t * 2.2))
    g.position.y = hop * 0.12 * item.size
    g.scale.set(1 + (1 - hop) * 0.06, 1 - (1 - hop) * 0.08, 1 + (1 - hop) * 0.06)
    g.rotation.z = Math.sin(t * 1.1) * 0.05
    if (item.roam > 0) {
      const a = t * 0.35
      g.position.x = Math.cos(a) * item.roam
      g.position.z = Math.sin(a) * item.roam
      // 맴도는 방향을 바라본다.
      g.rotation.y = -a - Math.PI / 2
    }
    // 4초에 한 번 눈을 깜빡인다.
    const open = t % 4 < 0.14 ? 0.12 : 1
    eyes.current.forEach((eye, i) => {
      const part = blinkers[i]!
      if (eye) eye.scale.y = (part.scale?.[1] ?? 1) * open
    })
  })
  const blinkers = parts.filter((part) => part.blink)
  let blink = 0
  return (
    <group ref={body}>
      {parts.map((part, i) => {
        const index = part.blink ? blink++ : -1
        return (
          <mesh
            key={i}
            ref={index >= 0 ? (mesh) => void (eyes.current[index] = mesh) : undefined}
            geometry={shapeOf(part)}
            position={part.at}
            rotation={part.turn ?? [0, 0, 0]}
            scale={part.scale ?? [1, 1, 1]}
            castShadow={!part.shine}
          >
            {part.shine ? (
              <meshBasicMaterial color={part.color} toneMapped={false} />
            ) : (
              <meshLambertMaterial color={part.color} />
            )}
          </mesh>
        )
      })}
    </group>
  )
}
