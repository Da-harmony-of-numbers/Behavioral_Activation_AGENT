import { type ReactNode, useEffect, useState } from 'react'
import { Reveal } from '@/components/game/reveal'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { useTutorial } from '@/features/game/tutorial-store'
import type { TutorialScene } from './tutorial-script'

/** 한 글자씩 나타나는 빠르기(ms) */
const TYPE_MS = 38

function reducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** 말을 한 글자씩 보여준다. 누르면 바로 끝까지 보인다. 움직임을 줄이면 처음부터 다 보인다. */
function Typed({ text }: { text: string }) {
  // 서버와 처음 그림을 맞추려고 0에서 시작하고, 움직임을 줄였으면 바로 끝까지 보인다.
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (reducedMotion()) setShown(text.length)
  }, [text])
  useEffect(() => {
    if (shown >= text.length) return
    const timer = setTimeout(() => setShown((n) => n + 1), TYPE_MS)
    return () => clearTimeout(timer)
  }, [shown, text])
  return (
    <p className="min-h-16 text-xl leading-relaxed" onClick={() => setShown(text.length)}>
      {/* 글자가 늘 때마다 다시 읽지 않도록, 화면 읽기 프로그램에는 바뀌지 않는 문장 전체를 준다. */}
      <span aria-hidden="true">{text.slice(0, shown)}</span>
      <span className="sr-only">{text}</span>
    </p>
  )
}

/**
 * 조력자(???)의 목소리. 말을 한 줄씩 넘기고, 마지막 줄이 나오면 그 단계의 입력 칸을 펼친다.
 * 이미 들은 이야기로 돌아오면 마지막 말과 입력 칸을 바로 보여준다.
 */
export function HelperVoice({
  scene,
  children,
}: {
  scene: TutorialScene
  children: ReactNode
}) {
  const heard = useTutorial((state) => state.heard.includes(scene.id))
  const hear = useTutorial((state) => state.hear)
  const last = scene.lines.length - 1
  const [line, setLine] = useState(heard ? last : 0)
  const done = line >= last
  useEffect(() => {
    if (done) hear(scene.id)
  }, [done, hear, scene.id])

  return (
    <div className="flex flex-col gap-4">
      <div role="log" aria-live="polite" className="flex flex-col gap-1">
        <p className="flex items-center gap-2 text-base text-ink-soft">
          {/* 모습 없이 목소리만 들린다. */}
          <span
            aria-hidden
            className="inline-block size-2 rounded-full bg-ink-soft motion-safe:animate-pulse"
          />
          ???
        </p>
        <Typed key={line} text={scene.lines[line]!} />
      </div>
      {!done && (
        <Button block onClick={() => setLine((n) => n + 1)}>
          다음
          <Icon name="next" tone="paper" />
        </Button>
      )}
      <Reveal show={done}>
        <div className="flex flex-col gap-4">{children}</div>
      </Reveal>
    </div>
  )
}
