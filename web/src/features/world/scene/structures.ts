import {
  CylinderGeometry,
  ExtrudeGeometry,
  IcosahedronGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three'
import type { Item, ItemOf, Palette } from '../schemas'
import { FENCE_THICKNESS, FLOOR_HEIGHT as FLOOR, PART_MID, THATCH_EAVES } from './geometry'
import { buildMonument } from './monuments'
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

/**
 * 정거장 부품. 색은 시대 팔레트에서 가져온다.
 *   몸체 wall · 그늘면 wallAccent · 통로 trim · 금속 roof · 전지판 marking · 화물 trunk · 창 glow
 * 모두 x축을 따라 만들고, 통로와 트러스는 PART_MID 높이에서 모듈과 맞물린다.
 */
function part(item: ItemOf<'part'>, p: Palette) {
  const s = new Solid()
  const { length: L, size } = item
  const M = PART_MID
  /** 면이 x·z축을 바라보는 팔각기둥 */
  const octagon = (top: number, bottom: number, h: number, y: number, color: string, x = 0) =>
    s.add(new CylinderGeometry(top, bottom, h, 8), [x, y + h / 2, 0], color, {
      turn: [0, Math.PI / 8, 0],
    })
  /** 원기둥을 x축 방향으로 눕힌다. */
  const along = (
    top: number,
    bottom: number,
    h: number,
    x: number,
    color: string,
    glow = false,
  ) =>
    s.add(new CylinderGeometry(top, bottom, h, 8), [x, M, 0], color, {
      turn: [Math.PI / 8, 0, -Math.PI / 2],
      glow,
    })
  /** 위에서 본 다각형 [x, z]를 높이 h만큼 세운다. y는 바닥 높이다. */
  const plate = (points: [number, number][], h: number, y: number, color: string) =>
    s.add(
      new ExtrudeGeometry(new Shape(points.map(([x, z]) => new Vector2(x, -z))), {
        depth: h,
        bevelEnabled: false,
      }),
      [0, y, 0],
      color,
      { turn: [-Math.PI / 2, 0, 0] },
    )
  /** 동그란 창. 바깥을 향하는 방향(도)과 위치를 받는다. */
  const porthole = (angle: number, [x, y, z]: [number, number, number], r = 0.1) =>
    s.add(new CylinderGeometry(r, r, 0.05, 10), [x, y, z], p.glow, {
      turn: [0, (-angle * Math.PI) / 180, -Math.PI / 2],
      glow: true,
    })

  switch (item.part) {
    case 'pod': {
      const r = size / 2
      const h = size * 0.72
      octagon(r, r * 0.86, 0.12, 0, p.wallAccent)
      octagon(r, r, h - 0.24, 0.12, p.wall)
      octagon(r * 0.86, r, 0.12, h - 0.12, p.wall)
      // 카메라에 보이는 세 면에 창을 두 개씩 낸다.
      const inner = r * Math.cos(Math.PI / 8) + 0.01
      for (const angle of [0, 45, 90]) {
        const a = (angle * Math.PI) / 180
        for (const offset of [-0.17, 0.17]) {
          porthole(angle, [
            Math.cos(a) * inner - Math.sin(a) * offset,
            h * 0.5,
            Math.sin(a) * inner + Math.cos(a) * offset,
          ])
        }
      }
      if (item.hatch) octagon(r * 0.32, r * 0.36, 0.18, h, p.trim)
      break
    }
    case 'tube':
      s.box([L, 0.42, 0.42], [0, M - 0.21, 0], p.trim)
      for (const end of [-1, 1])
        s.box([0.14, 0.5, 0.5], [end * (L / 2 - 0.07), M - 0.25, 0], p.roof)
      break
    case 'truss': {
      const half = 0.21
      for (const y of [-half, half])
        for (const z of [-half, half]) s.box([L, 0.07, 0.07], [0, M + y - 0.035, z], p.roof)
      // 보이는 옆면과 윗면에 지그재그 버팀대를 넣는다.
      const count = Math.max(1, Math.round(L / 0.5))
      const step = L / count
      const tilt = Math.atan2(half * 2, step)
      const brace = Math.hypot(half * 2, step)
      for (let i = 0; i < count; i++) {
        const x = -L / 2 + (i + 0.5) * step
        const sign = i % 2 ? 1 : -1
        s.box([brace, 0.05, 0.05], [x, M - 0.025, half], p.roof, { turn: [0, 0, sign * tilt] })
        s.box([brace, 0.05, 0.05], [x, M + half - 0.025, 0], p.roof, {
          turn: [0, sign * tilt, 0],
        })
      }
      for (const end of [-1, 1])
        s.box([0.5, 0.5, 0.5], [end * (L / 2 - 0.25), M - 0.25, 0], p.roof)
      break
    }
    case 'solar': {
      s.box([L, 0.06, size], [0, M - 0.03, 0], p.roof)
      const cells = Math.max(2, Math.round(L / 0.9))
      const cell = (L - 0.08 * (cells + 1)) / cells
      for (let i = 0; i < cells; i++)
        s.box(
          [cell, 0.05, size - 0.12],
          [-L / 2 + 0.08 + cell / 2 + i * (cell + 0.08), M, 0],
          p.marking,
        )
      break
    }
    case 'radiator': {
      const slats = 4
      const gap = 0.12
      const width = (size - gap * (slats - 1)) / slats
      for (let i = 0; i < slats; i++)
        s.box(
          [L, 0.12, width],
          [0, M - 0.06, -size / 2 + width / 2 + i * (width + gap)],
          p.wall,
        )
      s.box([0.22, 0.16, size], [-L / 2 + 0.11, M - 0.08, 0], p.trim)
      break
    }
    case 'cargo': {
      const h = size * 0.8
      s.box([L, h, h], [0, M - h / 2, 0], p.trunk)
      s.box([L + 0.04, 0.08, h + 0.04], [0, M + h / 2 - 0.08, 0], p.wallAccent)
      s.box([0.16, 0.16, 0.04], [L / 4, M - 0.02, h / 2 + 0.005], p.glow, { glow: true })
      break
    }
    case 'capsule': {
      const r = size * 0.3
      along(r, r, L * 0.72, -L * 0.14, p.wall)
      // 앞(+x)으로 갈수록 좁아지는 머리
      s.add(new CylinderGeometry(r * 0.4, r, L * 0.28, 8), [L * 0.36, M, 0], p.roof, {
        turn: [Math.PI / 8, 0, -Math.PI / 2],
      })
      for (const x of [-0.3, -0.1, 0.1]) porthole(90, [x * L, M + 0.02, r + 0.005], 0.06)
      break
    }
    case 'engine': {
      const r = size * 0.35
      along(r * 0.8, r * 0.8, L * 0.5, L * 0.25, p.wall)
      s.box([0.1, r * 1.9, r * 1.9], [0, M - r * 0.95, 0], p.trim)
      // 뒤(-x)로 넓어지는 분사구와 그 안의 불빛
      s.add(new CylinderGeometry(r * 0.55, r, L * 0.5, 8), [-L * 0.25, M, 0], p.roof, {
        turn: [Math.PI / 8, 0, -Math.PI / 2],
      })
      along(r * 0.85, r * 0.85, 0.03, -L / 2 - 0.01, p.glow, true)
      break
    }
    case 'hull':
    case 'bow': {
      // 위에서 본 판을 두 층으로 쌓아 계단진 선체를 만들고, 옆면과 윗면에 빛줄기를 넣는다.
      const W = size
      const H = size * 0.45
      const b = M - H / 2
      const c = Math.min(0.3, W * 0.15)
      if (item.part === 'hull') {
        plate(
          [
            [-L / 2 + c, -W / 2],
            [L / 2 - c, -W / 2],
            [L / 2, -W / 2 + c],
            [L / 2, W / 2 - c],
            [L / 2 - c, W / 2],
            [-L / 2 + c, W / 2],
            [-L / 2, W / 2 - c],
            [-L / 2, -W / 2 + c],
          ],
          H * 0.6,
          b,
          p.wallAccent,
        )
        plate(
          [
            [-L / 2 + c, -W * 0.33],
            [L / 2 - c, -W * 0.33],
            [L / 2 - c, W * 0.33],
            [-L / 2 + c, W * 0.33],
          ],
          H * 0.4,
          b + H * 0.6,
          p.wall,
        )
        s.box([L - c * 2, 0.05, 0.03], [0, b + H * 0.42, W / 2 + 0.005], p.glow, { glow: true })
        s.box([L - c * 2, 0.03, 0.05], [0, b + H, W * 0.33 - 0.04], p.glow, { glow: true })
        for (const x of [-L / 4, L / 4]) s.box([0.05, 0.02, W * 0.6], [x, b + H, 0], p.roof)
      } else {
        // 앞(+x)으로 뾰족해지는 뱃머리
        plate(
          [
            [-L / 2, -W / 2],
            [L * 0.1, -W * 0.4],
            [L / 2, 0],
            [L * 0.1, W * 0.4],
            [-L / 2, W / 2],
          ],
          H * 0.6,
          b,
          p.wallAccent,
        )
        plate(
          [
            [-L / 2, -W * 0.33],
            [L * 0.05, -W * 0.22],
            [L * 0.38, 0],
            [L * 0.05, W * 0.22],
            [-L / 2, W * 0.33],
          ],
          H * 0.4,
          b + H * 0.6,
          p.wall,
        )
        for (const z of [-1, 1])
          s.box([0.18, 0.06, 0.06], [L * 0.12, b + H * 0.45, z * W * 0.36], p.glow, {
            glow: true,
            turn: [0, z * 0.25, 0],
          })
      }
      break
    }
    case 'bridge': {
      // 층마다 좁아지는 함교 탑과 창 띠, 꼭대기 안테나
      s.box([size, size * 0.35, size * 0.8], [0, 0, 0], p.wallAccent)
      s.box([size * 0.74, size * 0.4, size * 0.62], [-size * 0.05, size * 0.35, 0], p.wall)
      s.box([size * 0.76, size * 0.09, size * 0.64], [-size * 0.05, size * 0.55, 0], p.glow, {
        glow: true,
      })
      s.box([size * 0.5, size * 0.25, size * 0.44], [-size * 0.1, size * 0.75, 0], p.roof)
      s.cylinder(0.03, 0.04, size * 0.45, [-size * 0.1, size, 0], p.roof, 6)
      s.box([0.08, 0.08, 0.08], [-size * 0.1, size * 1.42, 0], p.glow, { glow: true })
      break
    }
    case 'turret': {
      octagon(size * 0.45, size * 0.5, size * 0.14, 0, p.roof)
      s.add(
        new SphereGeometry(size * 0.36, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
        [0, size * 0.14, 0],
        p.wall,
      )
      for (const z of [-0.12, 0.12])
        s.box(
          [size * 0.75, size * 0.08, size * 0.08],
          [size * 0.5, size * 0.24, z * size],
          p.trim,
        )
      break
    }
    case 'fin': {
      // 뒤(-x)로 넘어가는 세로 날개와 윗변의 빛줄기
      const shape = new Shape([
        new Vector2(-L / 2, 0),
        new Vector2(L / 2, 0),
        new Vector2(-L * 0.15, size),
        new Vector2(-L / 2, size),
      ])
      s.add(
        new ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false }),
        [0, 0, -0.05],
        p.wallAccent,
      )
      s.box([L * 0.36, 0.05, 0.12], [-L * 0.33, size - 0.05, 0], p.glow, { glow: true })
      break
    }
    case 'ring':
      // 선체(x축)를 감싸는 빛나는 고리
      s.add(new TorusGeometry(size / 2, 0.07, 6, 28), [0, M, 0], p.glow, {
        turn: [0, Math.PI / 2, 0],
        glow: true,
      })
      for (const angle of [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2])
        s.box(
          [0.12, 0.12, 0.12],
          [0, M + (Math.sin(angle) * size) / 2 - 0.06, (Math.cos(angle) * size) / 2],
          p.roof,
        )
      break
    case 'tank': {
      // 둥근 연료 탱크와 가운데 띠, 작은 표시등
      const r = size / 2
      s.add(new SphereGeometry(r, 10, 7), [0, M, 0], p.wall)
      s.add(new TorusGeometry(r * 1.01, 0.05, 4, 20), [0, M, 0], p.trunk, {
        turn: [Math.PI / 2, 0, 0],
      })
      s.add(new IcosahedronGeometry(0.07, 0), [r * 0.62, M + r * 0.42, r * 0.62], p.glow, {
        glow: true,
      })
      break
    }
    case 'leg': {
      // 몸통에서 바깥(+x) 아래로 뻗은 착륙 다리와 발판
      const drop = 0.6
      s.box([Math.hypot(L, drop), 0.1, 0.1], [0, M - drop / 2 - 0.05, 0], p.roof, {
        turn: [0, 0, -Math.atan2(drop, L)],
      })
      s.box([L * 0.6, 0.06, 0.06], [-L * 0.15, M - 0.16, 0], p.trim, { turn: [0, 0, -0.12] })
      s.cylinder(0.22, 0.17, 0.08, [L / 2, M - drop - 0.12, 0], p.wallAccent)
      break
    }
    case 'sail': {
      // 빛을 받아 나아가는 얇은 돛: 빛나는 틀과 대각선 살, 그 사이의 막
      s.box([L, 0.03, size], [0, M - 0.015, 0], p.marking)
      for (const z of [-1, 1])
        s.box([L, 0.05, 0.05], [0, M, z * (size / 2 - 0.025)], p.glow, { glow: true })
      for (const x of [-1, 1])
        s.box([0.05, 0.05, size], [x * (L / 2 - 0.025), M, 0], p.glow, { glow: true })
      for (const sign of [-1, 1])
        s.box([Math.hypot(L, size), 0.04, 0.04], [0, M, 0], p.trim, {
          turn: [0, sign * Math.atan2(size, L), 0],
        })
      break
    }
    case 'crystal': {
      // x축을 따라 양끝이 뾰족한 육각 결정과 허리의 빛띠
      const r = size / 2
      for (const dir of [-1, 1])
        s.add(new CylinderGeometry(0, r, L / 2, 6), [(dir * L) / 4, M, 0], p.wall, {
          turn: [0, 0, (-dir * Math.PI) / 2],
        })
      s.add(new CylinderGeometry(r * 1.03, r * 1.03, 0.07, 6), [0, M, 0], p.glow, {
        turn: [0, 0, Math.PI / 2],
        glow: true,
      })
      break
    }
    case 'wheel': {
      // 누워서 도는 거주 고리: 굵은 고리, 바깥의 창 띠, 네 개의 바퀴살과 축
      const R = size / 2 - 0.2
      s.add(new TorusGeometry(R, 0.2, 6, 28), [0, M, 0], p.wall, { turn: [Math.PI / 2, 0, 0] })
      s.add(new TorusGeometry(R + 0.2, 0.035, 4, 36), [0, M, 0], p.glow, {
        turn: [Math.PI / 2, 0, 0],
        glow: true,
      })
      for (const turn of [0, Math.PI / 2])
        s.box([R * 2, 0.09, 0.09], [0, M - 0.045, 0], p.roof, { turn: [0, turn, 0] })
      s.cylinder(0.3, 0.3, 0.3, [0, M - 0.15, 0], p.trim)
      break
    }
    case 'halo': {
      // 누워서 도는 가는 빛 고리와 그 위의 마디
      s.add(new TorusGeometry(size / 2, 0.05, 4, 44), [0, M, 0], p.glow, {
        turn: [Math.PI / 2, 0, 0],
        glow: true,
      })
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        s.box(
          [0.14, 0.14, 0.14],
          [(Math.cos(a) * size) / 2, M - 0.07, (Math.sin(a) * size) / 2],
          p.roof,
          { turn: [0, -a, 0] },
        )
      }
      break
    }
    case 'spire': {
      // 위로 가늘어지는 육각 빛 탑과 꼭대기의 빛나는 결정
      const r = size * 0.25
      s.add(new CylinderGeometry(r * 1.15, r * 1.25, 0.1, 6), [0, 0.05, 0], p.trim)
      s.add(new CylinderGeometry(r * 0.15, r, L * 0.82, 6), [0, 0.1 + L * 0.41, 0], p.wall)
      s.add(new IcosahedronGeometry(r * 0.7, 0), [0, L * 0.9, 0], p.glow, { glow: true })
      break
    }
    case 'dish': {
      s.cylinder(0.05, 0.07, size * 0.45, [0, M, 0], p.roof, 6)
      s.add(
        new CylinderGeometry(size * 0.5, size * 0.12, size * 0.22, 10),
        [0, M + size * 0.6, 0],
        p.wall,
        {
          turn: [0.5, 0, -0.5],
        },
      )
      s.box([0.08, 0.08, 0.08], [0.08, M + size * 0.62, 0.08], p.glow, { glow: true })
      break
    }
  }
  return s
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
  'part',
  'monument',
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
    case 'part':
      return part(item, palette).build()
    case 'monument':
      return buildMonument(item, palette).build()
  }
}
