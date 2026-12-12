import { useMemo } from 'react'
import type { ItemOf } from '../schemas'
import { type Grade, longest, useKit } from './kit'

export function KitModel({ item, grade }: { item: ItemOf<'model'>; grade: Grade }) {
  const ids = useMemo(() => [item.model], [item.model])
  const part = useKit(ids, grade)[0]!
  return (
    <group scale={item.size / longest(part)}>
      <primitive object={part.object} />
    </group>
  )
}

type Tower = ItemOf<'stack'> | ItemOf<'block'>

/** 모델을 아래부터 쌓는다. stack은 전체 높이, block은 격자 한 칸의 크기에 맞춘다. */
export function KitStack({ item, grade }: { item: Tower; grade: Grade }) {
  const parts = useKit(item.models, grade)
  const bottoms = parts.map((_, i) => parts.slice(0, i).reduce((y, part) => y + part.size.y, 0))
  const height = parts.reduce((y, part) => y + part.size.y, 0)
  return (
    <group scale={item.type === 'block' ? item.unit : item.size / height}>
      {parts.map((part, i) => (
        <group key={i} position-y={bottoms[i]}>
          <primitive object={part.object} />
        </group>
      ))}
    </group>
  )
}
