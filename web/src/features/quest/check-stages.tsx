import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { submitScreening } from '@/features/game/game.functions'
import type { DecisionName, StageOf } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'
import { useDecision } from './use-decision'

// 국가법령정보센터의 한국어 PHQ-9 서식. 문항을 새로 번역하지 않고 원문을 연결한다.
const PHQ9_FORM =
  'https://www.law.go.kr/flDownload.do?bylClsCd=200203&flNm=%5B%EB%B3%84%EC%A7%80+14%5D+%EC%A0%95%EC%8B%A0%EA%B1%B4%EA%B0%95%EA%B2%80%EC%82%AC%28%EC%9A%B0%EC%9A%B8%EC%A6%9D%29+%ED%8F%89%EA%B0%80%EB%8F%84%EA%B5%AC&flSeq=160922819'
const FREQUENCY = ['전혀 아니다', '여러 날 동안', '일주일 이상', '거의 매일']

export function ScreeningStage({ stage }: { stage: StageOf<'screening'> }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => Array(9).fill(null))
  const screening = useCommand(useServerFn(submitScreening))
  const { answer, pending } = useDecision(stage)
  const complete = answers.every((value) => value !== null)
  return (
    <>
      <p>
        처음 한 번만 최근 2주 동안의 상태를 확인해요. 원문을 읽고 문항마다 해당하는 빈도를 골라
        주세요.
      </p>
      <Button variant="secondary" block asChild>
        <a href={PHQ9_FORM} target="_blank" rel="noreferrer">
          한국어 PHQ-9 원문 열기
        </a>
      </Button>
      {answers.map((value, index) => (
        <div key={index} className="flex flex-col gap-2">
          <p id={`phq-${index}`} className="text-sm">
            문항 {index + 1}
          </p>
          <RadioGroup
            orientation="horizontal"
            aria-labelledby={`phq-${index}`}
            value={value === null ? '' : String(value)}
            onValueChange={(next) =>
              setAnswers((old) => old.map((v, i) => (i === index ? Number(next) : v)))
            }
          >
            {FREQUENCY.map((label, score) => (
              <RadioItem key={label} value={String(score)}>
                {label}
              </RadioItem>
            ))}
          </RadioGroup>
        </div>
      ))}
      <Button
        block
        disabled={!complete || screening.pending}
        onClick={() => {
          const { threadId, interruptId } = stage
          const scores = answers.filter((value) => value !== null)
          void screening.run({ threadId, interruptId, answers: scores })
        }}
      >
        저장하고 이어가기
      </Button>
      <Button variant="ghost" block disabled={pending} onClick={() => void answer('defer')}>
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
