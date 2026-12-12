import type { Era, Item } from './schemas'
import {
  allItems,
  type Box,
  boxOf,
  distanceToPatch,
  FENCE_THICKNESS,
  gapBetween,
  hides,
  type Measure,
  toScreen,
} from './scene/geometry'

const label = (item: Item) => {
  const name = 'model' in item ? item.model : 'models' in item ? item.models[0] : item.type
  const at =
    'at' in item
      ? item.at
      : item.type === 'actor'
        ? item.stops[0]!.at
        : item.type === 'comet'
          ? item.from
          : item.lane.offset
  return `${name}(${at})`
}

const building = (item: Item) =>
  ['house', 'hut', 'windmill', 'well', 'dome', 'stack', 'block', 'monument'].includes(item.type)

/** 시대를 완성한 모습에서 겹침·관통·가려짐을 찾는다. 빈 배열이면 통과다. */
export function auditLayout(era: Era, measure: Measure) {
  const problems: string[] = []
  const items = allItems(era)
  const solids = items.flatMap((item) => {
    const box = boxOf(item, measure)
    return box && !('overlay' in item && item.overlay) ? [{ item, box }] : []
  })

  // 1. 물건끼리는 겹치지 않고, 건물 사이는 더 띄운다. 울타리끼리는 모서리 기둥을 함께 쓰고,
  //    같은 건물의 조각끼리는 파고들지 않는 선에서 맞닿을 수 있다.
  solids.forEach((a, i) => {
    for (const b of solids.slice(i + 1)) {
      const fences = a.item.type === 'fence' && b.item.type === 'fence'
      const buildings = building(a.item) && building(b.item)
      const joined =
        a.item.type === 'block' && b.item.type === 'block' && a.item.set === b.item.set
      const needed = joined ? -0.01 : fences ? -FENCE_THICKNESS - 0.001 : buildings ? 0.4 : 0.05
      const gap = gapBetween(a.box, b.box)
      if (gap < needed)
        problems.push(`겹침: ${label(a.item)} ↔ ${label(b.item)} 간격 ${gap.toFixed(2)}`)
    }
  })

  // 2. 길을 막거나 물에 잠기지 않는다.
  const closed = era.patches.filter(
    (patch) => patch.shape === 'rail' || ['road', 'bed', 'water'].includes(patch.surface),
  )
  for (const { item, box } of solids) {
    const points = corners(box)
    for (const patch of closed) {
      if (points.some((point) => distanceToPatch(point, patch) < 0))
        problems.push(
          `침범: ${label(item)} → ${patch.shape === 'rail' ? '선로' : patch.surface}`,
        )
    }
  }

  for (const item of items) {
    // 3. 사람과 동물은 물건·물·차도를 통과하지 않는다.
    if (item.type === 'actor') {
      item.stops.forEach((stop, i) => {
        const next = item.stops[i + 1] ?? stop
        for (let t = 0; t <= 1; t += 0.05) {
          const point: [number, number] = [
            stop.at[0] + (next.at[0] - stop.at[0]) * t,
            stop.at[1] + (next.at[1] - stop.at[1]) * t,
          ]
          const body = around(point, 0.2)
          const hit = solids.find(({ box }) => gapBetween(body, box) < 0)
          if (hit) {
            problems.push(
              `동선: ${label(item)} → ${label(hit.item)} 근처 (${point.map(round)})`,
            )
            break
          }
          if (closed.some((patch) => distanceToPatch(point, patch) < 0.1)) {
            problems.push(`동선: ${label(item)} → 물이나 차도 (${point.map(round)})`)
            break
          }
        }
      })
    }

    // 4. 탈것은 길 위로만 달리고 차로 폭 안에 아무것도 없어야 한다.
    if (item.type === 'vehicle') {
      const { axis, offset } = item.lane
      const half =
        Math.max(
          ...item.models.map((id) => {
            const [x, y, z] = measure(id)
            return (x * item.size) / Math.max(x, y, z)
          }),
        ) / 2
      const lane: Box =
        axis === 'z'
          ? { minX: offset - half, maxX: offset + half, minY: 0, maxY: 3, minZ: -40, maxZ: 40 }
          : { minX: -40, maxX: 40, minY: 0, maxY: 3, minZ: offset - half, maxZ: offset + half }
      for (const { item: other, box } of solids)
        if (gapBetween(lane, box) < 0.05)
          problems.push(`관통: ${label(item)} → ${label(other)}`)
      for (const side of [-half, half]) {
        const at = offset + side
        for (let along = -24; along <= 24; along += 4) {
          const point: [number, number] = axis === 'z' ? [at, along] : [along, at]
          const onTrack = era.patches.some(
            (patch) =>
              patch.shape !== 'rail' &&
              ['road', 'bed'].includes(patch.surface) &&
              distanceToPatch(point, patch) <= 0.01,
          )
          if (!onTrack) {
            problems.push(`이탈: ${label(item)} (${point.map(round)})`)
            break
          }
        }
      }
      for (const other of items) {
        if (other === item || other.type !== 'vehicle') continue
        const same = other.lane.axis === axis && other.lane.offset === offset
        if (
          same &&
          (other.speed !== item.speed || other.lane.direction !== item.lane.direction)
        )
          problems.push(`추돌: ${label(item)} ↔ ${label(other)}`)
      }
    }
  }

  // 5. 새로 생긴 것은 다른 것에 가려지지 않고 휴대폰 화면의 빈 곳에서 보여야 한다.
  for (const upgrade of era.upgrades) {
    let inFrame = false
    for (const item of upgrade.items) {
      const own = boxOf(item, measure)
      // 지나가는 것과 바닥에 번지는 빛은 가려질 일이 없고 화면 어딘가에 늘 보인다.
      if (item.type === 'vehicle' || item.type === 'comet' || (!own && item.type !== 'actor')) {
        inFrame = true
        continue
      }
      const spots = item.type === 'actor' ? item.stops.map((s) => s.at) : [item.at]
      // 공중에 띄운 것은 바닥이 아니라 실제로 떠 있는 높이에서 본다.
      const bottom = own?.minY ?? 0
      const height = item.type === 'actor' ? item.height : own!.maxY - bottom
      for (const spot of spots) {
        const [across, depth] = toScreen(spot)
        if (Math.abs(across) <= 5.6 && depth >= -13 && depth <= 14) inFrame = true
        const half = own ? Math.min(own.maxX - own.minX, own.maxZ - own.minZ) * 0.3 : 0.1
        const samples = [0.25, 0.55, 0.9].flatMap((part) =>
          [-half, half].map(
            (side) => [spot[0] + side, bottom + height * part, spot[1] - side] as const,
          ),
        )
        const others = solids.filter((solid) => solid.item !== item)
        const visible = samples.filter(
          (sample) => !others.some(({ box }) => hides(box, sample)),
        ).length
        if (visible / samples.length < 0.5)
          problems.push(
            `가림: ${upgrade.name}의 ${label(item)} ${visible}/${samples.length}만 보임`,
          )
      }
    }
    if (!inFrame) problems.push(`화면 밖: ${upgrade.name}`)
  }
  return problems
}

const round = (value: number) => Math.round(value * 10) / 10

const around = ([x, z]: [number, number], r: number): Box => ({
  minX: x - r,
  maxX: x + r,
  minY: 0,
  maxY: 1,
  minZ: z - r,
  maxZ: z + r,
})

function corners({ minX, maxX, minZ, maxZ }: Box): [number, number][] {
  const [x, z] = [(minX + maxX) / 2, (minZ + maxZ) / 2]
  return [
    [x, z],
    [minX, minZ],
    [minX, maxZ],
    [maxX, minZ],
    [maxX, maxZ],
    [x, minZ],
    [x, maxZ],
    [minX, z],
    [maxX, z],
  ]
}
