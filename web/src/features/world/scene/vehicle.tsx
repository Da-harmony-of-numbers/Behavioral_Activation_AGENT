import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Box3, type Group, MathUtils, type Object3D, Vector3 } from 'three'
import type { ItemOf } from '../schemas'
import { type Grade, longest, useKit } from './kit'

/** 화면 밖까지 달린 뒤 반대쪽에서 다시 들어온다. */
const SPAN = 60

export function Vehicle({
  item,
  grade,
  still,
}: {
  item: ItemOf<'vehicle'>
  grade: Grade
  still: boolean
}) {
  const parts = useKit(item.models, grade)
  const root = useRef<Group>(null)
  const travelled = useRef(0)
  const { axis, offset, direction } = item.lane

  const cars = useMemo(
    () =>
      parts.map((part) => {
        const scale = item.size / longest(part)
        const wheels: { object: Object3D; radius: number }[] = []
        // 자동차 바퀴만 굴린다. 전차 바퀴는 차체에 가려 거의 보이지 않는다.
        part.object.traverse((child) => {
          if (!/^wheel-/.test(child.name)) return
          const radius = new Box3().setFromObject(child).getSize(new Vector3()).y / 2
          if (radius > 0) wheels.push({ object: child, radius: radius * scale })
        })
        return { part, scale, length: part.size.z * scale, wheels }
      }),
    [parts, item.size],
  )

  useFrame((_, frame) => {
    if (!root.current || still) return
    const distance = item.speed * Math.min(frame, 0.1)
    travelled.current += distance
    const along = MathUtils.euclideanModulo(
      item.start * direction + travelled.current + SPAN / 2,
      SPAN,
    )
    root.current.position[axis] = (along - SPAN / 2) * direction
    for (const car of cars)
      for (const wheel of car.wheels) wheel.object.rotation.x += distance / wheel.radius
  })

  // 모델 앞쪽은 +z다.
  const heading = (axis === 'x' ? Math.PI / 2 : 0) + (direction === 1 ? 0 : Math.PI)
  return (
    <group
      ref={root}
      position={
        axis === 'z' ? [offset, item.lift, item.start] : [item.start, item.lift, offset]
      }
      rotation-y={heading}
    >
      {cars.map(({ part, scale }, i) => (
        <group
          key={i}
          scale={scale}
          position-z={
            -cars
              .slice(0, i)
              .reduce((z, car, n) => z + (car.length + cars[n + 1]!.length) / 2 + 0.08, 0)
          }
        >
          <primitive object={part.object} />
        </group>
      ))}
    </group>
  )
}
