import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
  NormalBlending,
  Object3D,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three'
import type { ItemOf } from '../schemas'
import { CAMERA } from './geometry'
import { seeded } from './scatter'

/** 가운데가 밝고 가장자리로 갈수록 사라지는 둥근 빛 */
let softTexture: CanvasTexture | null = null
export function soft() {
  if (softTexture) return softTexture
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const g = canvas.getContext('2d')!
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.55)')
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.14)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gradient
  g.fillRect(0, 0, 128, 128)
  return (softTexture = new CanvasTexture(canvas))
}

/** 네 갈래로 빛나는 별 */
let starTexture: CanvasTexture | null = null
function star() {
  if (starTexture) return starTexture
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const g = canvas.getContext('2d')!
  const core = g.createRadialGradient(32, 32, 0, 32, 32, 14)
  core.addColorStop(0, 'rgba(255,255,255,1)')
  core.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = core
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = 'rgba(255,255,255,0.9)'
  g.beginPath()
  for (const [x, y] of [
    [32, 2],
    [35, 29],
    [62, 32],
    [35, 35],
    [32, 62],
    [29, 35],
    [2, 32],
    [29, 29],
  ])
    g.lineTo(x!, y!)
  g.closePath()
  g.fill()
  return (starTexture = new CanvasTexture(canvas))
}

/** 카메라를 늘 정면으로 바라보는 방향. 카메라는 움직이지 않으므로 한 번만 구한다. */
const FACING = new Quaternion().setFromUnitVectors(
  new Vector3(0, 0, 1),
  new Vector3(...CAMERA).normalize(),
)

/** 나타날 때 0에서 1로 서서히 밝아진다. delay가 null이면 처음부터 밝다. */
export function useFadeIn(delay: number | null, seconds = 1.6) {
  const age = useRef(delay === null ? Infinity : -delay)
  return (delta: number) => {
    if (age.current < seconds) age.current += Math.min(delta, 0.05)
    return Math.min(1, Math.max(0, age.current / seconds))
  }
}

type Ambient<T extends 'glow' | 'sparkles' | 'motes' | 'comet' | 'orb'> = {
  item: ItemOf<T>
  still: boolean
  appearAfter: number | null
}

/** 바닥에 번지며 숨 쉬는 빛 */
export function Glow({ item, still, appearAfter }: Ambient<'glow'>) {
  const mesh = useRef<Mesh>(null)
  const fade = useFadeIn(still ? null : appearAfter, 2.4)
  const phase = useMemo(() => item.at[0] * 1.3 + item.at[1] * 0.7, [item.at])
  useFrame(({ clock }, delta) => {
    if (!mesh.current) return
    const t = still ? 0 : clock.elapsedTime
    const breath = 0.86 + Math.sin(t * 0.45 + phase) * 0.14
    ;(mesh.current.material as MeshBasicMaterial).opacity = item.strength * breath * fade(delta)
    mesh.current.scale.setScalar(1 + Math.sin(t * 0.3 + phase) * 0.04)
  })
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} position-y={0.03}>
      <planeGeometry args={[item.size, item.size]} />
      <meshBasicMaterial
        map={soft()}
        color={item.color}
        transparent
        opacity={0}
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  )
}

/** 저마다 다른 박자로 반짝이는 별 무리 */
export function Sparkles({ item, still, appearAfter }: Ambient<'sparkles'>) {
  const mesh = useRef<InstancedMesh>(null)
  const fade = useFadeIn(still ? null : appearAfter)
  const stars = useMemo(() => {
    const random = seeded(item.seed)
    return Array.from({ length: item.count }, () => {
      const a = random() * Math.PI * 2
      const r = Math.sqrt(random()) * item.radius
      return {
        at: new Vector3(Math.cos(a) * r, item.lift + random() * 0.2, Math.sin(a) * r),
        size: item.size * (0.45 + random() * 0.9),
        speed: 0.8 + random() * 2.2,
        phase: random() * Math.PI * 2,
        tone: 0.65 + random() * 0.35,
      }
    })
  }, [item])
  useLayoutEffect(() => {
    if (!mesh.current) return
    const base = new Color(item.color)
    stars.forEach((s, i) => mesh.current!.setColorAt(i, base.clone().multiplyScalar(s.tone)))
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
  }, [stars, item.color])
  const dummy = useMemo(() => new Object3D(), [])
  useFrame(({ clock }, delta) => {
    if (!mesh.current) return
    const shown = fade(delta)
    const t = clock.elapsedTime
    stars.forEach((s, i) => {
      const twinkle = still ? 0.8 : 0.35 + 0.65 * Math.abs(Math.sin(t * s.speed + s.phase)) ** 3
      dummy.position.copy(s.at)
      dummy.quaternion.copy(FACING)
      dummy.scale.setScalar(Math.max(0.001, s.size * twinkle * shown))
      dummy.updateMatrix()
      mesh.current!.setMatrixAt(i, dummy.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, item.count]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={star()}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
      />
    </instancedMesh>
  )
}

/** 천천히 떠올랐다가 사라지는 빛 입자 */
export function Motes({ item, still, appearAfter }: Ambient<'motes'>) {
  const mesh = useRef<InstancedMesh>(null)
  const fade = useFadeIn(still ? null : appearAfter)
  const motes = useMemo(() => {
    const random = seeded(item.seed)
    return Array.from({ length: item.count }, () => {
      const a = random() * Math.PI * 2
      const r = Math.sqrt(random()) * item.radius
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        rise: 0.15 + random() * 0.25,
        start: random(),
        sway: random() * Math.PI * 2,
        size: 0.12 + random() * 0.16,
      }
    })
  }, [item])
  const dummy = useMemo(() => new Object3D(), [])
  useFrame(({ clock }, delta) => {
    if (!mesh.current) return
    const shown = fade(delta)
    const t = still ? 0 : clock.elapsedTime
    motes.forEach((m, i) => {
      const life = (m.start + t * m.rise * 0.18) % 1
      dummy.position.set(
        m.x + Math.sin(t * 0.6 + m.sway) * 0.25,
        0.2 + life * 4,
        m.z + Math.cos(t * 0.5 + m.sway) * 0.25,
      )
      dummy.quaternion.copy(FACING)
      dummy.scale.setScalar(Math.max(0.001, m.size * Math.sin(life * Math.PI) * shown))
      dummy.updateMatrix()
      mesh.current!.setMatrixAt(i, dummy.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, item.count]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={soft()}
        color={item.color}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
      />
    </instancedMesh>
  )
}

const TAIL = 7

/** 꼬리를 길게 끌며 하늘을 가로지르는 혜성 */
export function Comet({ item, still, appearAfter }: Ambient<'comet'>) {
  const group = useRef<Group>(null)
  const fade = useFadeIn(still ? null : appearAfter, 0.8)
  const [from, to] = useMemo(
    () => [
      new Vector3(item.from[0], item.lift, item.from[1]),
      new Vector3(item.to[0], item.lift, item.to[1]),
    ],
    [item],
  )
  const point = useMemo(() => new Vector3(), [])
  useFrame(({ clock }, delta) => {
    if (!group.current) return
    const shown = fade(delta)
    // 한 주기 중 앞의 40% 동안만 지나가고 나머지는 쉰다.
    const cycle = still ? 0.2 : ((clock.elapsedTime + item.offset) % item.period) / item.period
    const run = cycle / 0.4
    group.current.visible = run < 1 && shown > 0
    group.current.children.forEach((child, i) => {
      const lag = i * 0.022
      point.lerpVectors(from, to, Math.max(0, run - lag))
      child.position.copy(point)
      child.quaternion.copy(FACING)
      const size = (i === 0 ? 0.9 : 0.55 * (1 - i / (TAIL + 1))) * shown
      child.scale.setScalar(Math.max(0.001, size * Math.sin(Math.min(1, run) * Math.PI) ** 0.3))
    })
  })
  return (
    <group ref={group} visible={false}>
      {Array.from({ length: TAIL + 1 }, (_, i) => (
        <mesh key={i}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={i === 0 ? star() : soft()}
            color={item.color}
            transparent
            opacity={i === 0 ? 1 : 0.7}
            depthWrite={false}
            blending={AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  )
}

/** 목성·토성처럼 굵기가 다른 가로 띠. 같은 색 조합은 한 번만 그린다. */
const banded = new Map<string, CanvasTexture>()
function bands(color: string, band: string) {
  const key = color + band
  const ready = banded.get(key)
  if (ready) return ready
  const canvas = document.createElement('canvas')
  canvas.width = 8
  canvas.height = 64
  const g = canvas.getContext('2d')!
  g.fillStyle = color
  g.fillRect(0, 0, 8, 64)
  g.fillStyle = band
  for (const [y, h] of [
    [9, 4],
    [18, 7],
    [30, 3],
    [37, 8],
    [50, 4],
  ])
    g.fillRect(0, y!, 8, h!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  banded.set(key, texture)
  return texture
}

/** 떠서 천천히 도는 작은 행성과 그 둘레의 빛 */
export function Orb({ item, still }: Omit<Ambient<'orb'>, 'appearAfter'>) {
  const body = useRef<Group>(null)
  useFrame((_, delta) => {
    if (body.current && !still) body.current.rotation.y += Math.min(delta, 0.05) * 0.25
  })
  return (
    <group position-y={item.size / 2}>
      <group ref={body}>
        {item.bands ? (
          // 가로 띠를 두른 큰 가스 행성
          <mesh castShadow rotation-z={0.18}>
            <sphereGeometry args={[item.size / 2, 28, 18]} />
            <meshLambertMaterial map={bands(item.color, item.bands)} />
          </mesh>
        ) : (
          <mesh castShadow>
            <icosahedronGeometry args={[item.size / 2, 1]} />
            <meshLambertMaterial color={item.color} flatShading />
          </mesh>
        )}
        {item.ring && (
          <mesh rotation={[Math.PI / 2 - 0.35, 0, 0.2]}>
            <ringGeometry args={[item.size * 0.68, item.size * 0.9, 32]} />
            <meshBasicMaterial color={item.ring} side={2} transparent opacity={0.85} />
          </mesh>
        )}
      </group>
      <mesh quaternion={FACING}>
        <planeGeometry args={[item.size * 2.6, item.size * 2.6]} />
        <meshBasicMaterial
          map={soft()}
          color={item.color}
          transparent
          opacity={0.35}
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

const SHARDS = 10

/**
 * 새로 생긴 것이 자리를 잡을 때 터지는 빛과 반짝임. ground면 바닥에 먼지 고리도 퍼진다.
 * delay초 뒤에 시작해서 1초 남짓 지나면 사라진다.
 */
export function Burst({
  delay,
  color,
  dust,
  size,
}: {
  delay: number
  color: string
  dust: string | null
  size: number
}) {
  const group = useRef<Group>(null)
  const age = useRef(-delay)
  // 밝은 낮의 땅에서는 더하는 빛이 묻히므로 따뜻한 색을 그대로 얹는다.
  const blending = dust ? NormalBlending : AdditiveBlending
  const directions = useMemo(() => {
    const random = seeded(Math.round(delay * 1000) + 7)
    return Array.from({ length: SHARDS }, (_, i) => {
      const a = (i / SHARDS) * Math.PI * 2 + random() * 0.4
      return new Vector3(Math.cos(a), 0.6 + random() * 0.9, Math.sin(a)).multiplyScalar(
        0.8 + random() * 0.6,
      )
    })
  }, [delay])
  useFrame((_, delta) => {
    const root = group.current
    if (!root) return
    age.current += Math.min(delta, 0.05)
    const t = age.current
    root.visible = t >= 0 && t < 1.3
    if (!root.visible) return
    const [flash, ring, ...shards] = root.children as Mesh[]
    // 확 퍼졌다가 사라지는 빛
    const f = Math.min(1, t / 0.5)
    flash!.scale.setScalar(size * (0.4 + f * 2.2))
    ;(flash!.material as MeshBasicMaterial).opacity = (1 - f) ** 2 * (dust ? 0.7 : 0.9)
    // 바닥을 따라 넓게 퍼지는 고리
    const r = Math.min(1, t / 0.8)
    ring!.scale.setScalar(size * (0.5 + r * 1.8))
    ;(ring!.material as MeshBasicMaterial).opacity = dust ? (1 - r) * 0.55 : 0
    // 사방으로 튀었다가 떨어지며 사라지는 반짝임
    shards.forEach((shard, i) => {
      const d = directions[i]!
      const s = Math.min(1, t / 1.1)
      shard.position.set(
        d.x * s * size * 1.6,
        d.y * s * size * 1.4 - s * s * 0.8 + 0.3,
        d.z * s * size * 1.6,
      )
      shard.quaternion.copy(FACING)
      shard.scale.setScalar(Math.max(0.001, 0.4 * (1 - s)))
    })
  })
  return (
    <group ref={group} visible={false}>
      <mesh quaternion={FACING} position-y={size * 0.5}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={soft()}
          color={color}
          transparent
          opacity={0}
          depthWrite={false}
          blending={blending}
          toneMapped={false}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.04}>
        <ringGeometry args={[0.42, 0.5, 40]} />
        <meshBasicMaterial color={dust ?? color} transparent opacity={0} depthWrite={false} />
      </mesh>
      {directions.map((_, i) => (
        <mesh key={i}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={star()}
            color={color}
            transparent
            depthWrite={false}
            blending={blending}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  )
}
