import { useNavigate } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { toast } from 'sonner'
import { Field } from '@/components/game/field'
import { Reveal } from '@/components/game/reveal'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { completeQuest } from '@/features/game/game.functions'
import type { Game, StageOf } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'
import { addDays, dayLabel, localDay } from '@/lib/time'
import { CUES } from './cues'
import { MissedReport } from './missed-stages'
import { QuestCard } from './quest-card'
import { useDecision } from './use-decision'

type Clock = Pick<Game, 'today' | 'timezone'>

const CUSTOM_CUE = 'custom'

export function ProposalStage({ stage }: { stage: StageOf<'proposal'> }) {
  const [action, setAction] = useState(stage.action)
  const initialCustom = !!stage.cue && !CUES.includes(stage.cue)
  const [cueChoice, setCueChoice] = useState(
    initialCustom ? CUSTOM_CUE : stage.cue || '편한 때',
  )
  const [customCue, setCustomCue] = useState(initialCustom ? stage.cue : '')
  const cue = cueChoice === CUSTOM_CUE ? customCue.trim() : cueChoice
  const { answer, pending } = useDecision(stage)
  const directApprove = stage.actions.includes('approve')
  return (
    <>
      <p className="text-sm text-ink-soft">{stage.goal}</p>
      <Field label={`해볼 행동 · 약 ${stage.minutes}분`} hint="내게 맞게 바꿔도 돼요.">
        {(field) => (
          <Input
            {...field}
            maxLength={160}
            value={action}
            onChange={(event) => setAction(event.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-col gap-2">
        <p id="cue-label" className="text-sm">
          언제 해볼까요?
        </p>
        <RadioGroup aria-labelledby="cue-label" value={cueChoice} onValueChange={setCueChoice}>
          {CUES.map((option) => (
            <RadioItem key={option} value={option}>
              {option}
            </RadioItem>
          ))}
          <RadioItem value={CUSTOM_CUE}>직접 쓰기</RadioItem>
        </RadioGroup>
        <Reveal show={cueChoice === CUSTOM_CUE}>
          <Field label="시작할 순간">
            {(field) => (
              <Input
                {...field}
                maxLength={160}
                placeholder="예: 저녁 산책을 마친 뒤"
                value={customCue}
                onChange={(event) => setCustomCue(event.target.value)}
              />
            )}
          </Field>
        </Reveal>
      </div>
      <Button
        block
        disabled={pending || !action.trim() || !cue}
        onClick={() =>
          void answer(directApprove ? 'approve' : 'select', { changes: { action, cue } })
        }
      >
        <Icon name={directApprove ? 'done' : 'next'} tone="paper" />
        {directApprove ? '이 계획으로 정하기' : '계획 확인하기'}
      </Button>
      <Button variant="ghost" block disabled={pending} onClick={() => void answer('defer')}>
        나중에 정하기
      </Button>
    </>
  )
}

export function TopicsStage({ stage }: { stage: StageOf<'topics'> }) {
  const [topicId, setTopicId] = useState('')
  const { answer, pending } = useDecision(stage)
  return (
    <>
      <p>{stage.guidance}</p>
      <RadioGroup aria-label="해볼 행동" value={topicId} onValueChange={setTopicId}>
        {stage.topics.map((topic) => (
          <RadioItem key={topic.id} value={topic.id}>
            {topic.title} · {topic.minutes}분
          </RadioItem>
        ))}
      </RadioGroup>
      <Button
        block
        disabled={pending || !topicId}
        onClick={() => void answer('select', { topicId })}
      >
        이 행동 고르기
      </Button>
      <Button variant="ghost" block disabled={pending} onClick={() => void answer('defer')}>
        나중에 정하기
      </Button>
    </>
  )
}

export function ApprovalStage({ stage, ...clock }: { stage: StageOf<'approval'> } & Clock) {
  const { answer, pending } = useDecision(stage)
  // 화면에서 본 초안만 승인하도록 ID와 버전을 함께 보낸다.
  const draft = { id: stage.quest.planId, version: stage.quest.version }
  const can = (action: 'shrink' | 'rest') => stage.actions.includes(action)
  return (
    <>
      <QuestCard quest={stage.quest} {...clock} />
      {stage.steps.length > 1 && (
        <ol className="flex list-inside list-decimal flex-col gap-1 text-sm">
          {stage.steps.map((step, i) => (
            <li key={i}>
              {step.title} · {step.minutes}분
            </li>
          ))}
        </ol>
      )}
      <Button block disabled={pending} onClick={() => void answer('approve', { draft })}>
        <Icon name="done" tone="paper" />이 계획으로 정하기
      </Button>
      <div className="grid grid-cols-2 gap-3">
        {can('shrink') && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => void answer('shrink', { draft })}
          >
            더 작게
          </Button>
        )}
        {can('rest') && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => void answer('rest', { draft })}
          >
            오늘은 쉬기
          </Button>
        )}
      </div>
    </>
  )
}

export function ActiveStage({ stage, ...clock }: { stage: StageOf<'active'> } & Clock) {
  const navigate = useNavigate()
  const complete = useCommand(useServerFn(completeQuest))
  const { planId, version, stepId, title, day } = stage.quest
  const early = !!day && day > clock.today
  return (
    <>
      <QuestCard quest={stage.quest} {...clock} />
      <Button
        block
        disabled={complete.pending}
        onClick={async () => {
          const occurredAt = new Date().toISOString()
          // 시각이 달라져도 같은 행동이면 처음 보낸 요청을 다시 보낸다.
          const key = `${planId}:${stepId}`
          if (!(await complete.run({ planId, version, stepId, occurredAt }, key))) return
          toast.success(`해냈어요! ${title}`)
          await navigate({ to: '/' })
        }}
      >
        <Icon name="done" tone="paper" />
        {complete.pending ? '기록하고 있어요' : early ? '미리 해봤어요' : '해봤어요'}
      </Button>
      <p className="text-center text-sm text-ink-soft">아직이라면 그대로 두어도 괜찮아요.</p>
      {/* 아직 오지 않은 날의 행동은 돌아볼 것이 없다. */}
      {!early && <MissedReport day={day ?? clock.today} />}
    </>
  )
}

export function ReviewStage({ stage, ...clock }: { stage: StageOf<'review'> } & Clock) {
  const { last } = stage
  const [change, setChange] = useState<'smaller' | 'other' | null>(null)
  const [action, setAction] = useState('')
  const { answer, pending } = useDecision(stage)
  // 다음 실천일은 돌아보는 날보다 뒤여야 한다.
  const today = localDay(clock.timezone)
  const nextDay = stage.day && stage.day >= today ? addDays(stage.day, 1) : addDays(today, 1)
  const smaller = change === 'smaller'
  // 크기를 줄이면 시간도 절반으로 줄이고, 다른 행동은 5분 안에 할 수 있게 시작한다.
  const minutes = smaller ? Math.max(1, Math.floor((last?.minutes ?? 2) / 2)) : 5

  function open(next: 'smaller' | 'other') {
    setChange(next)
    setAction(next === 'smaller' ? (last?.title ?? '') : '')
  }

  return (
    <>
      <p>{stage.summary ?? stage.guidance}</p>
      <p className="text-sm text-ink-soft">
        다음 실천은 {dayLabel(nextDay, clock.today)}로 준비할게요.
      </p>
      <Button
        block
        disabled={pending}
        onClick={() => void answer('replan', { changes: { nextDay, confirm: true } })}
      >
        <Icon name="today" tone="paper" />
        그대로 다시 하기
      </Button>
      <div className="grid grid-cols-[auto_1fr] gap-3">
        <Button
          variant="secondary"
          size="compact"
          aria-expanded={smaller}
          disabled={pending || !last}
          onClick={() => open('smaller')}
        >
          더 작게 하기
        </Button>
        <Button
          variant="secondary"
          size="compact"
          aria-expanded={change === 'other'}
          disabled={pending}
          onClick={() => open('other')}
        >
          다른 행동 고르기
        </Button>
      </div>
      <Reveal show={!!change}>
        <div className="flex flex-col gap-3">
          <Field
            label={`${smaller ? '어디까지 줄여볼까요?' : '어떤 행동을 해볼까요?'} · 약 ${minutes}분`}
            hint={smaller ? '부담 없이 할 수 있는 만큼만 남겨 주세요.' : undefined}
          >
            {(field) => (
              <Input
                {...field}
                maxLength={160}
                value={action}
                onChange={(event) => setAction(event.target.value)}
              />
            )}
          </Field>
          <Button
            block
            disabled={pending || !action.trim()}
            onClick={() => {
              const autoShrink = smaller && action.trim() === (last?.title ?? '').trim()
              void answer('replan', {
                changes: {
                  nextDay,
                  action,
                  minutes,
                  smaller,
                  autoShrink,
                  confirm: !autoShrink,
                },
              })
            }}
          >
            <Icon name="done" tone="paper" />
            {smaller && action.trim() === (last?.title ?? '').trim()
              ? '더 작은 첫 동작 추천받기'
              : '이 계획으로 정하기'}
          </Button>
        </div>
      </Reveal>
      <Button variant="ghost" block disabled={pending} onClick={() => void answer('record')}>
        오늘은 여기까지
      </Button>
    </>
  )
}
