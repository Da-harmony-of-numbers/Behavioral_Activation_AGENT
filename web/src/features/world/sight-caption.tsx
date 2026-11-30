import { useEffect, useRef, useState } from 'react'
import type { Era } from './schemas'

type Sight = NonNullable<Era['upgrades'][number]['sight']>

/**
 * 보고 있는 동안 단계가 늘어 새 천체가 하늘에 나타나면 그 이름과 거리를 잠깐 보여준다.
 * 처음 열었을 때나 시대가 바뀔 때는 시대 제목이 나오므로 보여주지 않는다.
 */
export function SightCaption({ era, unlocked }: { era: Era; unlocked: number }) {
  const last = useRef({ era: era.id, unlocked })
  const [shown, setShown] = useState<{ sight: Sight; key: number } | null>(null)
  useEffect(() => {
    const before = last.current
    last.current = { era: era.id, unlocked }
    if (before.era !== era.id || unlocked <= before.unlocked) return
    const sight = era.upgrades[unlocked - 1]?.sight
    if (sight) setShown({ sight, key: unlocked })
  }, [era, unlocked])
  if (!shown) return null
  return (
    <div
      key={`${era.id}-${shown.key}`}
      role="status"
      className="pointer-events-none fixed inset-x-0 top-1/4 text-center text-parchment opacity-0 text-shadow-lg motion-safe:animate-era-title"
    >
      <p className="text-lg">새로 보이는 곳</p>
      <p className="text-4xl">{shown.sight.name}</p>
      <p className="mt-1 text-lg">{shown.sight.distance}</p>
    </div>
  )
}
