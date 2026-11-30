import type { At, Era } from '../schemas'
import {
  allItems,
  boxOf,
  distanceToPatch,
  distanceToSegment,
  fromScreen,
  hides,
} from './geometry'

export function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Spot = { x: number; z: number; size: number; turn: number; tone: number }

type Kind = {
  count: number
  size: [number, number]
  /** 크기에 곱해 차지하는 반지름을 구한다. */
  radius: number
  /** 크기에 곱해 시야를 가리는 높이를 구한다. 0이면 가리지 않는다고 본다. */
  tall: number
}

/**
 * 시대마다 항상 같은 숲을 만든다. 완성된 모습을 기준으로 길·물건·동선을 피하고,
 * 물건을 가리는 자리에는 큰 나무를 심지 않아서 나중에 생기는 건물과도 겹치지 않는다.
 */
export function scatter(era: Era) {
  const random = seeded(era.nature.seed)
  const items = allItems(era)
  const boxes = items.flatMap((item) => boxOf(item) ?? [])
  const routes = items.flatMap((item) =>
    item.type === 'actor' ? [item.stops.map((stop) => stop.at)] : [],
  )
  const views = [
    ...boxes.flatMap((box) => {
      const [x, z] = [(box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2]
      const height = box.maxY - box.minY
      return [0.15, 0.55, 0.9].map((part) => [x, box.minY + height * part, z] as const)
    }),
    ...routes.flat().map(([x, z]) => [x, 0.4, z] as const),
  ]
  const taken: { x: number; z: number; r: number }[] = []

  function blocked(point: At, r: number, height: number) {
    const [x, z] = point
    const near = r + 0.25
    if (taken.some((spot) => Math.hypot(spot.x - x, spot.z - z) < spot.r + r)) return true
    if (
      boxes.some(
        (b) => x > b.minX - near && x < b.maxX + near && z > b.minZ - near && z < b.maxZ + near,
      )
    )
      return true
    if (era.patches.some((patch) => distanceToPatch(point, patch) < r + 0.1)) return true
    if (
      routes.some((route) =>
        route.some((stop, i) => distanceToSegment(point, stop, route[i + 1] ?? stop) < r + 0.4),
      )
    )
      return true
    const crown = { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, minY: 0, maxY: height }
    return height > 0 && views.some((view) => hides(crown, view))
  }

  function place({ count, size: [min, max], radius, tall }: Kind) {
    const spots: Spot[] = []
    for (let tries = 0; spots.length < count && tries < count * 24; tries++) {
      const point = fromScreen([(random() - 0.5) * 44, (random() - 0.5) * 58])
      const size = min + random() * (max - min)
      const r = size * radius
      if (blocked(point, r, size * tall)) continue
      taken.push({ x: point[0], z: point[1], r })
      spots.push({
        x: point[0],
        z: point[1],
        size,
        turn: random() * Math.PI * 2,
        tone: random(),
      })
    }
    return spots
  }

  const { round, pine, rocks, bushes, tufts } = era.nature
  return {
    round: place({ count: round, size: [1.9, 3.1], radius: 0.38, tall: 1 }),
    pine: place({ count: pine, size: [2.2, 3.7], radius: 0.27, tall: 1 }),
    rocks: place({ count: rocks, size: [0.5, 1.5], radius: 0.5, tall: 0.5 }),
    bushes: place({ count: bushes, size: [0.5, 0.95], radius: 0.42, tall: 0 }),
    tufts: place({ count: tufts, size: [0.3, 0.55], radius: 0.3, tall: 0 }),
  }
}
