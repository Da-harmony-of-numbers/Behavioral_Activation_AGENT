import { useFrame, useThree } from '@react-three/fiber'
import { type ReactNode, useLayoutEffect, useRef } from 'react'
import type { Group } from 'three'

const SECONDS = 0.45

/** 늦게 읽은 모델이 갑자기 튀어나오지 않고 살짝 커지며 자리를 잡는다. */
export function LoadIn({ still, children }: { still: boolean; children: ReactNode }) {
  const group = useRef<Group>(null)
  const age = useRef(still ? SECONDS : 0)
  const invalidate = useThree((state) => state.invalidate)
  useLayoutEffect(() => {
    group.current?.scale.setScalar(still ? 1 : 0.001)
    invalidate()
  }, [still, invalidate])
  useFrame((_, delta) => {
    if (!group.current || age.current >= SECONDS) return
    age.current = Math.min(SECONDS, age.current + Math.min(delta, 0.05))
    const t = age.current / SECONDS
    group.current.scale.setScalar(1 - (1 - t) ** 3)
    // 멈춰 있는 화면(demand)에서도 끝까지 커지게 다음 프레임을 요청한다.
    if (age.current < SECONDS) invalidate()
  })
  return <group ref={group}>{children}</group>
}
