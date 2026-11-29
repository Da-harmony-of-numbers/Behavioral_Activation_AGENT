import { useNavigate } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { toast } from 'sonner'
import { Field } from '@/components/game/field'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { completeQuest } from '@/features/game/game.functions'
import type { Game, StageOf } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'
import { addDays, dayLabel, localDay } from '@/lib/time'
import { QuestCard } from './quest-card'
import { useDecision } from './use-decision'

type Clock = Pick<Game, 'today' | 'timezone'>

const CUES = ['아침에 일어나서', '점심을 먹고 나서', '집에 돌아와서', '잠들기 전', '편한 때']

export function ProposalStage({ stage }: { stage: StageOf<'proposal'> }) {
  const [action, setAction] = useState(stage.action)
  const [cue, setCue] = useState(CUES.includes(stage.cue) ? stage.cue : '편한 때')
  const { answer, pending } = useDecision(stage)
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
        <RadioGroup aria-labelledby="cue-label" value={cue} onValueChange={setCue}>
          {CUES.map((option) => (
            <RadioItem key={option} value={option}>
              {option}
            </RadioItem>
          ))}
        </RadioGroup>
      </div>
      <Button
        block
        disabled={pending || !action.trim()}
        onClick={() => void answer('select', { changes: { action, cue } })}
      >
        계획 확인하기
        <Icon name="next" tone="paper" />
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
    </>
  )
}

export function ReviewStage({ stage, ...clock }: { stage: StageOf<'review'> } & Clock) {
  const { answer, pending } = useDecision(stage)
  // 다음 실천일은 돌아보는 날보다 뒤여야 한다.
  const today = localDay(clock.timezone)
  const next = stage.day && stage.day >= today ? addDays(stage.day, 1) : addDays(today, 1)
  return (
    <>
      <p>{stage.summary ?? stage.guidance}</p>
      <Button
        block
        disabled={pending}
        onClick={() => void answer('replan', { changes: { nextDay: next } })}
      >
        <Icon name="today" tone="paper" />
        {dayLabel(next, clock.today)} 한 번 더
      </Button>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" disabled={pending} onClick={() => void answer('record')}>
          여기까지
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => void answer('rest')}>
          쉬어가기
        </Button>
      </div>
    </>
  )
}
