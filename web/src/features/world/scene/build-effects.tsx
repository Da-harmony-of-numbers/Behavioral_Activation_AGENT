import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, type Group, type Mesh, type MeshBasicMaterial } from 'three'
import type { Box } from './geometry'

type Timing = {
  /** 시작까지 기다리는 시간(초) */
  delay: number
  /** 짓는 연출 전체 시간(초) */
  span: number
  /** 연출 중 이 비율이 지나면 사라진다. */
  until: number
}

/** 시작부터 지난 시간에 따라 0→1→0으로 바뀌는 보이는 정도와 진행 비율을 준다. */
function useShown({ delay, span, until }: Timing) {
  const age = useRef(-delay)
  return (delta: number) => {
    age.current += Math.min(delta, 0.05)
    const t = age.current / span
    if (t < 0 || t > until + 0.25) return { shown: 0, t }
    const rise = Math.min(1, t / 0.12)
    const fall = t > until ? 1 - (t - until) / 0.25 : 1
    return { shown: Math.max(0, Math.min(rise, fall)), t }
  }
}

const POLE = 0.12
const WOOD = '#9a6b3c'

/**
 * 건물을 짓는 동안 둘레에 서는 비계. 기둥이 먼저 서고 가로대가 층마다 놓였다가, 다 지으면 걷힌다.
 * box는 물건 자리를 원점으로 한 상자다(돌리지 않은 방향).
 */
export function Scaffold({ box, ...timing }: Timing & { box: Box }) {
  const group = useRef<Group>(null)
  const shown = useShown(timing)
  const { poles, rails } = useMemo(() => {
    const pad = 0.12
    const [x0, x1] = [box.minX - pad, box.maxX + pad]
    const [z0, z1] = [box.minZ - pad, box.maxZ + pad]
    const h = Math.max(0.6, box.maxY - box.minY + 0.15)
    const corners = [
      [x0, z0],
      [x1, z0],
      [x0, z1],
      [x1, z1],
    ] as const
    const levels = Math.max(1, Math.round(h / 0.6))
    const rails: { at: [number, number, number]; size: [number, number, number] }[] = []
    for (let i = 1; i <= levels; i++) {
      const y = box.minY + (h * i) / levels
      rails.push({ at: [(x0 + x1) / 2, y, z0], size: [x1 - x0, POLE, POLE] })
      rails.push({ at: [(x0 + x1) / 2, y, z1], size: [x1 - x0, POLE, POLE] })
      rails.push({ at: [x0, y, (z0 + z1) / 2], size: [POLE, POLE, z1 - z0] })
      rails.push({ at: [x1, y, (z0 + z1) / 2], size: [POLE, POLE, z1 - z0] })
    }
    return {
      poles: corners.map(([x, z]) => ({ at: [x, box.minY, z] as const, h })),
      rails,
    }
  }, [box])
  useFrame((_, delta) => {
    const root = group.current
    if (!root) return
    const { shown: s, t } = shown(delta)
    root.visible = s > 0
    if (!root.visible) return
    // 기둥이 먼저 솟고, 가로대는 아래층부터 차례로 놓인다.
    const grow = Math.min(1, t / 0.2)
    root.children.forEach((child, i) => {
      const mesh = child as Mesh
      ;(mesh.material as MeshBasicMaterial).opacity = s
      if (i < poles.length) {
        // 바닥에서부터 솟는다.
        mesh.scale.y = Math.max(0.001, grow)
        mesh.position.y = poles[i]!.at[1] + (poles[i]!.h * grow) / 2
      } else {
        const order = (i - poles.length) / Math.max(1, rails.length)
        mesh.visible = t > 0.08 + order * 0.25
      }
    })
  })
  return (
    <group ref={group} visible={false}>
      {poles.map((pole, i) => (
        <mesh key={`p${i}`} position={[...pole.at]}>
          <boxGeometry args={[POLE, pole.h, POLE]} />
          <meshBasicMaterial color={WOOD} transparent opacity={0} />
        </mesh>
      ))}
      {rails.map((rail, i) => (
        <mesh key={`r${i}`} position={rail.at}>
          <boxGeometry args={rail.size} />
          <meshBasicMaterial color={WOOD} transparent opacity={0} />
        </mesh>
      ))}
    </group>
  )
}

const BEAM_HEIGHT = 9

/** 하늘에서 내리비치는 빛기둥. 처음에는 넓다가 가늘어지며 사라진다. */
export function Beam({ width, color, ...timing }: Timing & { width: number; color: string }) {
  const mesh = useRef<Mesh>(null)
  const shown = useShown(timing)
  useFrame((_, delta) => {
    if (!mesh.current) return
    const { shown: s, t } = shown(delta)
    mesh.current.visible = s > 0
    ;(mesh.current.material as MeshBasicMaterial).opacity = s * 0.55
    const narrow = 1 - Math.min(1, Math.max(0, t)) * 0.6
    mesh.current.scale.set(narrow, 1, narrow)
  })
  return (
    <mesh ref={mesh} position-y={BEAM_HEIGHT / 2 - 0.3} visible={false}>
      <cylinderGeometry args={[width * 0.45, width * 0.6, BEAM_HEIGHT, 16, 1, true]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0}
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
        side={2}
      />
    </mesh>
  )
}
