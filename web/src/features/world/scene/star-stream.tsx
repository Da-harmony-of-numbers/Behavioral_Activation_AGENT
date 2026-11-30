import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  Color,
  type InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three'
import { useWorldStore } from '../world-store'
import { soft } from './ambient'
import { CAMERA } from './geometry'
import { seeded } from './scatter'

/**
 * 배가 나아가는 동안 배 아래로 흘러 지나가는 별빛. 화면 오른쪽으로 가는 배를 기준으로 별은 왼쪽으로 흐르고,
 * 가까운 층일수록 빠르고 길게 늘어난다. 배는 제자리에 있어도 계속 나아가는 것처럼 보인다.
 */
const LAYERS = [
  // [개수, 빠르기 배율, 길이, 굵기, 높이, 밝기]
  [70, 0.35, 0.3, 0.12, 0.08, 0.6],
  [45, 1, 1, 0.15, 0.25, 0.85],
  [18, 2.2, 2.6, 0.18, 0.5, 1],
] as const
/** 화면 가로로 흐르는 범위. 넘어가면 반대쪽에서 다시 나온다. */
const SPAN = 17
/** 바닥에 누운 그림이 화면에서 찌그러져 보이지 않게 깊이 방향으로 늘리는 비율 */
const STRETCH = Math.hypot(...CAMERA) / CAMERA[1]
/** 발사할 때 별빛이 빨라지는 배율 */
const SURGE = 6

type Streak = {
  across: number
  depth: number
  lift: number
  speed: number
  length: number
  width: number
}

/** 화면 기준 [가로, 깊이]를 월드 좌표로 */
const world = (across: number, depth: number, y: number, out: Vector3) =>
  out.set((across - depth) * Math.SQRT1_2, y, (-across - depth) * Math.SQRT1_2)

// 바닥에 눕혀 화면 가로를 따라 길게 놓는다.
const LYING = new Quaternion()
  .setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 4)
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2))

export function StarStream({
  speed,
  colors,
  still,
}: {
  speed: number
  colors: string[]
  still: boolean
}) {
  const mesh = useRef<InstancedMesh>(null)
  const launching = useWorldStore((state) => state.launching)
  const streaks = useMemo(() => {
    const random = seeded(77)
    return LAYERS.flatMap(([count, pace, length, width, lift]) =>
      Array.from({ length: count }, (): Streak => ({
        across: (random() - 0.5) * SPAN,
        depth: (random() - 0.5) * 30,
        lift: lift + random() * 0.05,
        speed: pace * (0.7 + random() * 0.6),
        length: length * (0.6 + random() * 0.8),
        width,
      })),
    )
  }, [])
  const total = streaks.length
  useLayoutEffect(() => {
    if (!mesh.current) return
    const random = seeded(91)
    let i = 0
    LAYERS.forEach(([count, , , , , bright]) => {
      for (let n = 0; n < count; n++, i++)
        mesh.current!.setColorAt(
          i,
          new Color(colors[Math.floor(random() * colors.length)]!).multiplyScalar(bright),
        )
    })
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
  }, [colors])

  const matrix = useMemo(() => new Matrix4(), [])
  const at = useMemo(() => new Vector3(), [])
  const size = useMemo(() => new Vector3(), [])
  const boost = useRef(1)
  useFrame((_, frame) => {
    if (!mesh.current) return
    const delta = still ? 0 : Math.min(frame, 0.1)
    // 발사하면 점점 빨라지고, 끝나면 천천히 원래대로 돌아온다.
    const target = launching ? SURGE : 1
    boost.current += (target - boost.current) * (1 - Math.exp(-(launching ? 0.8 : 2) * delta))
    const stretch = 1 + (boost.current - 1) * 0.6
    streaks.forEach((s, i) => {
      s.across -= s.speed * speed * boost.current * delta
      if (s.across < -SPAN / 2) s.across += SPAN
      world(s.across, s.depth, s.lift, at)
      size.set(s.length * stretch * Math.min(1, speed / 1.5 + 0.4), s.width * STRETCH, 1)
      matrix.compose(at, LYING, size)
      mesh.current!.setMatrixAt(i, matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, total]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={soft()}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
      />
    </instancedMesh>
  )
}
