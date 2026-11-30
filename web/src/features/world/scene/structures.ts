import { CylinderGeometry, SphereGeometry } from 'three'
import type { Item, ItemOf, Palette } from '../schemas'
import { FENCE_THICKNESS, FLOOR_HEIGHT as FLOOR, THATCH_EAVES } from './geometry'
import { Solid } from './solid'

/** 따로 움직이는 부분의 위치 (물체 기준) */
export const chimneyTop = ({
  size: [w, d],
  floors,
}: Pick<ItemOf<'house'>, 'size' | 'floors'>): [number, number, number] => [
  -w * 0.28,
  0.12 + floors * FLOOR + 1.35,
  -d * 0.12,
]
export const windmillHub = (size: number): [number, number, number] => [
  0,
  size * 0.57,
  size * 0.25,
]

function house(
  { size: [w, d], front, floors, roof, accent, extras }: ItemOf<'house'>,
  p: Palette,
) {
  const s = new Solid()
  const has = (name: (typeof extras)[number]) => extras.includes(name)
  const h = floors * FLOOR
  const top = 0.12 + h
  s.box([w + 0.14, 0.12, d + 0.14], [0, 0, 0], p.trim)
  s.box([w, h, d], [0, 0.12, 0], accent ? p.wallAccent : p.wall)
  // 두 면의 벽 색을 다르게 해서 입체감을 준다.
  s.box([0.03, h, d], [w / 2, 0.12, 0], accent ? p.wall : p.wallAccent)

  /** 보이는 두 벽에 같은 방식으로 붙인다. along은 벽을 따라, out은 벽 바깥쪽이다. */
  function attach(
    side: 'x' | 'z',
    [width, height, thick]: [number, number, number],
    [along, y, out]: [number, number, number],
    color: string,
    options: { glow?: boolean; tilt?: number } = {},
  ) {
    const { glow, tilt = 0 } = options
    if (side === 'z')
      s.box([width, height, thick], [along, y, d / 2 + out], color, {
        glow,
        turn: [tilt, 0, 0],
      })
    else
      s.box([thick, height, width], [w / 2 + out, y, along], color, {
        glow,
        turn: [0, 0, -tilt],
      })
  }

  for (const side of ['x', 'z'] as const) {
    const wall = side === 'z' ? w : d
    const columns = Math.max(1, Math.floor((wall - 0.2) / 0.85))
    const door = side === front ? Math.floor(columns / 2) : -1
    for (let floor = 0; floor < floors; floor++) {
      const y = 0.12 + floor * FLOOR + 0.42
      for (let i = 0; i < columns; i++) {
        const along = ((i + 0.5) / columns - 0.5) * wall
        if (floor === 0 && i === door) {
          attach(side, [0.54, 0.88, 0.07], [along, 0.12, 0.01], p.trim)
          attach(side, [0.4, 0.78, 0.09], [along, 0.12, 0.01], p.glow, { glow: true })
          attach(side, [0.04, 0.78, 0.11], [along, 0.12, 0.01], p.trim)
          attach(side, [0.68, 0.1, 0.34], [along, 0, 0.2], p.trim)
          continue
        }
        attach(side, [0.46, 0.54, 0.05], [along, y - 0.05, 0.01], p.trim)
        attach(side, [0.36, 0.44, 0.08], [along, y, 0.01], p.glow, { glow: true })
        attach(side, [0.04, 0.44, 0.1], [along, y, 0.01], p.trim)
        if (has('planters') && side === front) {
          attach(side, [0.5, 0.14, 0.18], [along, y - 0.16, 0.11], p.foliage[0]!)
          attach(side, [0.1, 0.07, 0.1], [along - 0.13, y - 0.03, 0.13], p.wall)
          attach(side, [0.1, 0.07, 0.1], [along + 0.11, y - 0.03, 0.12], p.wallAccent)
        }
      }
    }
  }

  if (has('timber')) {
    // 층 사이와 창 사이에 짙은 나무 골조를 덧댄다.
    for (const side of ['x', 'z'] as const) {
      const wall = side === 'z' ? w : d
      const columns = Math.max(1, Math.floor((wall - 0.2) / 0.85))
      for (let floor = 1; floor <= floors; floor++)
        attach(side, [wall, 0.1, 0.06], [0, 0.02 + floor * FLOOR, 0.02], p.trunk)
      for (let i = 0; i <= columns; i++) {
        const along = (i / columns - 0.5) * (wall - 0.1)
        attach(side, [0.1, h, 0.06], [along, 0.12, 0.02], p.trunk)
      }
    }
  }

  if (has('awning')) {
    const wall = front === 'z' ? w : d
    const stripes = Math.max(4, Math.round(wall / 0.28))
    for (let i = 0; i < stripes; i++) {
      const along = ((i + 0.5) / stripes - 0.5) * wall
      attach(
        front,
        [wall / stripes, 0.06, 0.62],
        [along, 1, 0.27],
        i % 2 ? p.wall : p.foliage[0]!,
        { tilt: 0.42 },
      )
    }
  }

  const ridge = Math.min(1, d * 0.45)
  if (roof === 'gable') {
    s.gable([w + 0.3, ridge, d + 0.3], [0, top - 0.02, 0], p.roof)
  } else if (roof === 'thatch') {
    // 두툼한 짚을 두 겹 얹고, 용마루를 짚단으로 눌러 묶는다.
    s.gable([w + THATCH_EAVES, ridge, d + THATCH_EAVES], [0, top - 0.14, 0], p.trim)
    s.gable([w + 0.5, ridge + 0.04, d + 0.5], [0, top - 0.02, 0], p.roof)
    s.box([w + 0.56, 0.14, 0.34], [0, top + ridge - 0.12, 0], p.trim)
    for (const x of [-1, 0, 1])
      s.box([0.1, 0.18, 0.42], [(x * w) / 2.4, top + ridge - 0.13, 0], p.trunk)
    for (const x of [-1, 1])
      for (const z of [-1, 1]) s.box([0.13, h, 0.13], [(x * w) / 2, 0.12, (z * d) / 2], p.trunk)
  } else {
    s.box([w - 0.12, 0.04, d - 0.12], [0, top, 0], p.plaza)
    for (const side of [-1, 1]) {
      s.box([w + 0.1, 0.22, 0.12], [0, top, (side * d) / 2], p.wall)
      s.box([0.12, 0.22, d + 0.1], [(side * w) / 2, top, 0], p.wall)
    }
  }

  if (has('chimney')) {
    const [x, y, z] = chimneyTop({ size: [w, d], floors })
    s.box([0.3, y - top, 0.3], [x, top, z], p.wallAccent)
    s.box([0.38, 0.1, 0.38], [x, y - 0.1, z], p.roof)
  }
  if (has('solar')) {
    const gable = roof === 'gable'
    const slope = gable ? Math.atan2(ridge - 0.1, (d + 0.3) / 2) : 0.36
    const at = (x: number): [number, number, number] => [
      x,
      gable ? top + ridge * 0.58 : top + 0.24,
      gable ? d * 0.26 : 0,
    ]
    const turn: [number, number, number] = [slope, 0, 0]
    const panel = Math.min(1.5, w * 0.66)
    s.box([panel + 0.08, 0.05, 0.8], at(0), p.wall, { turn })
    for (const i of [-1, 0, 1])
      s.box([panel / 3 - 0.04, 0.09, 0.72], at((i * panel) / 3), '#465a78', { turn })
  }
  if (has('antenna')) {
    for (const [x, z] of [
      [-0.2, -0.2],
      [0.2, -0.2],
      [0, 0.2],
    ] as const)
      s.cylinder(0.02, 0.04, 1.8, [x, top, z], p.roof, 5)
    for (const y of [0.5, 1, 1.5]) s.box([0.44, 0.04, 0.44], [0, top + y, 0], p.roof)
    for (const x of [-0.3, 0, 0.3]) s.box([0.12, 0.6, 0.1], [x, top + 1.55, 0.1], '#f2f0ea')
  }
  return s
}

/** 가죽을 두른 원뿔 움집. 앞쪽(+z)에 세모난 입구가 튀어나와 있다. */
function hut({ size }: ItemOf<'hut'>, p: Palette) {
  const s = new Solid()
  const r = size / 2
  const h = size * 0.84
  s.cylinder(r * 1.04, r * 1.1, 0.12, [0, 0, 0], p.rock[0]!, 10)
  s.cone(r, h, [0, 0.1, 0], p.roof, 10)
  // 아래쪽에 덧댄 가죽 띠. 원뿔과 기울기를 맞춰 떠 보이지 않게 한다.
  s.cylinder(r * 0.8, r * 1.02, h * 0.2, [0, 0.1, 0], p.wallAccent, 10)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    s.box(
      [0.06, size * 0.26, 0.06],
      [Math.cos(a) * 0.07, h * 0.94, Math.sin(a) * 0.07],
      p.trunk,
      { turn: [Math.sin(a) * 0.36, 0, -Math.cos(a) * 0.36] },
    )
  }
  // 바깥 덮개 → 나무 틀 → 안쪽 불빛 순서로 조금씩 앞에 놓아 깊이감을 준다.
  const [width, height] = [size * 0.46, size * 0.5]
  const mouth = r * 0.98
  s.wedge([width, height, r * 0.8], [0, 0.1, mouth - r * 0.4], p.wallAccent)
  s.wedge([width * 0.82, height * 0.82, 0.06], [0, 0.1, mouth + 0.02], p.trunk)
  s.wedge([width * 0.56, height * 0.58, 0.06], [0, 0.1, mouth + 0.05], p.glow, { glow: true })
  return s
}

const furrows = (depth: number) => Math.max(2, Math.round(depth / 0.55))
const furrowAt = (row: number, depth: number) => ((row + 0.5) / furrows(depth) - 0.5) * depth

function field({ size: [w, d] }: ItemOf<'field'>, p: Palette) {
  const s = new Solid()
  s.box([w, 0.1, d], [0, 0, 0], p.trunk)
  for (let row = 0; row < furrows(d); row++)
    s.box([w * 0.96, 0.08, 0.26], [0, 0.1, furrowAt(row, d)], p.bed)
  return s
}

/** 밭의 고랑에 맞춰 심은 작물 */
function crops({ size: [w, d], crop }: ItemOf<'crops'>, p: Palette) {
  const s = new Solid()
  const gap = crop === 'wheat' ? 0.27 : 0.42
  const columns = Math.max(3, Math.round(w / gap))
  for (let row = 0; row < furrows(d); row++) {
    const z = furrowAt(row, d)
    for (let i = 0; i < columns; i++) {
      const x = ((i + 0.5) / columns - 0.5) * w * 0.94
      if (crop === 'greens') {
        s.ball(0.17, [x, 0.28, z], p.foliage[(i + row) % p.foliage.length]!, 0)
        continue
      }
      // 가는 줄기 위에 이삭을 얹고, 바람에 눕듯 조금씩 다르게 기울인다.
      for (const side of [-1, 1]) {
        const height = 0.34 + ((i * 7 + row * 5 + side) % 4) * 0.035
        const lean = (((i + row * 3) % 3) - 1) * 0.1
        const at = z + side * 0.07
        s.box([0.03, height, 0.03], [x, 0.16, at], p.trim, { turn: [0, 0, lean] })
        s.box([0.1, 0.22, 0.1], [x - lean * 0.3, 0.1 + height, at], p.roof, {
          turn: [0, Math.PI / 4, lean],
        })
      }
    }
  }
  return s
}

function windmill({ size }: ItemOf<'windmill'>, p: Palette) {
  const h = size * 0.62
  const s = new Solid()
  // 팔각 기둥의 평평한 면이 +x를 보게 돌려서 문과 창을 반듯하게 붙인다.
  const ring = (top: number, bottom: number, height: number, y: number, color: string) =>
    s.add(
      new CylinderGeometry(size * top, size * bottom, height, 8).rotateY(Math.PI / 8),
      [0, y + height / 2, 0],
      color,
    )
  ring(0.17, 0.25, h, 0, p.wall)
  ring(0.255, 0.275, size * 0.09, 0, p.rock[0]!)
  ring(0.205, 0.21, 0.12, h * 0.66, p.trim)
  ring(0.215, 0.2, 0.14, h - 0.08, p.trim)
  ring(0, 0.25, size * 0.27, h + 0.04, p.roof)
  // 날개는 +z 쪽에서 도므로 문과 창은 +x 쪽에 낸다.
  const door = size * 0.225
  s.box([0.42, 1, 0.66], [door, 0, 0], p.trunk)
  s.box([0.46, 0.88, 0.5], [door, 0, 0], p.glow, { glow: true })
  s.box([0.48, 0.88, 0.04], [door, 0, 0], p.trunk)
  const pane = size * 0.18
  s.box([0.24, 0.52, 0.46], [pane, h * 0.44, 0], p.trunk)
  s.box([0.28, 0.4, 0.34], [pane, h * 0.44 + 0.06, 0], p.glow, { glow: true })
  s.box([0.3, 0.3, size * 0.2], [0, size * 0.57 - 0.15, size * 0.13], p.trunk)
  return s
}

/** 돌로 쌓은 우물. 지붕 아래 도르래에 두레박이 걸려 있다. */
function well({ size }: ItemOf<'well'>, p: Palette) {
  const s = new Solid()
  const r = size * 0.36
  s.cylinder(r, r * 1.08, size * 0.34, [0, 0, 0], p.rock[0]!, 10)
  s.cylinder(r * 1.12, r * 1.12, size * 0.08, [0, size * 0.34, 0], p.rock[1] ?? p.rock[0]!, 10)
  s.cylinder(r * 0.78, r * 0.78, 0.02, [0, size * 0.42, 0], p.water, 10)
  for (const x of [-1, 1]) s.box([0.1, size * 0.96, 0.1], [x * r * 0.98, 0, 0], p.trunk)
  s.box([r * 2, 0.08, 0.08], [0, size * 0.76, 0], p.trim)
  s.box([0.03, size * 0.2, 0.03], [0, size * 0.58, 0], p.wall)
  s.cylinder(0.11, 0.08, 0.15, [0, size * 0.48, 0], p.wallAccent, 7)
  s.gable([size * 0.96, size * 0.36, size * 0.84], [0, size * 0.92, 0], p.roof)
  return s
}

function hay({ size }: ItemOf<'hay'>, p: Palette) {
  const r = size / 2
  return new Solid()
    .cylinder(r * 0.94, r, size * 0.36, [0, 0, 0], p.roof, 9)
    .cone(r * 0.96, size * 0.56, [0, size * 0.36, 0], p.roof, 9)
    .cylinder(r * 0.98, r * 0.99, 0.07, [0, size * 0.3, 0], p.trim, 9)
}

function fence({ length, axis }: ItemOf<'fence'>, p: Palette) {
  const s = new Solid()
  const spans = Math.max(1, Math.round(length / 0.9))
  const inner = length - FENCE_THICKNESS
  const along = (t: number, y: number): [number, number, number] =>
    axis === 'x' ? [t, y, 0] : [0, y, t]
  for (let i = 0; i <= spans; i++)
    s.box(
      [FENCE_THICKNESS, 0.58, FENCE_THICKNESS],
      along((i / spans - 0.5) * inner, 0),
      p.trunk,
    )
  for (const y of [0.18, 0.38])
    s.box(axis === 'x' ? [inner, 0.08, 0.06] : [0.06, 0.08, inner], along(0, y), p.trim)
  return s
}

/** 중심을 원점에 둔 날개. 장면에서 z축을 따라 돌린다. */
export function buildRotor(size: number, p: Palette) {
  const s = new Solid().add(new SphereGeometry(0.13, 6, 4), [0, 0, 0], p.trunk)
  const reach = size * 0.23
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    const [x, y] = [-Math.sin(a), Math.cos(a)]
    const turn: [number, number, number] = [0, 0, a]
    s.box([0.09, reach * 2, 0.07], [x * reach, y * reach - reach, 0.1], p.trunk, { turn })
    // 천을 나무 살 사이에 나눠 끼운다.
    for (const part of [0.72, 1.23, 1.74]) {
      const at = reach * part
      const [w, h] = [size * 0.11, reach * 0.44]
      s.box([w, h, 0.04], [x * at, y * at - h / 2, 0.05], p.wall, { turn })
      const bar = at + h / 2 + reach * 0.02
      s.box([w + 0.06, 0.05, 0.08], [x * bar, y * bar - 0.025, 0.07], p.trunk, { turn })
    }
  }
  return s.build().body
}

function dome({ size, garden }: ItemOf<'dome'>, p: Palette) {
  const s = new Solid()
  const r = size / 2
  s.cylinder(r * 1.08, r * 1.14, 0.26, [0, 0, 0], p.trim, 12)
  s.add(
    new SphereGeometry(r, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    [0, 0.24, 0],
    garden ? '#a9d9c4' : p.wall,
  )
  for (const a of [0, Math.PI / 2]) {
    const turn: [number, number, number] = [0, a, 0]
    s.box([r * 2.16, 0.4, 0.34], [0, 0.02, 0], p.wallAccent, { turn })
  }
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2
    s.box(
      [0.07, 0.3, r * 0.32],
      [Math.cos(a) * r * 0.96, 0.42, Math.sin(a) * r * 0.96],
      p.glow,
      {
        turn: [0, -a, 0],
        glow: true,
      },
    )
  }
  if (garden) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      s.ball(
        0.24,
        [Math.cos(a) * r * 1.32, 0.22, Math.sin(a) * r * 1.32],
        p.foliage[i % p.foliage.length]!,
        0,
      )
    }
  }
  return s
}

function lamp(_: ItemOf<'lamp'>, p: Palette) {
  return new Solid()
    .cylinder(0.11, 0.15, 0.14, [0, 0, 0], p.roof, 6)
    .cylinder(0.035, 0.05, 1.5, [0, 0.1, 0], p.roof, 6)
    .box([0.24, 0.28, 0.24], [0, 1.58, 0], p.glow, { glow: true })
    .box([0.34, 0.08, 0.34], [0, 1.86, 0], p.roof)
}

const structureTypes = [
  'house',
  'hut',
  'field',
  'crops',
  'windmill',
  'well',
  'hay',
  'fence',
  'dome',
  'lamp',
] as const
export type StructureItem = ItemOf<(typeof structureTypes)[number]>

export const isStructure = (item: Item): item is StructureItem =>
  (structureTypes as readonly string[]).includes(item.type)

export function buildStructure(item: StructureItem, palette: Palette) {
  switch (item.type) {
    case 'house':
      return house(item, palette).build()
    case 'hut':
      return hut(item, palette).build()
    case 'field':
      return field(item, palette).build()
    case 'crops':
      return crops(item, palette).build()
    case 'windmill':
      return windmill(item, palette).build()
    case 'well':
      return well(item, palette).build()
    case 'hay':
      return hay(item, palette).build()
    case 'fence':
      return fence(item, palette).build()
    case 'dome':
      return dome(item, palette).build()
    case 'lamp':
      return lamp(item, palette).build()
  }
}
