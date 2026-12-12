import type { At, Era, Item, ItemOf, Patch, MonumentKind } from '../schemas'

/** 카메라가 있는 방향. 항상 원점을 본다. */
export const CAMERA = [30, 33, 30] as const
export const FLOOR_HEIGHT = 1.15
/** 초가지붕이 벽 밖으로 나온 길이 (양쪽 합) */
export const THATCH_EAVES = 0.6
export const FENCE_THICKNESS = 0.12

export type Box = {
  minX: number
  maxX: number
  minY: number
  maxY: number
  minZ: number
  maxZ: number
}
/** 모델 원본의 [x, y, z] 크기 */
export type Measure = (model: string) => [number, number, number]

// 브라우저에서 숲을 배치할 때는 모델을 읽기 전이라 정육면체로 넉넉하게 잡는다.
const roughly: Measure = () => [1, 1, 1]

function boxAt([x, z]: At, w: number, h: number, d: number, bottom = 0): Box {
  return {
    minX: x - w / 2,
    maxX: x + w / 2,
    minY: bottom,
    maxY: bottom + h,
    minZ: z - d / 2,
    maxZ: z + d / 2,
  }
}

/** 돌린 물체를 모두 감싸는 축 방향 크기 */
function rotated(w: number, d: number, degrees: number): [number, number] {
  const a = (degrees * Math.PI) / 180
  const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))]
  return [w * c + d * s, w * s + d * c]
}

/** 자리를 차지하는 물체의 상자. 움직이는 것은 따로 검사하므로 null이다. */
export function boxOf(item: Item, measure: Measure = roughly): Box | null {
  switch (item.type) {
    case 'actor':
    case 'vehicle':
    // 빛과 입자는 자리를 차지하지 않는다.
    case 'glow':
    case 'sparkles':
    case 'motes':
    case 'comet':
    case 'landmark':
      return null
    case 'orb':
      return boxAt(
        item.at,
        item.size * (item.ring ? 1.8 : 1),
        item.size,
        item.size * (item.ring ? 1.8 : 1),
        item.lift,
      )
    case 'model': {
      const [x, y, z] = measure(item.model)
      const scale = item.size / Math.max(x, y, z)
      const [w, d] = rotated(x * scale, z * scale, item.face)
      return boxAt(item.at, w, y * scale, d, item.lift)
    }
    case 'stack': {
      const parts = item.models.map(measure)
      const scale = item.size / parts.reduce((sum, part) => sum + part[1], 0)
      const [w, d] = rotated(
        Math.max(...parts.map((part) => part[0])) * scale,
        Math.max(...parts.map((part) => part[2])) * scale,
        item.face,
      )
      return boxAt(item.at, w, item.size, d)
    }
    case 'block': {
      const parts = item.models.map(measure)
      const [w, d] = rotated(
        Math.max(...parts.map((part) => part[0])) * item.unit,
        Math.max(...parts.map((part) => part[2])) * item.unit,
        item.face,
      )
      const height = parts.reduce((y, part) => y + part[1], 0) * item.unit
      return boxAt(item.at, w, height, d, item.lift)
    }
    case 'house': {
      const walls = 0.12 + item.floors * FLOOR_HEIGHT
      const top = item.roof === 'flat' ? 0.25 : 1.15
      const eaves = item.roof === 'thatch' ? THATCH_EAVES : 0.3
      return boxAt(item.at, item.size[0] + eaves, walls + top, item.size[1] + eaves)
    }
    case 'hut':
      return boxAt(item.at, item.size * 1.12, item.size, item.size * 1.12)
    case 'field':
      return boxAt(item.at, item.size[0], 0.2, item.size[1])
    case 'crops':
      return boxAt(item.at, item.size[0], 0.7, item.size[1])
    case 'windmill':
      // 돌아가는 날개까지 넣어야 옆 건물을 뚫지 않는다.
      return boxAt(item.at, item.size * 0.94, item.size * 1.04, item.size * 0.6)
    case 'well':
      return boxAt(item.at, item.size, item.size * 1.3, item.size)
    case 'hay':
      return boxAt(item.at, item.size, item.size * 0.95, item.size)
    case 'fence':
      return item.axis === 'x'
        ? boxAt(item.at, item.length, 0.6, FENCE_THICKNESS)
        : boxAt(item.at, FENCE_THICKNESS, 0.6, item.length)
    case 'dome':
      return boxAt(item.at, item.size * 1.15, item.size * 0.62, item.size * 1.15)
    case 'lamp':
      return boxAt(item.at, 0.3, 2, 0.3)
    case 'part': {
      const [length, height, width, bottom] = partShape(item)
      const [w, d] = rotated(length, width, item.face)
      return boxAt(item.at, w, height, d, item.lift + bottom)
    }
    case 'creature':
      // 둘레의 나무와 풀이 생물을 가리지 않게 자리를 비워 둔다.
      return boxAt(
        item.at,
        item.size * 1.3 + item.roam * 2,
        item.size,
        item.size * 1.3 + item.roam * 2,
        item.lift,
      )
    case 'monument': {
      // 돌아가는 바퀴와 날개까지 넣은 크기
      const [w, h, d] = MONUMENT_SHAPE[item.kind].map((k) => k * item.size)
      const [x, z] = rotated(w!, d!, item.face)
      return boxAt(item.at, x, h!, z)
    }
    case 'fire':
      return boxAt(item.at, item.size * 0.6, item.size, item.size * 0.6)
    case 'tree':
      return boxAt(item.at, item.size * 0.66, item.size, item.size * 0.66)
  }
}

/**
 * 대표 건축물의 [x 방향 폭, 높이, z 방향 폭]을 size에 대한 비율로 적는다. 돌리기 전 모양이다.
 * 모양을 바꾸면 이 표도 함께 맞춰야 배치 검사가 겹침을 찾는다.
 */
export const MONUMENT_SHAPE: Record<MonumentKind, [number, number, number]> = {
  dolmen: [1, 0.62, 0.72],
  stonecircle: [1, 0.6, 1],
  totem: [1.8, 3.4, 1],
  silo: [1, 2.35, 1],
  scarecrow: [1.2, 1.9, 0.4],
  ziggurat: [1, 1, 1],
  keep: [1.1, 2, 1.1],
  cathedral: [1, 1.8, 0.95],
  clocktower: [1.1, 3.4, 1.1],
  irontower: [1, 3.3, 1],
  ferris: [0.5, 1.16, 1.06],
  factory: [1, 1.3, 0.72],
  radiotower: [0.7, 3.7, 0.7],
  turbine: [0.4, 2.95, 1.9],
  coolingtower: [1, 1.3, 1],
  reactor: [1, 1.1, 1],
  atomium: [1, 1.5, 1],
  pylon: [1, 2.5, 0.5],
  telescope: [1, 1.15, 1],
  controltower: [0.8, 2.4, 0.8],
}

/** 정거장 부품을 잇는 통로·트러스의 중심 높이. 모듈 높이의 가운데쯤이다. */
export const PART_MID = 0.55

/** 정거장 부품의 [x 방향 길이, 높이, z 방향 폭, 바닥 높이]. 돌리기 전 모양이다. */
export function partShape({ part, length, size, hatch }: ItemOf<'part'>) {
  const at = (h: number) => PART_MID - h / 2
  switch (part) {
    case 'pod':
      return [size, size * 0.72 + (hatch ? 0.18 : 0), size, 0] as const
    case 'tube':
    case 'truss':
      return [length, 0.5, 0.5, at(0.5)] as const
    case 'solar':
      return [length, 0.1, size, at(0.1)] as const
    case 'radiator':
      return [length, 0.14, size, at(0.14)] as const
    case 'cargo':
      return [length, size * 0.8, size * 0.8, at(size * 0.8)] as const
    case 'capsule':
      return [length, size * 0.6, size * 0.6, at(size * 0.6)] as const
    case 'engine':
      return [length, size * 0.7, size * 0.7, at(size * 0.7)] as const
    case 'dish':
      return [size, size, size, PART_MID] as const
    case 'hull':
    case 'bow':
      return [length, size * 0.45, size, at(size * 0.45)] as const
    case 'bridge':
      return [size, size * 1.45, size * 0.8, 0] as const
    case 'turret':
      return [size * 1.3, size * 0.45, size, 0] as const
    case 'fin':
      return [length, size, 0.12, 0] as const
    case 'ring':
      return [0.2, size, size, at(size)] as const
    case 'tank':
    case 'crystal':
      return [part === 'tank' ? size : length, size, size, at(size)] as const
    case 'leg':
      // 몸통 높이에서 바깥 아래로 뻗은 다리와 발판
      return [length, 0.8, 0.4, PART_MID - 0.72] as const
    case 'sail':
      return [length, 0.08, size, at(0.08)] as const
    case 'wheel':
      return [size, 0.42, size, at(0.42)] as const
    case 'halo':
      return [size, 0.14, size, at(0.14)] as const
    case 'spire':
      // length가 높이다. 얹을 곳 위에 선다.
      return [size * 0.5, length, size * 0.5, 0] as const
  }
}

/** 두 상자가 바닥에서 떨어진 거리. 겹치면 음수다. */
export const gapBetween = (a: Box, b: Box) =>
  Math.max(
    Math.max(a.minX, b.minX) - Math.min(a.maxX, b.maxX),
    Math.max(a.minZ, b.minZ) - Math.min(a.maxZ, b.maxZ),
  )

/** 점에서 카메라 쪽으로 선을 그었을 때 상자가 가로막는가 */
export function hides(box: Box, [x, y, z]: readonly [number, number, number]) {
  let near = 0.05
  let far = Infinity
  for (const [origin, direction, min, max] of [
    [x, CAMERA[0], box.minX, box.maxX],
    [y, CAMERA[1], box.minY, box.maxY],
    [z, CAMERA[2], box.minZ, box.maxZ],
  ] as const) {
    near = Math.max(near, (min - origin) / direction)
    far = Math.min(far, (max - origin) / direction)
  }
  return near < far
}

export function distanceToSegment([px, pz]: At, [ax, az]: At, [bx, bz]: At) {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.min(
    1,
    Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)),
  )
  return Math.hypot(px - ax - dx * t, pz - az - dz * t)
}

/** 휘어진 길의 점을 부드럽게 잇는다 (Catmull-Rom). */
export function smooth(points: At[], steps = 8): At[] {
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))]!
  const result: At[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let step = 0; step < steps; step++) {
      const t = step / steps
      const mix = (k: 0 | 1) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
      result.push([mix(0), mix(1)])
    }
  }
  result.push(at(points.length - 1))
  return result
}

/** 점이 바닥 면에서 떨어진 거리. 안에 있으면 0 이하다. */
export function distanceToPatch([x, z]: At, patch: Patch) {
  switch (patch.shape) {
    case 'rect':
      return Math.max(
        Math.abs(x - patch.at[0]) - patch.size[0] / 2,
        Math.abs(z - patch.at[1]) - patch.size[1] / 2,
      )
    case 'disc':
      return Math.hypot(x - patch.at[0], z - patch.at[1]) - patch.radius
    case 'rail':
      return Math.abs((patch.axis === 'z' ? x : z) - patch.offset) - patch.gauge * 0.75
    case 'ribbon': {
      const line = smooth(patch.points)
      let nearest = Infinity
      for (let i = 0; i < line.length - 1; i++)
        nearest = Math.min(nearest, distanceToSegment([x, z], line[i]!, line[i + 1]!))
      return nearest - patch.width / 2
    }
  }
}

export const allItems = (era: Era) => [
  ...era.base,
  ...era.upgrades.flatMap((upgrade) => upgrade.items),
]

/** 화면 기준 좌표 [가로, 깊이]. 가로는 오른쪽, 깊이는 화면 위쪽이 +다. */
export const toScreen = ([x, z]: At): [number, number] => [
  (x - z) * Math.SQRT1_2,
  -(x + z) * Math.SQRT1_2,
]
export const fromScreen = ([across, depth]: At): At => [
  (across - depth) * Math.SQRT1_2,
  (-across - depth) * Math.SQRT1_2,
]
