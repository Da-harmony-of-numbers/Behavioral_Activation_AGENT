import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  CanvasTexture,
  type Mesh,
  type MeshBasicMaterial,
  NormalBlending,
  SRGBColorSpace,
} from 'three'
import type { ItemOf } from '../schemas'
import { useFadeIn } from './ambient'
import { CAMERA } from './geometry'
import { seeded } from './scatter'

type Landmark = ItemOf<'landmark'>
type Kind = Landmark['kind']
type Paint = (g: CanvasRenderingContext2D, color: string, accent: string) => void

const SIDE = 512
const C = SIDE / 2

/** 바닥에 누운 그림이 화면에서 찌그러져 보이지 않도록 깊이 방향으로 늘리는 비율 */
const STRETCH = Math.hypot(...CAMERA) / CAMERA[1]

/** 가운데가 밝고 가장자리로 사라지는 둥근 빛을 찍는다. */
function blob(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  a = 1,
) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, r)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, 'transparent')
  g.globalAlpha = a
  g.fillStyle = gradient
  g.fillRect(x - r, y - r, r * 2, r * 2)
  g.globalAlpha = 1
}

/** 네 갈래 빛살이 있는 밝은 별 */
function spark(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  blob(g, x, y, r, color)
  blob(g, x, y, r * 0.35, '#ffffff')
  g.fillStyle = color
  g.globalAlpha = 0.8
  for (const [w, h] of [
    [r * 2.4, r * 0.08],
    [r * 0.08, r * 2.4],
  ]) {
    g.beginPath()
    g.ellipse(x, y, w!, h!, 0, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
}

/**
 * 천체마다 캔버스에 한 번 그리는 방법. 바깥으로 갈수록 투명해져 하늘에 자연스럽게 녹는다.
 * 그림의 위쪽이 화면 위쪽이다.
 */
const PAINT: Record<Kind, Paint> = {
  // 말머리 성운: 붉게 빛나는 가스 앞으로 어두운 먼지 구름이 말 머리 모양으로 솟아 있다.
  nebula(g, color, accent) {
    blob(g, C, C - 30, C, color, 0.9)
    blob(g, C + 60, C - 90, C * 0.6, accent, 0.5)
    const random = seeded(5)
    for (let i = 0; i < 40; i++)
      blob(g, random() * SIDE, random() * SIDE * 0.7, 20 + random() * 50, color, 0.18)
    g.fillStyle = 'rgba(14, 12, 30, 0.94)'
    g.beginPath()
    g.moveTo(0, SIDE)
    g.lineTo(0, 380)
    g.bezierCurveTo(60, 360, 120, 372, 170, 360)
    // 목 앞쪽에서 주둥이로
    g.bezierCurveTo(196, 330, 206, 290, 200, 250)
    g.bezierCurveTo(176, 246, 150, 236, 136, 222)
    g.bezierCurveTo(124, 212, 126, 196, 140, 190)
    // 이마와 귀
    g.bezierCurveTo(170, 176, 196, 158, 214, 140)
    g.lineTo(222, 112)
    g.lineTo(236, 136)
    // 갈기와 목 뒤
    g.bezierCurveTo(270, 140, 292, 170, 296, 214)
    g.bezierCurveTo(300, 270, 316, 330, 360, 360)
    g.bezierCurveTo(410, 372, 470, 356, SIDE, 372)
    g.lineTo(SIDE, SIDE)
    g.closePath()
    g.fill()
    // 아래쪽 먼지 구름이 바깥으로 흐려지게 지운다.
    g.globalCompositeOperation = 'destination-in'
    const fade = g.createRadialGradient(C, C, C * 0.55, C, C, C)
    fade.addColorStop(0, 'rgba(0,0,0,1)')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = fade
    g.fillRect(0, 0, SIDE, SIDE)
    g.globalCompositeOperation = 'source-over'
    spark(g, 380, 96, 26, '#ffffff')
  },
  // 오리온 대성운처럼 여러 빛깔이 번진 가스 구름과 가운데의 어린 별들
  cloud(g, color, accent) {
    const random = seeded(11)
    for (let i = 0; i < 26; i++) {
      const a = random() * Math.PI * 2
      const r = random() * C * 0.55
      blob(
        g,
        C + Math.cos(a) * r,
        C + Math.sin(a) * r,
        60 + random() * 90,
        i % 3 ? color : accent,
        0.35,
      )
    }
    blob(g, C, C, 110, '#ffffff', 0.5)
    for (const [x, y] of [
      [C - 14, C - 6],
      [C + 12, C + 4],
      [C + 2, C - 18],
      [C - 4, C + 16],
    ])
      spark(g, x!, y!, 14, '#ffffff')
  },
  // 소용돌이 팔이 두 개인 은하. 바깥 팔은 color, 가운데는 accent로 빛난다.
  galaxy(g, color, accent) {
    const random = seeded(17)
    blob(g, C, C, C * 0.9, color, 0.35)
    for (let i = 0; i < 2600; i++) {
      const arm = i % 2
      const t = random()
      const angle = arm * Math.PI + t * 4.2 + (random() - 0.5) * 0.5
      const radius = 18 + t * (C - 40) + (random() - 0.5) * 22
      const x = C + Math.cos(angle) * radius
      const y = C + Math.sin(angle) * radius
      g.globalAlpha = 0.25 + random() * 0.5
      g.fillStyle = random() < 0.15 ? '#ffffff' : random() < 0.5 ? color : accent
      const r = 1 + random() * 2.4
      g.fillRect(x - r / 2, y - r / 2, r, r)
    }
    g.globalAlpha = 1
    blob(g, C, C, 120, accent, 0.9)
    blob(g, C, C, 46, '#ffffff', 0.9)
  },
  // 서로 도는 두 별. 그림을 돌리면 두 별이 공전한다.
  binary(g, color, accent) {
    blob(g, C, C, C * 0.8, color, 0.25)
    spark(g, C - 110, C, 70, color)
    spark(g, C + 130, C, 52, accent)
  },
  // 표면이 얼룩진 붉은 초거성
  giant(g, color, accent) {
    blob(g, C, C, C, color, 0.5)
    const random = seeded(23)
    g.save()
    g.beginPath()
    g.arc(C, C, C * 0.48, 0, Math.PI * 2)
    g.clip()
    g.fillStyle = color
    g.fillRect(0, 0, SIDE, SIDE)
    for (let i = 0; i < 40; i++)
      blob(
        g,
        C + (random() - 0.5) * C,
        C + (random() - 0.5) * C,
        30 + random() * 50,
        accent,
        0.45,
      )
    g.restore()
    blob(g, C - 40, C - 40, C * 0.35, '#ffffff', 0.35)
  },
  // 플레이아데스처럼 푸른 별 여럿과 그 둘레의 옅은 안개
  cluster(g, color, accent) {
    blob(g, C, C, C * 0.85, accent, 0.35)
    for (const [x, y, r] of [
      [C - 120, C - 60, 40],
      [C - 30, C - 120, 32],
      [C + 70, C - 50, 46],
      [C + 150, C + 40, 30],
      [C + 10, C + 60, 36],
      [C - 90, C + 110, 26],
      [C + 90, C + 140, 22],
    ])
      spark(g, x!, y!, r!, color)
  },
  // 작은 바위가 띠를 이룬 소행성대. 그림을 돌리면 띠가 흐른다.
  belt(g, color, accent) {
    const random = seeded(29)
    for (let i = 0; i < 900; i++) {
      const a = random() * Math.PI * 2
      const r = C * (0.62 + (random() + random() - 1) * 0.22)
      const x = C + Math.cos(a) * r
      const y = C + Math.sin(a) * r
      const s = 2 + random() * 5
      g.fillStyle = random() < 0.3 ? accent : color
      g.globalAlpha = 0.5 + random() * 0.5
      g.fillRect(x - s / 2, y - s / 2, s, s)
    }
    g.globalAlpha = 1
  },
  // 은하가 실처럼 이어진 거대 구조. 매듭마다 은하 무리가 빛난다.
  web(g, color, accent) {
    const random = seeded(31)
    const knots = Array.from({ length: 22 }, () => {
      const a = random() * Math.PI * 2
      const r = Math.sqrt(random()) * C * 0.85
      return [C + Math.cos(a) * r, C + Math.sin(a) * r] as const
    })
    g.strokeStyle = color
    g.lineCap = 'round'
    knots.forEach(([ax, ay], i) => {
      const near = knots
        .map(([bx, by], j) => ({ j, d: Math.hypot(bx - ax, by - ay) }))
        .filter((n) => n.j !== i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3)
      for (const { j } of near) {
        const [bx, by] = knots[j]!
        g.globalAlpha = 0.35
        g.lineWidth = 4 + random() * 6
        g.beginPath()
        g.moveTo(ax, ay)
        g.quadraticCurveTo(
          (ax + bx) / 2 + (random() - 0.5) * 60,
          (ay + by) / 2 + (random() - 0.5) * 60,
          bx,
          by,
        )
        g.stroke()
      }
    })
    g.globalAlpha = 1
    for (const [x, y] of knots) blob(g, x, y, 24 + random() * 30, accent, 0.9)
    g.globalCompositeOperation = 'destination-in'
    const fade = g.createRadialGradient(C, C, C * 0.6, C, C, C)
    fade.addColorStop(0, 'rgba(0,0,0,1)')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = fade
    g.fillRect(0, 0, SIDE, SIDE)
    g.globalCompositeOperation = 'source-over'
  },
  // 관측할 수 있는 우주의 끝에서 오는 태초의 빛: 따뜻한 얼룩이 고르게 번진 빛의 벽
  dawn(g, color, accent) {
    const random = seeded(37)
    blob(g, C, C, C, color, 0.8)
    for (let i = 0; i < 140; i++) {
      const a = random() * Math.PI * 2
      const r = Math.sqrt(random()) * C * 0.8
      blob(
        g,
        C + Math.cos(a) * r,
        C + Math.sin(a) * r,
        18 + random() * 40,
        random() < 0.5 ? accent : color,
        0.3,
      )
    }
  },
}

/** 같은 그림은 한 번만 그린다. */
const painted = new Map<string, CanvasTexture>()
function paint(kind: Kind, color: string, accent: string) {
  const key = `${kind}${color}${accent}`
  const ready = painted.get(key)
  if (ready) return ready
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  PAINT[kind](canvas.getContext('2d')!, color, accent)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  painted.set(key, texture)
  return texture
}

/** 천천히 도는 것: 그림을 돌려 공전하거나 흐르게 한다(1초에 도는 각도). */
const SPIN: Partial<Record<Kind, number>> = { binary: 0.5, belt: 0.04, galaxy: 0.02 }
/** 어두운 부분이 있어 빛을 더하지 않고 그대로 얹는 것 */
const OPAQUE: Partial<Record<Kind, true>> = { nebula: true, belt: true }

type LandmarkProps = { item: Landmark; still: boolean; appearAfter: number | null }

/**
 * 하늘 멀리 보이는 천체. 바닥에 눕힌 그림을 화면 방향에 맞추고 깊이 방향으로 늘려서
 * 화면에서는 똑바로 보이게 한다. 우주선은 그 위에 떠 있으므로 천체가 우주선 뒤로 지나간다.
 */
export function Landmark({ item, still, appearAfter }: LandmarkProps) {
  const mesh = useRef<Mesh>(null)
  const fade = useFadeIn(still ? null : appearAfter, 3)
  const texture = useMemo(() => {
    const source = paint(item.kind, item.color, item.accent ?? item.color)
    // 돌리는 것은 그림을 따로 두어 다른 천체와 돌림 각도를 나누지 않는다.
    if (!SPIN[item.kind]) return source
    const own = source.clone()
    own.center.set(0.5, 0.5)
    return own
  }, [item.kind, item.color, item.accent])
  useEffect(
    () => () => {
      if (SPIN[item.kind]) texture.dispose()
    },
    [texture, item.kind],
  )
  const phase = item.at[0] * 0.9 + item.at[1] * 0.4
  useFrame(({ clock }, delta) => {
    if (!mesh.current) return
    const t = still ? 0 : clock.elapsedTime
    const breath = 0.88 + Math.sin(t * 0.5 + phase) * 0.12
    ;(mesh.current.material as MeshBasicMaterial).opacity = item.strength * breath * fade(delta)
    const spin = SPIN[item.kind]
    if (spin) texture.rotation = t * spin
    if (item.kind === 'giant') mesh.current.scale.x = item.size * (1 + Math.sin(t * 0.8) * 0.04)
  })
  return (
    // 그림의 가로를 화면 가로에, 세로를 화면 위쪽에 맞춘다. 자리는 WorldItem이 잡는다.
    <group position-y={item.lift} rotation-y={Math.PI / 4}>
      <mesh
        ref={mesh}
        rotation-x={-Math.PI / 2}
        scale={[item.size, item.size * STRETCH * (1 - item.tilt * 0.75), 1]}
        renderOrder={-1}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={texture}
          transparent
          opacity={0}
          depthWrite={false}
          blending={OPAQUE[item.kind] ? NormalBlending : AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}
