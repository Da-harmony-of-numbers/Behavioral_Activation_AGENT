import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { checkReadiness, submitScreening } from '@/features/game/game.functions'
import type { DecisionName, StageOf } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'
import { localDay } from '@/lib/time'
import { PHQ9 } from './phq9'
import { useDecision } from './use-decision'

/** 상태 확인을 시작하기 전이나 나중으로 미룬 뒤에 보여준다. */
export function ReadinessIntro({ timezone }: { timezone: string }) {
  const check = useCommand(useServerFn(checkReadiness))
  return (
    <>
      <p className="text-lg">
        첫 목표를 정하기 전에 최근 2주 동안 어떻게 지냈는지 확인해요. 앞에서 정한 내용은 저장해
        두었으니 지금 답하기 어려우면 나중에 다시 와도 괜찮아요.
      </p>
      <Button
        block
        disabled={check.pending}
        onClick={() => void check.run({ day: localDay(timezone) })}
      >
        {check.pending ? '준비하고 있어요' : '상태 확인하기'}
        <Icon name="next" tone="paper" />
      </Button>
    </>
  )
}

export function ScreeningStage({ stage }: { stage: StageOf<'screening'> }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => PHQ9.items.map(() => null))
  const screening = useCommand(useServerFn(submitScreening))
  const { answer, pending } = useDecision(stage)
  const complete = answers.every((value) => value !== null)
  return (
    <>
      <p className="text-base leading-relaxed text-ink-soft">{PHQ9.notice}</p>
      <p className="text-lg">{PHQ9.question}</p>
      {PHQ9.items.map((item, index) => (
        <div key={item} className="flex flex-col gap-2">
          <p id={`phq-${index}`} className="text-lg leading-snug">
            {index + 1}. {item}
          </p>
          <RadioGroup
            orientation="horizontal"
            aria-labelledby={`phq-${index}`}
            value={answers[index] === null ? '' : String(answers[index])}
            onValueChange={(next) =>
              setAnswers((old) => old.map((v, i) => (i === index ? Number(next) : v)))
            }
          >
            {PHQ9.answers.map((label, score) => (
              <RadioItem key={label} value={String(score)}>
                {label}
              </RadioItem>
            ))}
          </RadioGroup>
        </div>
      ))}
      <a
        href={PHQ9.source}
        target="_blank"
        rel="noreferrer"
        className="text-sm text-ink-soft underline underline-offset-4"
      >
        출처: 건강검진 실시기준 별지 제14호서식 (2025. 1. 1. 개정)
      </a>
      <Button
        block
        tilt={false}
        disabled={!complete || screening.pending}
        onClick={() => {
          const { threadId, interruptId } = stage
          const scores = answers.filter((value) => value !== null)
          void screening.run({ threadId, interruptId, answers: scores })
        }}
      >
        저장하고 이어가기
      </Button>
      <Button
        variant="ghost"
        block
        tilt={false}
        disabled={pending}
        onClick={() => void answer('defer')}
      >
        나중에 하기
      </Button>
    </>
  )
}

const SAFETY: {
  action: DecisionName
  label: string
  variant: 'primary' | 'secondary' | 'danger'
}[] = [
  { action: 'urgent_help', label: '지금 바로 도움이 필요해요', variant: 'danger' },
  { action: 'support', label: '안전이 걱정돼요', variant: 'secondary' },
  { action: 'continue_safe', label: '지금은 안전해요. 이어갈게요', variant: 'primary' },
  { action: 'rest', label: '오늘은 쉴래요', variant: 'secondary' },
]

export function SafetyStage({ stage }: { stage: StageOf<'safety'> }) {
  const { answer, pending } = useDecision(stage)
  return (
    <>
      <p className="text-lg">{stage.guidance}</p>
      <div className="flex flex-col gap-3">
        {SAFETY.filter(({ action }) => stage.actions.includes(action)).map(
          ({ action, label, variant }) => (
            <Button
              key={action}
              variant={variant}
              block
              tilt={false}
              disabled={pending}
              onClick={() => void answer(action)}
            >
              {label}
            </Button>
          ),
        )}
      </div>
    </>
  )
}

const CONDITIONS: { action: DecisionName; label: string }[] = [
  { action: 'first_step', label: '작은 행동 하나로 시작하기' },
  { action: 'minimum', label: '가장 작은 단계만 하기' },
  { action: 'shrink', label: '더 작게 하기' },
  { action: 'rest', label: '오늘은 쉬기' },
  { action: 'defer', label: '나중에 정하기' },
]

export function ConditionsStage({ stage }: { stage: StageOf<'conditions'> }) {
  const { answer, pending } = useDecision(stage)
  return (
    <>
      <p>{stage.guidance ?? '지금 조건으로는 계획을 정하기 어려워요.'}</p>
      <div className="flex flex-col gap-3">
        {CONDITIONS.filter(({ action }) => stage.actions.includes(action)).map(
          ({ action, label }) => (
            <Button
              key={action}
              variant="secondary"
              block
              disabled={pending}
              onClick={() => void answer(action)}
            >
              {label}
            </Button>
          ),
        )}
      </div>
    </>
  )
}
