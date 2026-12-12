import { useFrame } from '@react-three/fiber'
import { type ReactNode, useMemo, useRef } from 'react'
import { AdditiveBlending, type Group, MathUtils, Vector3 } from 'three'
import type { Era, ItemOf, Palette } from '../schemas'
import { useWorldStore } from '../world-store'
import { Fire, Smoke } from './effects'
import { PART_MID } from './geometry'

/** 불이 붙고 떠오르기 시작할 때까지(초) */
const IGNITION = 1.2
/** 발사대에 피어오르는 연기 덩어리 [x, z] */
const CLOUD = [
  [0, 0],
  [0.5, 0.3],
  [-0.4, 0.4],
  [0.2, -0.5],
] as const
/** 화면 오른쪽 방향(월드 좌표). 가로 = (x - z) / √2 */
const SCREEN_RIGHT = new Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2)
const UP = new Vector3(0, 1, 0)

type LaunchProps = {
  part: NonNullable<ItemOf<'model'>['launch']>
  departure: Era['departure']
  /** 이 조각이 놓인 방향(도). 화면 오른쪽으로 날아갈 때 조각 안쪽 좌표로 바꾸는 데 쓴다. */
  face: number
  /** 옆으로 뿜는 엔진이면 분사구의 위치와 크기 [분사구 x, 굵기] */
  nozzle?: readonly [number, number]
  palette: Palette
  still: boolean
  children: ReactNode
}

/**
 * 다음 시대로 떠날 때 우주선 조각을 함께 날려 보낸다. 모든 조각이 같은 시각에 같은 거리를
 * 움직이므로 하나의 우주선처럼 보인다. 발사가 끝나면 제자리로 돌아온다.
 *   up     땅의 발사대에서 불을 아래로 뿜으며 하늘로 솟는다.
 *   right  우주에 떠 있는 배가 엔진을 켜고 화면 오른쪽으로 가속해 사라진다.
 */
export function Launch({
  part,
  departure,
  face,
  nozzle,
  palette,
  still,
  children,
}: LaunchProps) {
  const launching = useWorldStore((state) => state.launching) && !still
  const flight = useRef<Group>(null)
  const flame = useRef<Group>(null)
  // 조각이 돌아가 있어도 모두 같은 화면 방향으로 가도록 조각 안쪽 좌표로 바꿔 둔다.
  const heading = useMemo(
    () => SCREEN_RIGHT.clone().applyAxisAngle(UP, -MathUtils.degToRad(face)),
    [face],
  )
  // 프레임이 밀려도 연출 시간이 늘어나지 않게 실제 시각으로 잰다. 조각마다 같은 시각을 쓴다.
  const startedAt = useRef<number | null>(null)
  useFrame(({ clock }) => {
    const group = flight.current
    if (!group) return
    if (!launching) {
      startedAt.current = null
      group.position.set(0, 0, 0)
      // 우주를 나아가는 동안 배 전체가 같은 박자로 살짝 떠오르고 앞뒤로 흔들린다.
      if (departure === 'right' && !still) {
        const t = clock.elapsedTime
        group.position.copy(heading).multiplyScalar(Math.sin(t * 0.45) * 0.07)
        group.position.y = Math.sin(t * 0.8) * 0.08
      }
      return
    }
    startedAt.current ??= clock.elapsedTime
    const t = clock.elapsedTime - startedAt.current
    const rise = Math.max(0, t - IGNITION)
    // 불이 붙는 동안에는 제자리에서 살짝 떨린다.
    const shake = t < IGNITION + 0.5 ? Math.sin(t * 60) * 0.03 : 0
    if (departure === 'up') {
      // 처음에는 천천히, 점점 빨라지며 화면 위로 사라진다.
      group.position.set(shake, 1.5 * rise ** 2 + 2.2 * rise ** 3, 0)
    } else {
      // 엔진을 데우는 동안 살짝 뒤로 물러섰다가 앞으로 튀어 나간다.
      const charge = Math.sin(Math.min(1, t / IGNITION) * Math.PI) * -0.25
      const go = charge + 2.2 * rise ** 2 + 3.4 * rise ** 3
      group.position.copy(heading).multiplyScalar(go)
      group.position.y = shake + rise * 0.25
    }
    // 불꽃은 켜지면서 커지고, 속도가 붙으면 길게 늘어난다.
    if (flame.current) {
      const grow = Math.min(1, t / 0.6)
      flame.current.scale.set(grow, grow * (1 + Math.min(rise, 1.5) * 0.8), grow)
    }
  })
  const fire = launching && (departure === 'up' ? part === 'engine' : nozzle !== undefined)
  return (
    <>
      <group ref={flight}>
        {children}
        {fire &&
          (departure === 'up' ? (
            // 불꽃을 뒤집어 엔진 아래로 내뿜는다.
            <group ref={flame} rotation-x={Math.PI} position-y={0.2}>
              <Fire size={1.8} palette={palette} still={false} />
            </group>
          ) : (
            // 불꽃을 눕혀 분사구(-x) 뒤로 내뿜는다.
            <group position={[nozzle![0], PART_MID, 0]} rotation-z={Math.PI / 2}>
              <group ref={flame}>
                <Fire size={nozzle![1]} palette={palette} still={false} />
              </group>
            </group>
          ))}
        {departure === 'right' && nozzle && (
          // 나아가는 동안 늘 켜져 있는 엔진 불빛
          <group position={[nozzle[0], PART_MID, 0]} rotation-z={Math.PI / 2}>
            <Exhaust size={nozzle[1]} color={palette.glow} still={still} />
          </group>
        )}
      </group>
      {fire &&
        departure === 'up' &&
        CLOUD.map(([x, z], i) => (
          <group key={i} position={[x, 0, z]} scale={2.6}>
            <Smoke at={[0, 0.05, 0]} still={false} />
          </group>
        ))}
    </>
  )
}

/** 분사구에서 뒤로 뻗는 푸르고 흰 불꽃. 빛을 더하는 원뿔 두 겹이 서로 다른 박자로 일렁인다. */
function Exhaust({ size, color, still }: { size: number; color: string; still: boolean }) {
  const outer = useRef<Group>(null)
  const inner = useRef<Group>(null)
  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime
    const flicker = 1 + Math.sin(t * 23) * 0.08 + Math.sin(t * 37 + 1) * 0.06
    outer.current?.scale.set(1, flicker, 1)
    inner.current?.scale.set(1, 2 - flicker, 1)
  })
  const r = size * 0.42
  return (
    <>
      <group ref={outer}>
        <mesh position-y={size * 0.7}>
          <coneGeometry args={[r, size * 1.4, 10, 1, true]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.45}
            depthWrite={false}
            blending={AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      </group>
      <group ref={inner}>
        <mesh position-y={size * 0.4}>
          <coneGeometry args={[r * 0.5, size * 0.8, 8, 1, true]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.7}
            depthWrite={false}
            blending={AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      </group>
    </>
  )
}
