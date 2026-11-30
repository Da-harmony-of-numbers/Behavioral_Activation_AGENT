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

export function KitStack({ item, grade }: { item: ItemOf<'stack'>; grade: Grade }) {
  const parts = useKit(item.models, grade)
  const bottoms = parts.map((_, i) => parts.slice(0, i).reduce((y, part) => y + part.size.y, 0))
  const height = parts.reduce((y, part) => y + part.size.y, 0)
  return (
    <group scale={item.size / height}>
      {parts.map((part, i) => (
        <group key={i} position-y={bottoms[i]}>
          <primitive object={part.object} />
        </group>
      ))}
    </group>
  )
}
