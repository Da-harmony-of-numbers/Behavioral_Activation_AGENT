import type { At, EraInput, ItemOf } from '../schemas'

/**
 * 궤도 정거장부터 우주 끝까지의 시대가 함께 쓰는 부품과 배경.
 * 크림색 팔각 모듈, 세이지색 통로, 회색 트러스, 푸른 전지판으로 이루어진 단순한 정거장·우주선이
 * 짙은 남색 밤하늘에 떠 있다. 하늘에는 작은 네모 별이 드문드문 있고, 왼쪽 위에 행성이 걸려 있다.
 * 모든 부품은 바닥에서 LIFT만큼 떠서 그림자를 드리우고, 다음 시대로 떠날 때 함께 날아오른다.
 */
const LIFT = 0.9
/** 통로·트러스가 모듈과 맞물리는 높이 (scene/geometry의 PART_MID와 같다) */
const MID = 0.55
type Kind = ItemOf<'part'>['part']

const piece = (part: Kind, at: At, extra: Record<string, unknown> = {}) => ({
  type: 'part' as const,
  part,
  at,
  lift: LIFT,
  launch: 'body' as const,
  ...extra,
})

/** 끝점 두 개 사이를 잇는 통로나 트러스. 두 점은 x나 z 중 하나가 같아야 한다. */
const span = (part: 'tube' | 'truss', [ax, az]: At, [bx, bz]: At) =>
  piece(part, [(ax + bx) / 2, (az + bz) / 2], {
    length: Math.hypot(bx - ax, bz - az),
    face: ax === bx ? 90 : 0,
  })

export const p = {
  /** 거주 모듈. hatch가 있으면 지붕에 해치가 있다. on은 아래 모듈 몸체의 높이다(얹을 때). */
  pod: (
    at: At,
    { size = 1.5, hatch = false, on = 0 }: { size?: number; hatch?: boolean; on?: number } = {},
  ) => piece('pod', at, { size, hatch, lift: LIFT + on }),
  /** 가운데 큰 모듈 */
  hub: (at: At) => piece('pod', at, { size: 1.9, hatch: true }),
  tube: (a: At, b: At) => span('tube', a, b),
  truss: (a: At, b: At) => span('truss', a, b),
  /** 전지판. 기본은 x축을 따라 길다. */
  solar: (at: At, length: number, width = 1.3, face = 0) =>
    piece('solar', at, { length, size: width, face }),
  radiator: (at: At, length: number, width = 1.2, face = 0) =>
    piece('radiator', at, { length, size: width, face }),
  cargo: (at: At, length = 1.1, face = 0) => piece('cargo', at, { length, size: 1, face }),
  /** 캡슐. face가 0이면 머리가 +x, 90이면 -z를 향한다. */
  capsule: (at: At, face: number, length = 1.4) =>
    piece('capsule', at, { length, size: 1, face }),
  /** 엔진. face가 0이면 분사구가 -x, 90이면 +z를 향한다. main이면 떠날 때 불꽃을 뿜는다. */
  engine: (at: At, face: number, { size = 1.4, length = 1.6, main = false } = {}) =>
    piece('engine', at, { size, length, face, launch: main ? 'engine' : 'body' }),
  /** 모듈 지붕 위의 안테나. top은 아래 모듈의 지붕 높이다. */
  dish: (at: At, top: number) => piece('dish', at, { size: 0.8, lift: LIFT + top - MID }),
  /** 두 끝점 사이의 계단진 선체. on이 있으면 그 폭의 선체 위에 얹은 윗갑판이다. */
  hull: ([ax, az]: At, [bx, bz]: At, size: number, on?: number) =>
    piece('hull', [(ax + bx) / 2, (az + bz) / 2], {
      length: Math.hypot(bx - ax, bz - az),
      size,
      face: ax === bx ? 90 : 0,
      lift: LIFT + (on ? on * 0.225 + size * 0.225 : 0),
    }),
  /** 뾰족한 뱃머리. face가 0이면 +x, 90이면 -z를 향한다. */
  bow: (at: At, length: number, size: number, face = 90) =>
    piece('bow', at, { length, size, face }),
  /** 함교 탑, 포탑, 세로 날개. top은 얹을 곳의 윗면 높이(떠 있는 높이 제외)다. */
  bridge: (at: At, top: number, size = 1.4) => piece('bridge', at, { size, lift: LIFT + top }),
  turret: (at: At, top: number, face = 90, size = 0.8) =>
    piece('turret', at, { size, face, lift: LIFT + top }),
  fin: (at: At, top: number, length = 1.6, height = 1, face = 90) =>
    piece('fin', at, { length, size: height, face, lift: LIFT + top }),
  /** 선체를 감싸는 빛나는 고리. face 90이면 z축을 따라 놓인 선체를 감싼다. */
  ring: (at: At, size: number, face = 90) => piece('ring', at, { size, face }),
  /** 둥근 연료 탱크. on은 아래 것의 윗면 높이다(얹을 때). */
  tank: (at: At, size = 1.2, on = 0) => piece('tank', at, { size, lift: LIFT + on }),
  /** 착륙 다리. face 방향(0이면 +x)으로 뻗어 내려간다. */
  leg: (at: At, length: number, face: number) => piece('leg', at, { length, face }),
  /** 빛돛. 기본은 x축을 따라 길다. */
  sail: (at: At, length: number, width: number, face = 0) =>
    piece('sail', at, { length, size: width, face }),
  /** 양끝이 뾰족한 결정. face가 90이면 z축을 따라 놓인다. */
  crystal: (at: At, length: number, size: number, { face = 90, on = 0 } = {}) =>
    piece('crystal', at, { length, size, face, lift: LIFT + on }),
  /** 누워서 도는 거주 고리와 빛 고리. spin은 1초에 도는 각도다. */
  wheel: (at: At, size: number, spin = 12) => piece('wheel', at, { size, spin }),
  halo: (at: At, size: number, spin = 18) => piece('halo', at, { size, spin }),
  /** 빛 탑. top은 얹을 곳의 윗면 높이(떠 있는 높이 제외)다. */
  spire: (at: At, height: number, top: number, size = 1) =>
    piece('spire', at, { length: height, size, lift: LIFT + top }),
}

/** 결정 윗면의 높이 (떠 있는 높이 제외) */
export const crystalTop = (size: number) => MID + size / 2
/** 모듈 지붕 높이. 모듈 위에 얹을 때 쓴다. */
export const podTop = (size: number, hatch = false) => size * 0.72 + (hatch ? 0.18 : 0)

/** 선체 윗면의 높이 (떠 있는 높이 제외) */
export const hullTop = (size: number, on?: number) =>
  MID + size * 0.225 + (on ? on * 0.225 + size * 0.225 : 0)

/** 모듈 지붕 높이 (해치 포함) */
const roofOf = (size: number, hatch = false) => size * 0.72 + (hatch ? 0.18 : 0)

/**
 * 우주선의 뼈대. 앞(-z, 화면 오른쪽 위)에 캡슐과 큰 모듈이 있고, 트러스와 모듈이 번갈아 뒤로 이어져
 * 꼬리(+z)의 엔진에 닿는다. 각 시대는 이 뼈대에 옆 모듈·날개·팔을 붙여 그 시대의 모양을 만든다.
 */
export const SPINE = {
  capsule: p.capsule([0, -6.65], 90),
  hub: p.hub([0, -5]),
  truss1: p.truss([0, -4.05], [0, -1.85]),
  pod1: p.pod([0, -1.1], { hatch: true }),
  truss2: p.truss([0, -0.35], [0, 1.85]),
  pod2: p.pod([0, 2.6]),
  truss3: p.truss([0, 3.35], [0, 4.85]),
  engine: p.engine([0, 5.65], 90, { main: true }),
  /** 트러스 자리에 들어가는 장갑 선체와 캡슐 자리의 뱃머리 */
  hull1: p.hull([0, -4.05], [0, -1.85], 1.4),
  hull2: p.hull([0, -0.35], [0, 1.85], 1.4),
  hull3: p.hull([0, 3.35], [0, 4.85], 1.4),
  bow: p.bow([0, -6.85], 1.6, 1.6),
}

/** 시대마다 조금씩 장갑을 두르는 뼈대 */
export const spine = (style: 'truss' | 'mixed' | 'hull') => {
  const s = SPINE
  if (style === 'truss')
    return [s.capsule, s.hub, s.truss1, s.pod1, s.truss2, s.pod2, s.truss3, s.engine]
  if (style === 'mixed')
    return [s.capsule, s.hub, s.hull1, s.pod1, s.truss2, s.pod2, s.hull3, s.engine]
  return [s.bow, s.hub, s.hull1, s.pod1, s.hull2, s.pod2, s.hull3, s.engine]
}
type Side = -1 | 1

/** 뼈대 옆에 붙는 자리. side가 -1이면 왼쪽(화면 왼쪽 위), 1이면 오른쪽(화면 오른쪽 아래)이다. */
export const SLOT = {
  /** 첫 모듈 옆의 모듈과 통로 */
  pod1: (s: Side, hatch = false) => [
    p.tube([s * 0.75, -1.1], [s * 1.45, -1.1]),
    p.pod([s * 2.2, -1.1], { hatch }),
  ],
  /** 첫 옆 모듈 바깥의 날개나 방열판 */
  wing1: (s: Side, length = 3.2) => [p.solar([s * (2.95 + length / 2), -1.1], length)],
  radiator1: (s: Side) => [p.radiator([s * 4.15, -1.1], 2.4)],
  /** 둘째 모듈 옆의 화물이나 모듈 */
  cargo2: (s: Side) => [p.tube([s * 0.75, 2.6], [s * 1.05, 2.6]), p.cargo([s * 1.6, 2.6])],
  pod2: (s: Side) => [p.tube([s * 0.75, 2.6], [s * 1.45, 2.6]), p.pod([s * 2.2, 2.6])],
  /** 둘째 옆 것 바깥의 방열판이나 날개. from은 옆 것의 바깥 끝이다. */
  radiator2: (s: Side, from = 2.15) => [p.radiator([s * (from + 1.2), 2.6], 2.4)],
  wing2: (s: Side, from = 2.95) => [p.solar([s * (from + 1.5), 2.6], 3)],
  /** 앞쪽 큰 모듈 옆의 작은 전지판 */
  bow: () => [p.solar([-2.2, -5], 2.5, 1), p.solar([2.2, -5], 2.5, 1)],
  /** 가운데 트러스에서 옆으로 뻗은 팔과 그 끝의 모듈 */
  arm: (s: Side) => [p.truss([s * 0.25, 0.75], [s * 2.6, 0.75])],
  armPod: (s: Side, hatch = false) => [p.pod([s * 3.35, 0.75], { hatch })],
  armWing: (s: Side, length = 3) => [p.solar([s * (4.1 + length / 2), 0.75], length)],
  armRadiator: (s: Side) => [p.radiator([s * 5.1, 0.75], 2)],
  /** 꼬리 옆의 작은 엔진 */
  engine: (s: Side) => [
    p.tube([s * 0.25, 4.6], [s * 0.95, 4.6]),
    p.engine([s * 1.3, 5.45], 90, { size: 1, length: 1.2 }),
  ],
  /** 꼬리 바깥쪽 엔진 */
  outerEngine: (s: Side) => [
    p.tube([s * 1.65, 4.6], [s * 2.1, 4.6]),
    p.engine([s * 2.45, 5.45], 90, { size: 0.9, length: 1.1 }),
  ],
  /** 첫 옆 모듈에 붙어 앞을 보는 캡슐 */
  capsule: (s: Side) => [p.capsule([s * 2.2, -2.55], 90)],
  dishHub: () => [p.dish([0, -5], roofOf(1.9, true))],
  dishPod2: () => [p.dish([0, 2.6], roofOf(1.5))],
  /** 모듈 위에 얹은 관측 모듈 */
  topPod1: () => [p.pod([0, -1.1], { size: 1.1, on: roofOf(1.5, true) })],
  topPod2: () => [p.pod([0, 2.6], { size: 1.1, hatch: true, on: roofOf(1.5) })],
}

/** 우주 시대들이 함께 쓰는 색. 시대마다 하늘색과 행성 색만 바꾼다. */
export const spacePalette = (palette: Partial<EraInput['palette']>): EraInput['palette'] => ({
  ground: '#2c3b5b',
  groundShade: '#31415f',
  // 행성: water 테두리, plaza 바탕, path 무늬, bank 구름과 별
  water: '#4e6f9c',
  plaza: '#5d86b8',
  path: '#8fae6a',
  bank: '#ece6d6',
  road: '#2c3b5b',
  bed: '#2c3b5b',
  rail: '#9ba3b8',
  // 전지판
  marking: '#4d6694',
  foliage: ['#ece6d6', '#ece6d6'],
  // 화물 모듈
  trunk: '#d79a73',
  rock: ['#8b93a8'],
  // 모듈 몸체와 그늘면, 통로, 금속
  wall: '#f2e6d2',
  wallAccent: '#e4d3ba',
  roof: '#9aa2b6',
  trim: '#a3ad8c',
  glow: '#ffc84f',
  sun: '#fff5e6',
  sky: '#ffffff',
  shade: '#8a93ad',
  kit: { saturation: 0.85, tint: '#f2e6d2', amount: 0.1 },
  ...palette,
})

/** 왼쪽 위 화면 모서리에 걸쳐 보이는 행성의 중심 */
const CORNER: At = [-19.8, -7.1]
type Mark = [number, number, number]

/**
 * 왼쪽 위에 걸린 행성. 테두리(water) 위에 바탕(plaza)을 깔고, 무늬(path)와 구름(bank)을
 * 바탕 안쪽에 [중심에서의 x, z, 반지름]으로 얹는다.
 */
export function planet(radius: number, marks: Mark[], clouds: Mark[] = []) {
  const [cx, cz] = CORNER
  const disc = (surface: 'water' | 'plaza' | 'path' | 'bank', [x, z, r]: Mark) => ({
    shape: 'disc' as const,
    surface,
    at: [cx + x, cz + z] as At,
    radius: r,
  })
  return [
    disc('water', [0, 0, radius + 0.35]),
    disc('plaza', [0, 0, radius]),
    ...marks.map((mark) => disc('path', mark)),
    ...clouds.map((cloud) => disc('bank', cloud)),
  ]
}

/** 밤하늘에 드문드문 뜬 작은 네모 별. 행성 근처는 건너뛴다. */
export function starfield(seed: number, count = 60, skip = 12) {
  let state = seed >>> 0
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
  const stars = []
  while (stars.length < count) {
    const across = (random() - 0.5) * 15
    const depth = (random() - 0.5) * 40
    const at: At = [(across - depth) * Math.SQRT1_2, (-across - depth) * Math.SQRT1_2]
    if (Math.hypot(at[0] - CORNER[0], at[1] - CORNER[1]) < skip) continue
    const size = 0.09 + random() * 0.08
    stars.push({
      shape: 'rect' as const,
      surface: 'bank' as const,
      at,
      size: [size, size] as [number, number],
    })
  }
  return stars
}

type Upgrades = EraInput['upgrades']
type ItemIn = Upgrades[number]['items'][number]

/** 화면 기준 [가로, 깊이]를 월드 좌표로 바꾼다. 가로는 오른쪽, 깊이는 화면 위쪽이 +다. */
export const screen = (across: number, depth: number): At => [
  (across - depth) * Math.SQRT1_2,
  (-across - depth) * Math.SQRT1_2,
]

/** 시대마다 하늘을 물들이는 색 */
export type SkyTheme = {
  /** 성운 빛. 차례로 돌려 쓴다. */
  nebula: string[]
  star: string
  comet: string
  /** 떠오르는 작은 행성들의 색 */
  orbs: string[]
  ring: string
}

/** 몽환적인 밤하늘의 바탕: 겹겹이 숨 쉬는 성운, 반짝이는 별, 천천히 떠오르는 빛 입자 */
export function sky(theme: SkyTheme, seed: number): ItemIn[] {
  const n = theme.nebula
  return [
    { type: 'glow' as const, at: screen(3.5, 9), size: 18, color: n[0]!, strength: 0.32 },
    {
      type: 'glow' as const,
      at: screen(-4, -6),
      size: 16,
      color: n[1 % n.length]!,
      strength: 0.28,
    },
    {
      type: 'glow' as const,
      at: screen(5, -12),
      size: 12,
      color: n[2 % n.length]!,
      strength: 0.22,
    },
    {
      type: 'sparkles' as const,
      at: [0, 0] as At,
      radius: 15,
      count: 130,
      color: theme.star,
      size: 0.26,
      seed,
    },
    { type: 'motes' as const, at: [0, 0] as At, radius: 9, count: 36, color: theme.star, seed },
  ]
}

/** 작은 행성이 떠오르는 화면 가장자리. 우주선과 겹치지 않게 위아래 끝에 둔다. */
export const ORB_SPOTS: At[] = [
  screen(4.8, 11),
  screen(-4.9, -10),
  screen(4.9, -11.5),
  screen(1.6, 12.8),
  screen(2.6, -12.6),
  screen(-4.6, 7.8),
]

/**
 * 단계마다 하나씩 생기는 하늘의 변화. 별 무리가 켜지고, 성운이 피어나고, 혜성이 지나가고,
 * 작은 행성이 떠오른다. 뒤 단계일수록 크고 밝아져서 마지막 단계에는 하늘 전체가 빛난다.
 */
export function skyRewards(
  theme: SkyTheme,
  count: number,
  seed: number,
  { orbs: withOrbs = true }: { orbs?: boolean } = {},
): ItemIn[][] {
  let state = seed >>> 0
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
  const place = () => screen((random() - 0.5) * 10, (random() - 0.5) * 24)
  // 실제 행성을 띄우는 시대는 지어낸 작은 행성을 섞지 않는다.
  const kinds = withOrbs
    ? (['sparkles', 'glow', 'comet', 'orb', 'glow'] as const)
    : (['sparkles', 'glow', 'comet', 'glow'] as const)
  let orbs = 0
  return Array.from({ length: count }, (_, i) => {
    const r = count > 1 ? i / (count - 1) : 1
    const color = theme.nebula[i % theme.nebula.length]!
    if (i === count - 1)
      // 마지막 단계: 하늘 가득 번지는 빛과 별, 그리고 혜성
      return [
        { type: 'glow' as const, at: screen(0, 2), size: 22, color, strength: 0.5 },
        {
          type: 'sparkles' as const,
          at: screen(0, 1),
          radius: 7,
          count: 70,
          color: theme.star,
          size: 0.4,
          seed: seed + i,
        },
        comet(theme, random, 0),
      ]
    const kind = kinds[i % kinds.length]!
    if (kind === 'orb' && orbs < ORB_SPOTS.length)
      return [
        {
          type: 'orb' as const,
          at: ORB_SPOTS[orbs++]!,
          size: 0.6 + r * 0.7,
          color: theme.orbs[orbs % theme.orbs.length]!,
          ring: orbs % 2 ? theme.ring : undefined,
          lift: 1.6 + random() * 1.4,
        },
      ]
    if (kind === 'comet') return [comet(theme, random, random() * 8)]
    if (kind === 'sparkles')
      return [
        {
          type: 'sparkles' as const,
          at: place(),
          radius: 1.2 + r * 2.4,
          count: Math.round(12 + r * 30),
          color: theme.star,
          size: 0.26 + r * 0.2,
          seed: seed + i,
        },
      ]
    return [
      {
        type: 'glow' as const,
        at: place(),
        size: 5 + r * 9,
        color,
        strength: 0.25 + r * 0.25,
      },
    ]
  })
}

/** 화면 왼쪽 위에서 오른쪽 아래로 비스듬히 가로지르는 혜성 */
function comet(theme: SkyTheme, random: () => number, offset: number) {
  const depth = 4 + random() * 8
  return {
    type: 'comet' as const,
    from: screen(-8, depth),
    to: screen(8, depth - 7),
    lift: 3 + random() * 1.5,
    color: theme.comet,
    period: 8 + random() * 5,
    offset,
  }
}

/**
 * 여정에서 실제로 지나는 천체나 장소. step번째 단계에서 하늘에 나타나고, 지구에서 먼 순서로 놓는다.
 * 그 단계의 하늘 변화를 대신한다(마지막 단계는 마무리 빛도 함께 둔다).
 */
export type Sight = { step: number; name: string; distance: string; items: ItemIn[] }

/** 각 단계에 하늘의 변화를 하나씩 더한다. 실제 천체가 있는 단계는 그것을 보여준다. */
export function withSky(
  upgrades: Upgrades,
  rewards: ItemIn[][],
  sights: Sight[] = [],
): Upgrades {
  return upgrades.map((upgrade, i) => {
    const sight = sights.find((item) => item.step === i)
    const last = i === upgrades.length - 1
    const sky = sight
      ? [...sight.items, ...(last ? (rewards[i] ?? []) : [])]
      : (rewards[i] ?? [])
    return {
      ...upgrade,
      ...(sight && { sight: { name: sight.name, distance: sight.distance } }),
      items: [...upgrade.items, ...sky],
    }
  })
}

/** 하늘 멀리 보이는 천체 그림 */
export const landmark = (
  kind: ItemOf<'landmark'>['kind'],
  at: At,
  size: number,
  color: string,
  rest: { accent?: string; tilt?: number; strength?: number } = {},
) => ({ type: 'landmark' as const, kind, at, size, color, ...rest })

/** 떠서 도는 실제 행성이나 위성 */
export const world = (
  at: At,
  size: number,
  color: string,
  rest: { ring?: string; bands?: string; lift?: number } = {},
) => ({ type: 'orb' as const, at, size, color, lift: 2, ...rest })

/** 우주에는 나무·바위·풀을 심지 않는다. */
export const QUIET_NATURE = { round: 0, pine: 0, rocks: 0, bushes: 0, tufts: 0 }
