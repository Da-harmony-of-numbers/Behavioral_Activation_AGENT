import {
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  LatheGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import type { ItemOf, MonumentKind, Palette } from '../schemas'
import { Solid } from './solid'

/**
 * 시대를 대표하는 건축물. 모두 size(바닥 폭)에 비례해 그린다.
 * 바닥 크기를 바꾸면 scene/geometry.ts의 MONUMENT_SHAPE도 함께 맞춘다.
 * 돌아가는 바퀴와 날개는 monumentRotor, 연기는 monumentSmoke에서 따로 정한다.
 */
type Monument = ItemOf<'monument'>
type V3 = [number, number, number]

const UP = new Vector3(0, 1, 0)

/** 두 점을 잇는 각진 기둥 */
function strut(s: Solid, a: V3, b: V3, thick: number, color: string, glow = false) {
  const from = new Vector3(...a)
  const dir = new Vector3(...b).sub(from)
  const length = dir.length()
  const turn = new Euler().setFromQuaternion(
    new Quaternion().setFromUnitVectors(UP, dir.clone().normalize()),
  )
  const mid = from.add(dir.multiplyScalar(0.5))
  s.add(new CylinderGeometry(thick / 2, thick / 2, length, 4), [mid.x, mid.y, mid.z], color, {
    turn: [turn.x, turn.y, turn.z],
    glow,
  })
}

/** 위가 좁은 네모 탑의 네 다리와 층마다의 가로대 */
function lattice(
  s: Solid,
  bottom: number,
  top: number,
  y0: number,
  y1: number,
  thick: number,
  color: string,
  braces = true,
) {
  const corners = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ] as const
  for (const [x, z] of corners)
    strut(s, [x * bottom, y0, z * bottom], [x * top, y1, z * top], thick, color)
  if (!braces) return
  // 보이는 두 면(+x, +z)에 X자 버팀대
  for (const [ax, az, bx, bz] of [
    [1, 1, 1, -1],
    [1, 1, -1, 1],
  ] as const) {
    strut(s, [ax * bottom, y0, az * bottom], [bx * top, y1, bz * top], thick * 0.6, color)
    strut(s, [bx * bottom, y0, bz * bottom], [ax * top, y1, az * top], thick * 0.6, color)
  }
}

const PAINT: Record<MonumentKind, (s: Solid, w: number, p: Palette) => void> = {
  // 고인돌: 두 굄돌 위에 넓적한 덮개돌
  dolmen(s, w, p) {
    const stone = p.rock[0]!
    const dark = p.rock[2] ?? stone
    s.box([w * 0.22, w * 0.46, w * 0.5], [-w * 0.3, 0, 0], dark, { turn: [0, 0, 0.06] })
    s.box([w * 0.22, w * 0.42, w * 0.46], [w * 0.3, 0, 0.02], dark, { turn: [0, 0.2, -0.05] })
    s.box([w, w * 0.14, w * 0.72], [0, w * 0.46, 0], stone, { turn: [0.04, 0.1, 0.03] })
  },
  // 선돌을 둥글게 세운 돌 무리와 가운데 제단
  stonecircle(s, w, p) {
    const count = 9
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      const h = w * (0.42 + ((i * 7) % 3) * 0.07)
      s.box(
        [w * 0.14, h, w * 0.2],
        [Math.cos(a) * w * 0.4, 0, Math.sin(a) * w * 0.4],
        p.rock[i % p.rock.length]!,
        {
          turn: [0, -a, ((i % 3) - 1) * 0.06],
        },
      )
    }
    // 두 선돌 위에 얹은 가로돌
    s.box([w * 0.1, w * 0.07, w * 0.34], [w * 0.4, w * 0.55, 0.0], p.rock[0]!, {
      turn: [0, 0, 0],
    })
    s.box([w * 0.3, w * 0.08, w * 0.24], [0, 0, 0], p.rock[1 % p.rock.length]!)
  },
  // 토템 기둥: 색이 다른 얼굴을 쌓고 꼭대기에 날개를 편 새
  totem(s, w, p) {
    const colors = [p.trunk, p.wallAccent, p.trim, p.roof]
    for (let i = 0; i < 4; i++) {
      s.box([w * 0.5, w * 0.62, w * 0.5], [0, i * w * 0.62, 0], colors[i]!)
      // 눈과 부리
      s.box([w * 0.06, w * 0.08, w * 0.3], [w * 0.26, i * w * 0.62 + w * 0.36, 0], p.wall)
      s.box(
        [w * 0.12, w * 0.1, w * 0.12],
        [w * 0.3, i * w * 0.62 + w * 0.18, 0],
        colors[(i + 2) % 4]!,
      )
    }
    s.box([w * 0.3, w * 0.12, w * 1.8], [0, w * 2.5, 0], p.trim, { turn: [0.2, 0, 0] })
    s.box([w * 0.5, w * 0.5, w * 0.5], [0, w * 2.48, 0], p.roof)
    s.box([w * 0.3, w * 0.12, w * 0.14], [w * 0.36, w * 2.7, 0], p.glow)
  },
  // 곡식 저장탑: 둥근 탑과 띠, 둥근 지붕과 사다리
  silo(s, w, p) {
    const r = w * 0.48
    s.add(new CylinderGeometry(r, r, w * 1.8, 12), [0, w * 0.9, 0], p.wall)
    for (const y of [0.45, 0.9, 1.35])
      s.add(new CylinderGeometry(r * 1.02, r * 1.02, w * 0.06, 12), [0, w * y, 0], p.trim)
    s.add(new SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), [0, w * 1.8, 0], p.roof)
    s.box([w * 0.04, w * 1.9, w * 0.22], [r * 0.72, 0, r * 0.72], p.trim, {
      turn: [0, -Math.PI / 4, 0],
    })
  },
  // 허수아비: 막대와 팔, 둥근 머리와 밀짚모자
  scarecrow(s, w, p) {
    s.box([w * 0.08, w * 1.5, w * 0.08], [0, 0, 0], p.trunk)
    s.box([w * 0.08, w * 0.08, w * 1.2], [0, w * 1.05, 0], p.trunk, {
      turn: [0, Math.PI / 2, 0],
    })
    s.box([w * 0.32, w * 0.5, w * 0.24], [0, w * 0.7, 0], p.wallAccent)
    s.add(new IcosahedronGeometry(w * 0.15, 1), [0, w * 1.38, 0], p.wall)
    s.add(new CylinderGeometry(w * 0.06, w * 0.3, w * 0.22, 8), [0, w * 1.6, 0], p.roof)
  },
  // 지구라트: 세 층의 계단 신전과 앞쪽 큰 계단, 꼭대기의 신전
  ziggurat(s, w, p) {
    const steps = [1, 0.72, 0.46]
    steps.forEach((k, i) =>
      s.box([w * k, w * 0.24, w * k], [0, i * w * 0.24, 0], i % 2 ? p.wallAccent : p.wall),
    )
    s.box([w * 0.18, w * 0.05, w * 0.6], [w * 0.38, w * 0.5, 0], p.trim, { turn: [0, 0, 0.75] })
    s.box([w * 0.24, w * 0.2, w * 0.24], [0, w * 0.72, 0], p.roof)
    s.box([w * 0.06, w * 0.08, w * 0.1], [w * 0.12, w * 0.76, 0], p.glow, { glow: true })
  },
  // 성의 본성: 네모난 탑과 총안, 네 모서리의 원뿔 지붕 작은 탑
  keep(s, w, p) {
    s.box([w * 0.8, w * 1.3, w * 0.8], [0, 0, 0], p.wall)
    for (let i = 0; i < 4; i++)
      for (const x of [-0.27, 0, 0.27])
        s.box(
          [w * 0.12, w * 0.12, w * 0.06],
          [x * w, w * 1.3, (i % 2 ? 1 : -1) * w * 0.37],
          p.wallAccent,
          {
            turn: [0, i < 2 ? 0 : Math.PI / 2, 0],
          },
        )
    for (const [x, z] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      s.add(
        new CylinderGeometry(w * 0.16, w * 0.16, w * 1.55, 8),
        [x * w * 0.4, w * 0.78, z * w * 0.4],
        p.wallAccent,
      )
      s.add(
        new CylinderGeometry(0, w * 0.22, w * 0.42, 8),
        [x * w * 0.4, w * 1.76, z * w * 0.4],
        p.roof,
      )
    }
    s.box([w * 0.04, w * 0.3, w * 0.2], [w * 0.41, w * 0.1, 0], p.trim)
    s.box([w * 0.04, w * 0.12, w * 0.12], [w * 0.41, w * 0.8, 0], p.glow, { glow: true })
  },
  // 대성당: 긴 본당과 십자 날개, 앞쪽 첨탑과 둥근 장미창
  cathedral(s, w, p) {
    s.box([w * 0.8, w * 0.5, w * 0.5], [-w * 0.1, 0, 0], p.wall)
    s.gable([w * 0.8, w * 0.32, w * 0.56], [-w * 0.1, w * 0.5, 0], p.roof)
    s.box([w * 0.26, w * 0.46, w * 0.95], [-w * 0.15, 0, 0], p.wall)
    s.gable([w * 0.26, w * 0.3, w * 0.95], [-w * 0.15, w * 0.46, 0], p.roof)
    s.box([w * 0.3, w * 1.05, w * 0.36], [w * 0.35, 0, 0], p.wallAccent)
    s.add(new CylinderGeometry(0, w * 0.22, w * 0.7, 4), [w * 0.35, w * 1.4, 0], p.roof, {
      turn: [0, Math.PI / 4, 0],
    })
    s.add(
      new CylinderGeometry(w * 0.11, w * 0.11, w * 0.03, 12),
      [w * 0.505, w * 0.72, 0],
      p.glow,
      {
        turn: [0, 0, Math.PI / 2],
        glow: true,
      },
    )
    for (const x of [-0.4, -0.2, 0.0])
      s.box([w * 0.08, w * 0.22, w * 0.02], [x * w, w * 0.14, w * 0.255], p.glow, {
        glow: true,
      })
  },
  // 시계탑: 높은 몸통, 네 면에 빛나는 시계, 뾰족한 지붕
  clocktower(s, w, p) {
    s.box([w * 0.9, w * 0.3, w * 0.9], [0, 0, 0], p.wallAccent)
    s.box([w * 0.7, w * 2.1, w * 0.7], [0, w * 0.3, 0], p.wall)
    s.box([w * 0.84, w * 0.6, w * 0.84], [0, w * 2.3, 0], p.wallAccent)
    for (const [x, z, turn] of [
      [w * 0.425, 0, Math.PI / 2],
      [0, w * 0.425, 0],
    ] as const) {
      s.add(new CylinderGeometry(w * 0.24, w * 0.24, w * 0.03, 16), [x, w * 2.6, z], p.glow, {
        turn: [turn === 0 ? Math.PI / 2 : 0, 0, turn],
        glow: true,
      })
    }
    s.add(new CylinderGeometry(0, w * 0.62, w * 0.6, 4), [0, w * 3.2, 0], p.roof, {
      turn: [0, Math.PI / 4, 0],
    })
    for (const x of [-0.18, 0.18])
      s.box([w * 0.02, w * 0.3, w * 0.12], [w * 0.351, w * (1 + Math.abs(x)), x * w], p.glow, {
        glow: true,
      })
  },
  // 철탑: 넓게 벌린 네 다리가 두 단의 전망대를 지나 가는 첨탑으로 모인다.
  irontower(s, w, p) {
    const c = p.trim
    lattice(s, w * 0.48, w * 0.2, 0, w * 1.05, w * 0.07, c)
    s.box([w * 0.56, w * 0.07, w * 0.56], [0, w * 1.02, 0], p.roof)
    lattice(s, w * 0.2, w * 0.09, w * 1.09, w * 2.25, w * 0.05, c)
    s.box([w * 0.28, w * 0.06, w * 0.28], [0, w * 2.22, 0], p.roof)
    lattice(s, w * 0.09, w * 0.03, w * 2.28, w * 3.05, w * 0.04, c, false)
    s.add(new CylinderGeometry(w * 0.01, w * 0.02, w * 0.3, 4), [0, w * 3.15, 0], c)
    s.add(new IcosahedronGeometry(w * 0.04, 0), [0, w * 3.3, 0], p.glow, { glow: true })
    // 첫 단 아래의 아치
    s.add(new TorusGeometry(w * 0.3, w * 0.025, 4, 12, Math.PI), [w * 0.48, w * 0.55, 0], c, {
      turn: [0, Math.PI / 2, 0],
    })
    s.add(new TorusGeometry(w * 0.3, w * 0.025, 4, 12, Math.PI), [0, w * 0.55, w * 0.48], c)
  },
  // 관람차의 받침대(바퀴는 monumentRotor에서 돌린다)
  ferris(s, w, p) {
    const hub = w * 0.6
    for (const x of [-0.18, 0.18])
      for (const z of [-0.32, 0.32])
        strut(s, [x * w, 0, z * w], [x * w * 0.4, hub, 0], w * 0.05, p.trim)
    s.box([w * 0.5, w * 0.06, w * 0.5], [0, 0, 0], p.roof)
    s.box([w * 0.22, w * 0.18, w * 0.3], [w * 0.1, 0, w * 0.4], p.wallAccent)
  },
  // 벽돌 공장: 톱니 지붕과 높은 굴뚝 두 개, 창 띠
  factory(s, w, p) {
    s.box([w, w * 0.42, w * 0.72], [0, 0, 0], p.trunk)
    for (let i = 0; i < 3; i++)
      s.wedge(
        [w * 0.33, w * 0.2, w * 0.72],
        [(i - 1) * w * 0.33, w * 0.42, 0],
        i % 2 ? p.roof : p.wallAccent,
      )
    for (const x of [-0.4, -0.13, 0.13, 0.4])
      s.box([w * 0.14, w * 0.14, w * 0.02], [x * w, w * 0.18, w * 0.365], p.glow, {
        glow: true,
      })
    for (const [x, h] of [
      [-0.32, 1.3],
      [-0.1, 1.05],
    ] as const) {
      s.add(
        new CylinderGeometry(w * 0.06, w * 0.08, w * h, 8),
        [x * w, (w * h) / 2, -w * 0.22],
        p.wallAccent,
      )
      s.add(
        new CylinderGeometry(w * 0.07, w * 0.07, w * 0.06, 8),
        [x * w, w * h - w * 0.1, -w * 0.22],
        p.trim,
      )
    }
  },
  // 방송 송신탑: 세 다리, 가는 몸통, 빛나는 전망대, 꼭대기 안테나와 빨간 불빛
  radiotower(s, w, p) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6
      strut(
        s,
        [Math.cos(a) * w * 0.32, 0, Math.sin(a) * w * 0.32],
        [0, w * 0.9, 0],
        w * 0.07,
        p.trim,
      )
    }
    s.add(
      new CylinderGeometry(w * 0.06, w * 0.1, w * 2.2, 8),
      [0, w * 1.1 + w * 0.5, 0],
      p.wall,
    )
    s.add(new CylinderGeometry(w * 0.3, w * 0.22, w * 0.28, 12), [0, w * 2.4, 0], p.wallAccent)
    s.add(new CylinderGeometry(w * 0.31, w * 0.31, w * 0.07, 12), [0, w * 2.42, 0], p.glow, {
      glow: true,
    })
    s.add(new CylinderGeometry(w * 0.02, w * 0.04, w * 1.1, 6), [0, w * 3.1, 0], p.trim)
    s.add(new IcosahedronGeometry(w * 0.06, 0), [0, w * 3.66, 0], '#ff5a4a', { glow: true })
  },
  // 풍력 발전기의 탑과 발전실(날개는 monumentRotor에서 돌린다)
  turbine(s, w, p) {
    s.add(new CylinderGeometry(w * 0.07, w * 0.12, w * 1.95, 10), [0, w * 0.975, 0], p.wall)
    s.box([w * 0.36, w * 0.14, w * 0.16], [-w * 0.06, w * 1.92, 0], p.wallAccent)
  },
  // 냉각탑: 허리가 잘록한 쌍곡면 탑과 위아래의 띠
  coolingtower(s, w, p) {
    const h = w * 1.25
    const profile = [
      [0.5, 0],
      [0.42, 0.25],
      [0.34, 0.55],
      [0.32, 0.72],
      [0.34, 0.9],
      [0.37, 1],
    ].map(([r, y]) => new Vector2(r! * w, y! * h))
    s.add(new LatheGeometry(profile, 20), [0, 0, 0], p.wall)
    s.add(new CylinderGeometry(w * 0.35, w * 0.35, w * 0.02, 20), [0, h - w * 0.08, 0], p.roof)
    s.add(
      new CylinderGeometry(w * 0.375, w * 0.37, w * 0.08, 20),
      [0, h - w * 0.04, 0],
      p.trunk,
    )
    s.add(new CylinderGeometry(w * 0.5, w * 0.5, w * 0.06, 20), [0, w * 0.03, 0], p.wallAccent)
  },
  // 원자로: 둥근 지붕의 격납 건물과 옆 건물, 빛나는 창
  reactor(s, w, p) {
    const r = w * 0.4
    s.add(new CylinderGeometry(r, r, w * 0.55, 16), [0, w * 0.275, 0], p.wall)
    s.add(
      new SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      [0, w * 0.55, 0],
      p.wall,
    )
    s.add(new CylinderGeometry(r * 1.02, r * 1.02, w * 0.05, 16), [0, w * 0.5, 0], p.trim)
    s.box([w * 0.36, w * 0.32, w * 0.5], [w * 0.3, 0, w * 0.18], p.wallAccent)
    s.box([w * 0.02, w * 0.08, w * 0.3], [w * 0.481, w * 0.16, w * 0.18], p.glow, {
      glow: true,
    })
    s.box([w * 0.14, w * 0.06, w * 0.02], [0, w * 0.3, r + 0.005], p.glow, { glow: true })
  },
  // 원자 조형물: 정육면체 꼭짓점과 가운데의 아홉 구슬을 관으로 잇고 세 다리로 세운다.
  atomium(s, w, p) {
    const center = new Vector3(0, w * 0.78, 0)
    const a = w * 0.26
    // 정육면체를 대각선이 위를 향하게 세운다.
    const tilt = new Quaternion().setFromUnitVectors(new Vector3(1, 1, 1).normalize(), UP)
    const corners: Vector3[] = []
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        for (const z of [-1, 1])
          corners.push(new Vector3(x, y, z).multiplyScalar(a).applyQuaternion(tilt).add(center))
    const at = (v: Vector3): V3 => [v.x, v.y, v.z]
    for (const c of corners) strut(s, at(center), at(c), w * 0.035, p.trim)
    corners.forEach((c, i) =>
      corners.forEach((d, j) => {
        if (j > i && Math.abs(c.distanceTo(d) - a * 2) < 1e-3)
          strut(s, at(c), at(d), w * 0.03, p.trim)
      }),
    )
    for (const c of [center, ...corners])
      s.add(new SphereGeometry(w * 0.1, 10, 7), at(c), p.wall)
    const low = corners.reduce((m, c) => (c.y < m.y ? c : m))
    for (let i = 0; i < 3; i++) {
      const g = (i / 3) * Math.PI * 2
      strut(s, at(low), [Math.cos(g) * w * 0.38, 0, Math.sin(g) * w * 0.38], w * 0.05, p.roof)
    }
    s.add(
      new IcosahedronGeometry(w * 0.05, 0),
      at(corners.reduce((m, c) => (c.y > m.y ? c : m))),
      p.glow,
      {
        glow: true,
      },
    )
  },
  // 송전탑: 위로 좁아지는 철탑과 두 단의 팔, 매달린 애자
  pylon(s, w, p) {
    lattice(s, w * 0.22, w * 0.07, 0, w * 2.2, w * 0.05, p.trim)
    for (const [y, half] of [
      [1.6, 0.5],
      [2.05, 0.36],
    ] as const) {
      s.box([w * 0.04, w * 0.05, w * half * 2], [0, w * y, 0], p.trim, {
        turn: [0, Math.PI / 2, 0],
      })
      for (const x of [-half, half])
        s.add(
          new CylinderGeometry(w * 0.025, w * 0.025, w * 0.18, 6),
          [x * w * 0.95, w * y - w * 0.09, 0],
          p.wall,
        )
    }
    s.add(new IcosahedronGeometry(w * 0.04, 0), [0, w * 2.35, 0], '#ff5a4a', { glow: true })
  },
  // 큰 전파 망원경: 받침, 갈래 받침대, 하늘을 향해 기운 접시와 수신기
  telescope(s, w, p) {
    s.add(new CylinderGeometry(w * 0.26, w * 0.3, w * 0.22, 12), [0, w * 0.11, 0], p.wallAccent)
    for (const z of [-0.18, 0.18])
      s.box([w * 0.1, w * 0.4, w * 0.08], [0, w * 0.22, z * w], p.trim)
    const tilt = 0.7
    s.add(
      new CylinderGeometry(w * 0.5, w * 0.14, w * 0.16, 16),
      [w * 0.04, w * 0.7, 0],
      p.wall,
      { turn: [0, 0, -tilt] },
    )
    const dir = new Vector3(Math.sin(tilt), Math.cos(tilt), 0)
    const focus = new Vector3(w * 0.04, w * 0.7, 0).add(dir.clone().multiplyScalar(w * 0.42))
    for (const z of [-0.3, 0.3])
      strut(
        s,
        [w * 0.04 - w * 0.22, w * 0.62, z * w],
        [focus.x, focus.y, focus.z],
        w * 0.025,
        p.trim,
      )
    s.add(new IcosahedronGeometry(w * 0.06, 0), [focus.x, focus.y, focus.z], p.glow, {
      glow: true,
    })
  },
  // 관제탑: 가는 기둥 위의 넓은 유리 관제실과 안테나
  controltower(s, w, p) {
    s.add(new CylinderGeometry(w * 0.16, w * 0.22, w * 1.6, 10), [0, w * 0.8, 0], p.wall)
    s.add(new CylinderGeometry(w * 0.4, w * 0.3, w * 0.12, 8), [0, w * 1.66, 0], p.wallAccent)
    s.add(new CylinderGeometry(w * 0.4, w * 0.4, w * 0.26, 8), [0, w * 1.85, 0], p.glow, {
      glow: true,
    })
    s.add(new CylinderGeometry(w * 0.3, w * 0.44, w * 0.1, 8), [0, w * 2.03, 0], p.roof)
    s.add(new CylinderGeometry(w * 0.015, w * 0.02, w * 0.3, 6), [0, w * 2.23, 0], p.trim)
  },
}

export function buildMonument(item: Monument, palette: Palette) {
  const s = new Solid()
  PAINT[item.kind](s, item.size, palette)
  return s
}

/** 돌아가는 부분: 관람차 바퀴, 풍차 날개. 축은 x축이고 at은 물체 기준 축의 위치다. */
export function monumentRotor(item: Monument, p: Palette) {
  const w = item.size
  if (item.kind === 'ferris') {
    const s = new Solid()
    const R = w * 0.5
    for (const x of [-0.1, 0.1])
      s.add(new TorusGeometry(R, w * 0.018, 4, 32), [x * w, 0, 0], p.trim, {
        turn: [0, Math.PI / 2, 0],
      })
    const cabins = 10
    for (let i = 0; i < cabins; i++) {
      const a = (i / cabins) * Math.PI * 2
      const [y, z] = [Math.sin(a) * R, Math.cos(a) * R]
      strut(s, [0, 0, 0], [0, y, z], w * 0.014, p.trim)
      s.box(
        [w * 0.14, w * 0.1, w * 0.1],
        [0, y - w * 0.1, z],
        [p.roof, p.glow, p.wallAccent][i % 3]!,
        {
          glow: i % 3 === 1,
        },
      )
    }
    s.add(new CylinderGeometry(w * 0.05, w * 0.05, w * 0.26, 8), [0, 0, 0], p.wallAccent, {
      turn: [0, 0, Math.PI / 2],
    })
    return { geometry: s.build(), at: [0, w * 0.6, 0] as V3, speed: 0.22 }
  }
  if (item.kind === 'turbine') {
    const s = new Solid()
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2
      strut(s, [0, 0, 0], [0, Math.cos(a) * w * 0.9, Math.sin(a) * w * 0.9], w * 0.08, p.wall)
    }
    s.add(new IcosahedronGeometry(w * 0.08, 0), [0, 0, 0], p.wallAccent)
    return { geometry: s.build(), at: [w * 0.14, w * 1.99, 0] as V3, speed: 1.4 }
  }
  return null
}

/** 연기가 피어오르는 곳 (물체 기준) */
export function monumentSmoke(item: Monument): V3[] {
  const w = item.size
  if (item.kind === 'coolingtower') return [[0, w * 1.25, 0]]
  if (item.kind === 'factory') return [[-w * 0.32, w * 1.3, -w * 0.22]]
  return []
}
