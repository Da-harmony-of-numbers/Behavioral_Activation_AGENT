import { useReducedMotion } from 'motion/react'
import { type CSSProperties, type ReactNode, type RefObject, useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import type { Preset } from './schemas'
import type { Phase } from './voice-machine'

const POSE: Record<Preset, string> = {
  calm: '',
  curious: 'motion-safe:-rotate-6',
  empathy: 'motion-safe:rotate-3 motion-safe:translate-y-1',
  encourage: 'motion-safe:-translate-y-2 motion-safe:scale-105',
}

const PHASE_LABEL: Partial<Record<Phase, string>> = {
  connecting: '연결하는 중',
  listening: '듣는 중',
  thinking: '생각하는 중',
  speaking: '말하는 중',
}

type CharacterStageProps = {
  portrait: ReactNode
  phase: Phase
  preset: Preset
  /** 캐릭터 목소리의 크기(0~1) */
  level: RefObject<number>
  /** 지금 시대의 땅 색. 무대 아래쪽을 세계와 같은 색으로 칠한다. */
  ground: string
}

/** 평소에는 꾸민 모습 그대로 기다리고, 말할 때는 답의 어조와 재생 음량에 맞춰 움직인다. */
export function CharacterStage({
  phase,
  preset,
  level,
  ground,
  portrait,
}: CharacterStageProps) {
  const body = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const speaking = phase === 'speaking'
  useEffect(() => {
    if (reduced || !speaking) return
    let frame = 0
    const tick = () => {
      body.current?.style.setProperty('--talk', (level.current ?? 0).toFixed(3))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    const element = body.current
    return () => {
      cancelAnimationFrame(frame)
      element?.style.removeProperty('--talk')
    }
  }, [level, reduced, speaking])
  const shown: Preset = speaking ? preset : 'calm'
  const label = PHASE_LABEL[phase]
  return (
    <div
      className="relative h-64 shrink-0 overflow-hidden rounded-panel bg-linear-to-b from-paper via-paper to-(--stage-ground)"
      style={{ '--stage-ground': ground } as CSSProperties}
    >
      {label && (
        <span
          className="absolute top-3 left-3 z-10 rounded-full bg-moss px-3 py-1 text-sm text-parchment"
          aria-live="polite"
        >
          {label}
        </span>
      )}
      <div className="absolute bottom-4 left-1/2 h-5 w-32 -translate-x-1/2 rounded-full bg-ink/15" />
      <div
        ref={body}
        className="absolute inset-x-0 bottom-5 flex origin-bottom justify-center [transform:translateY(calc(var(--talk,0)*-7px))_scaleY(calc(1+var(--talk,0)*0.035))]"
      >
        <div className={cn('origin-bottom', !speaking && 'motion-safe:animate-breathe')}>
          <div
            role="img"
            aria-label="내 캐릭터"
            className={cn(
              'h-52 w-48 origin-bottom motion-safe:transition-transform',
              POSE[shown],
            )}
          >
            {portrait}
          </div>
        </div>
      </div>
    </div>
  )
}
