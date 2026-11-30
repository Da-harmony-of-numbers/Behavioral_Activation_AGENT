import { useFrame } from '@react-three/fiber'
import { type ReactNode, useRef } from 'react'
import type { Group } from 'three'
import type { ItemOf, Palette } from '../schemas'
import { useWorldStore } from '../world-store'
import { Fire, Smoke } from './effects'

/** 불이 붙고 떠오르기 시작할 때까지(초) */
const IGNITION = 1.2
/** 발사대에 피어오르는 연기 덩어리 [x, z] */
const CLOUD = [
  [0, 0],
  [0.5, 0.3],
  [-0.4, 0.4],
  [0.2, -0.5],
] as const

type LaunchProps = {
  part: NonNullable<ItemOf<'model'>['launch']>
  palette: Palette
  still: boolean
  children: ReactNode
}

/**
 * 다음 시대로 떠날 때 우주선 조각을 함께 날려 보낸다. 모든 조각이 같은 시각에 같은 높이로
 * 움직이므로 하나의 우주선처럼 보인다. 발사가 끝나면 제자리로 돌아온다.
 */
export function Launch({ part, palette, still, children }: LaunchProps) {
  const launching = useWorldStore((state) => state.launching) && !still
  const flight = useRef<Group>(null)
  // 프레임이 밀려도 연출 시간이 늘어나지 않게 실제 시각으로 잰다. 조각마다 같은 시각을 쓴다.
  const startedAt = useRef<number | null>(null)
  useFrame(({ clock }) => {
    const group = flight.current
    if (!group) return
    if (!launching) {
      startedAt.current = null
      group.position.set(0, 0, 0)
      return
    }
    startedAt.current ??= clock.elapsedTime
    const t = clock.elapsedTime - startedAt.current
    const rise = Math.max(0, t - IGNITION)
    // 처음에는 천천히, 점점 빨라지며 화면 위로 사라진다.
    group.position.y = 1.5 * rise ** 2 + 2.2 * rise ** 3
    // 불이 붙는 동안에는 제자리에서 살짝 떨린다.
    group.position.x = t < IGNITION + 0.5 ? Math.sin(t * 60) * 0.03 : 0
  })
  const engine = part === 'engine' && launching
  return (
    <>
      <group ref={flight}>
        {children}
        {engine && (
          // 불꽃을 뒤집어 엔진 아래로 내뿜는다.
          <group rotation-x={Math.PI} position-y={0.2}>
            <Fire size={1.8} palette={palette} still={false} />
          </group>
        )}
      </group>
      {engine &&
        CLOUD.map(([x, z], i) => (
          <group key={i} position={[x, 0, z]} scale={2.6}>
            <Smoke at={[0, 0.05, 0]} still={false} />
          </group>
        ))}
    </>
  )
}
