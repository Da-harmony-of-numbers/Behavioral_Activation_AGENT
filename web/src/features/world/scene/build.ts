import type { Group } from 'three'
import type { Item } from '../schemas'

/**
 * 새로 생기는 것마다 어떻게 지어지는지 정하는 곳.
 *
 * 연출을 바꾸려면 아래 BUILD_RULES의 한 줄만 고치면 된다. 위에서부터 처음 맞는 규칙을 쓴다.
 * 규칙의 왼쪽은 물건의 이름표(buildKey)이고 *는 아무 글자나 뜻한다.
 *   house, hut, windmill …           구조물 종류
 *   model:<모델 경로>                 Kenney 모델 (예: model:city-kit-commercial/building-skyscraper-a)
 *   stack:<맨 아래 모델>, block:<모델>  쌓은 모델
 *   part:<부품>                       우주선 부품 (예: part:engine)
 *   monument:<종류>                   시대를 대표하는 건축물 (예: monument:cathedral)
 * 새 연출은 BUILDS에 하나 더하면 된다.
 */
export const BUILD_RULES: [pattern: string, style: BuildStyle][] = [
  // 사람·동물·탈것, 하늘의 빛
  ['actor', 'pop'],
  ['vehicle', 'pop'],
  ['glow', 'fade'],
  ['sparkles', 'fade'],
  ['motes', 'fade'],
  ['comet', 'fade'],
  ['landmark', 'fade'],
  ['orb', 'warp'],
  // 땅 위의 구조물
  ['house', 'raise'],
  ['hut', 'raise'],
  ['windmill', 'spin-up'],
  ['well', 'floors'],
  ['dome', 'inflate'],
  ['field', 'unroll'],
  ['crops', 'sprout'],
  ['hay', 'sprout'],
  ['fence', 'unroll'],
  ['lamp', 'sprout'],
  ['fire', 'pop'],
  // 튜토리얼의 생물: 빛기둥 속에서 새 모습으로 진화한다. 물풀과 산호는 자라난다.
  ['creature:kelp', 'sprout'],
  ['creature:coral', 'sprout'],
  ['creature:*', 'materialize'],
  // 시대를 대표하는 건축물
  ['monument:dolmen', 'drop'],
  ['monument:stonecircle', 'raise'],
  ['monument:totem', 'floors'],
  ['monument:scarecrow', 'sprout'],
  ['monument:cathedral', 'raise'],
  ['monument:factory', 'raise'],
  ['monument:ferris', 'spin-up'],
  ['monument:turbine', 'spin-up'],
  ['monument:telescope', 'spin-up'],
  ['monument:reactor', 'inflate'],
  ['monument:coolingtower', 'inflate'],
  ['monument:atomium', 'materialize'],
  ['monument:*', 'floors'],
  // 모델
  ['model:*skyscraper*', 'floors'],
  ['model:*chimney*', 'floors'],
  ['model:*tower*', 'floors'],
  ['model:*/building-*', 'raise'],
  ['model:*tank*', 'inflate'],
  ['model:*parasol*', 'unroll'],
  ['model:*flag*', 'sprout'],
  ['model:survival-kit/structure-canvas', 'unroll'],
  ['model:survival-kit/tree-log', 'sprout'],
  ['model:space-kit/rocket*', 'floors'],
  ['model:space-kit/*', 'dock'],
  ['stack:*', 'floors'],
  ['block:*', 'floors'],
  // 우주선 부품
  ['part:engine', 'ignite'],
  ['part:solar', 'unroll'],
  ['part:radiator', 'unroll'],
  ['part:sail', 'unroll'],
  ['part:dish', 'spin-up'],
  ['part:ring', 'spin-up'],
  ['part:halo', 'spin-up'],
  ['part:wheel', 'spin-up'],
  ['part:tank', 'inflate'],
  ['part:crystal', 'materialize'],
  ['part:spire', 'materialize'],
  ['part:*', 'dock'],
  // 나머지는 떨어져서 자리를 잡는다.
  ['*', 'drop'],
]

export type BuildStyle =
  | 'raise'
  | 'floors'
  | 'sprout'
  | 'unroll'
  | 'inflate'
  | 'spin-up'
  | 'drop'
  | 'dock'
  | 'ignite'
  | 'materialize'
  | 'warp'
  | 'pop'
  | 'fade'

/** 연출 중에 터지는 효과. at은 연출 시간 중 0~1 시점이다. */
export type BuildEffect =
  | { kind: 'dust'; at: number } // 흰 먼지 고리와 금빛 반짝임
  | { kind: 'sparks'; at: number } // 시대 불빛 색의 반짝임(용접 불꽃, 빛)
  | { kind: 'flash'; at: number } // 주황 불꽃
  | { kind: 'scaffold'; until: number } // 처음부터 until까지 서 있는 비계
  | { kind: 'beam'; until: number } // 처음부터 until까지 내리비치는 빛기둥

type Pose = (g: Group, t: number, shape: Shape) => void
/** 연출에 쓰는 물건의 크기 */
export type Shape = { height: number; width: number }

export type Build = {
  seconds: number
  enter: Pose
  /** 없으면 enter를 거꾸로 재생한다. */
  leave?: Pose
  effects: BuildEffect[]
}

const clamp = (t: number) => Math.min(1, Math.max(0, t))
const easeOut = (t: number) => 1 - (1 - t) ** 3
const easeIn = (t: number) => t ** 3
/** 살짝 넘쳤다가 제자리를 찾는다. */
const back = (t: number) => {
  const c = 1.7
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
}
/** 고무줄처럼 출렁이다 멈춘다. */
const elastic = (t: number) =>
  t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1
/** 떨어져서 두어 번 튀고 멈춘다. 처음 닿는 때는 t = 1 / 2.75다. */
function bounce(t: number) {
  const [n, d] = [7.5625, 2.75]
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t - 1.5 / d) ** 2 + 0.75
  if (t < 2.5 / d) return n * (t - 2.25 / d) ** 2 + 0.9375
  return n * (t - 2.625 / d) ** 2 + 0.984375
}
const LANDS = 1 / 2.75
const tiny = (v: number) => Math.max(0.001, v)

/** 연출마다 움직임과 효과. 시간은 초, 효과의 at·until은 연출 시간에 대한 비율이다. */
export const BUILDS: Record<BuildStyle, Build> = {
  // 비계가 서고, 벽이 아래부터 올라가고, 다 오르면 살짝 눌렸다 펴지며 먼지가 인다.
  raise: {
    seconds: 1.4,
    enter(g, t) {
      const up = clamp(t / 0.75)
      g.scale.y = tiny(back(up))
      const settle = t > 0.75 ? Math.sin(((t - 0.75) / 0.25) * Math.PI) * 0.06 : 0
      g.scale.x = g.scale.z = 1 + settle
    },
    effects: [
      { kind: 'scaffold', until: 0.85 },
      { kind: 'dust', at: 0.78 },
    ],
  },
  // 층이 하나씩 쌓여 올라간다. 층마다 살짝 튄다.
  floors: {
    seconds: 1.6,
    enter(g, t, { height }) {
      const count = Math.min(8, Math.max(3, Math.round(height / 0.7)))
      const step = Math.min(count, t * count)
      const done = Math.floor(step)
      const rise = done >= count ? 0 : back(step - done)
      g.scale.y = tiny(Math.min(1.02, (done + rise) / count))
    },
    effects: [
      { kind: 'scaffold', until: 0.95 },
      { kind: 'dust', at: 0.92 },
    ],
  },
  // 땅에서 싹이 트듯 위로 쑥 자라며 흔들린다.
  sprout: {
    seconds: 1.1,
    enter(g, t) {
      g.scale.y = tiny(elastic(t))
      g.scale.x = g.scale.z = tiny(0.3 + 0.7 * easeOut(t))
      g.rotation.z = Math.sin(t * Math.PI * 3) * (1 - t) * 0.14
    },
    effects: [{ kind: 'sparks', at: 0.35 }],
  },
  // 한쪽으로 길게 펼친 뒤 옆으로 넓힌다(울타리, 밭, 전지판, 돛).
  unroll: {
    seconds: 1.2,
    enter(g, t) {
      g.scale.x = tiny(easeOut(clamp(t / 0.6)))
      g.scale.z = tiny(back(clamp((t - 0.35) / 0.65)))
      g.scale.y = tiny(clamp(t / 0.2))
    },
    effects: [{ kind: 'sparks', at: 0.7 }],
  },
  // 풍선처럼 부풀다가 출렁이며 자리를 잡는다.
  inflate: {
    seconds: 1.3,
    enter(g, t) {
      const base = back(clamp(t / 0.6))
      const wobble = Math.sin(t * Math.PI * 5) * (1 - t) * 0.16
      g.scale.set(
        tiny(base * (1 + wobble)),
        tiny(base * (1 - wobble)),
        tiny(base * (1 + wobble)),
      )
    },
    effects: [{ kind: 'sparks', at: 0.5 }],
  },
  // 위에서 내려오며 빠르게 돌다가 천천히 멈춘다(풍차, 안테나, 고리).
  'spin-up': {
    seconds: 1.5,
    enter(g, t) {
      const e = easeOut(t)
      g.position.y = (1 - e) * 1.6
      g.rotation.y = (1 - e) * Math.PI * 3
      g.scale.setScalar(tiny(back(clamp(t / 0.5))))
    },
    effects: [{ kind: 'sparks', at: 0.6 }],
  },
  // 떨어져서 튀고, 닿는 순간 찌그러졌다 펴지며 먼지가 인다.
  drop: {
    seconds: 0.8,
    enter(g, t) {
      g.position.y = (1 - bounce(t)) * 3.2
      const squash = t > LANDS ? Math.sin(clamp((t - LANDS) / 0.45) * Math.PI) * 0.16 : 0
      g.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5)
    },
    // 거꾸로 튀어 오르면 어색하므로 움츠렸다가 위로 빠져나간다.
    leave(g, t) {
      const ready = clamp(t / 0.25)
      const go = clamp((t - 0.25) / 0.75)
      const squash = Math.sin(ready * Math.PI) * 0.14
      g.position.y = easeIn(go) * 3
      const shrink = tiny(1 - easeIn(go))
      g.scale.set(
        (1 + squash * 0.5) * shrink,
        (1 - squash) * (1 + go * 0.3) * shrink,
        (1 + squash * 0.5) * shrink,
      )
    },
    effects: [{ kind: 'dust', at: LANDS }],
  },
  // 옆에서 미끄러져 와 끼워지고, 맞물리는 순간 용접 불꽃이 튄다.
  dock: {
    seconds: 1.2,
    enter(g, t, { width }) {
      const e = easeOut(clamp(t / 0.8))
      const reach = 2 + width
      g.position.x = (1 - e) * reach
      g.position.y = (1 - e) * 1.4
      g.rotation.y = (1 - e) * 0.8
      g.scale.setScalar(tiny(clamp(t / 0.25)))
      // 맞물릴 때 덜컥
      if (t > 0.8) g.position.y = -Math.sin(((t - 0.8) / 0.2) * Math.PI) * 0.06
    },
    effects: [{ kind: 'sparks', at: 0.8 }],
  },
  // 끼워진 뒤 시동이 걸리며 불꽃이 확 터진다.
  ignite: {
    seconds: 1.5,
    enter(g, t, shape) {
      BUILDS.dock.enter(g, clamp(t / 0.8), shape)
      const kick = t > 0.82 ? Math.sin(((t - 0.82) / 0.18) * Math.PI) * 0.05 : 0
      g.position.x += kick
    },
    effects: [
      { kind: 'sparks', at: 0.64 },
      { kind: 'flash', at: 0.82 },
    ],
  },
  // 내리비치는 빛기둥 속에서 가는 선이 먼저 그어지고, 부풀어 형체가 된다.
  materialize: {
    seconds: 1.6,
    enter(g, t) {
      g.scale.y = tiny(easeOut(clamp(t / 0.35)))
      const fill = clamp((t - 0.3) / 0.7)
      g.scale.x = g.scale.z = tiny(0.04 + 0.96 * back(fill))
      g.position.y = Math.sin(t * Math.PI) * 0.15
    },
    effects: [
      { kind: 'beam', until: 0.9 },
      { kind: 'sparks', at: 0.65 },
    ],
  },
  // 빛과 함께 위에서 돌며 내려와 자리를 잡는다.
  warp: {
    seconds: 1.1,
    enter(g, t) {
      const e = easeOut(t)
      g.position.y = (1 - e) * 2.4
      g.rotation.y = (1 - e) * 1.4
      g.scale.setScalar(tiny(back(t)))
    },
    effects: [{ kind: 'sparks', at: 0.55 }],
  },
  // 제자리에서 살짝 커졌다가 자리를 찾는다.
  pop: {
    seconds: 0.7,
    enter(g, t) {
      g.scale.setScalar(tiny(back(t)))
    },
    effects: [],
  },
  // 스스로 밝아진다. 다시 생길 때만 pop처럼 커진다.
  fade: {
    seconds: 0.7,
    enter(g, t) {
      g.scale.setScalar(tiny(back(t)))
    },
    effects: [],
  },
}

/** 규칙에 맞춰 볼 물건의 이름표 */
export function buildKey(item: Item) {
  switch (item.type) {
    case 'model':
      return `model:${item.model}`
    case 'stack':
      return `stack:${item.models[0]}`
    case 'block':
      return `block:${item.models[0]}`
    case 'part':
      return `part:${item.part}`
    case 'monument':
      return `monument:${item.kind}`
    case 'creature':
      return `creature:${item.kind}`
    default:
      return item.type
  }
}

const patterns = BUILD_RULES.map(
  ([pattern, style]) =>
    [
      new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\/]/g, '\\$&').replace(/\*/g, '.*')}$`),
      style,
    ] as const,
)

/** 이 물건이 지어지는 방식 */
export function buildOf(item: Item): BuildStyle {
  const key = buildKey(item)
  return patterns.find(([pattern]) => pattern.test(key))?.[1] ?? 'drop'
}
