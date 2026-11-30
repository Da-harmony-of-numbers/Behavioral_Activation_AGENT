import { useEffect, useRef } from 'react'
import type * as React from 'react'

/**
 * 한 카드 안에서 단계를 넘길 때 쓰는 제목. 앞 단계에서 내린 스크롤이 남으면 안내를 놓칠 수 있다.
 * 단계가 바뀌면 카드를 맨 위로 올리고, 제목에 포커스를 옮겨 처음부터 읽게 한다.
 */
export function StepTitle({ children, note }: { children: React.ReactNode; note?: string }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    title.current?.closest('[data-slot="card-scroll"]')?.scrollTo({ top: 0 })
    title.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div>
      <h2 ref={title} tabIndex={-1} className="text-2xl outline-none">
        {children}
      </h2>
      {note && <p className="mt-1 text-base text-ink-soft">{note}</p>}
    </div>
  )
}
