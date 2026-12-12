import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { Field } from '@/components/game/field'
import { Reveal } from '@/components/game/reveal'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { reportMissed } from '@/features/game/game.functions'
import type { Game, StageOf } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'
import { cn } from '@/lib/utils'
import { addDays, dayLabel, localDay } from '@/lib/time'
import { CUES } from './cues'
import { useDecision } from './use-decision'

type Clock = Pick<Game, 'today' | 'timezone'>
type Missed = NonNullable<StageOf<'review'>['missed']>
type Change = Missed['suggestion']

/** 고르기만 해도 말이 되는 이유. 고르지 않고 직접 적어도 된다. */
const REASONS = [
  '시간이 빠듯했어요',
  '깜빡했어요',
  '기운이 없었어요',
  '너무 크게 느껴졌어요',
  '마음이 가지 않았어요',
  '몸이 좋지 않았어요',
]

/** 정한 행동을 하지 못했을 때 무엇이 걸렸는지 한마디로 이야기를 시작한다. */
export function MissedReport({ day }: { day: string }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [detail, setDetail] = useState('')
  const report = useCommand(useServerFn(reportMissed))
  const message = [reason, detail.trim()].filter(Boolean).join('. ')
  return (
    <>
      <Button
        variant="ghost"
        block
        aria-expanded={open}
        disabled={report.pending}
        onClick={() => setOpen(!open)}
      >
        잘 안 됐어요
      </Button>
      <Reveal show={open}>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (message) void report.run({ day, message })
          }}
        >
          <p id="missed-reason">괜찮아요. 무엇이 걸렸는지 들려줄래요?</p>
          <RadioGroup aria-labelledby="missed-reason" value={reason} onValueChange={setReason}>
            {REASONS.map((option) => (
              <RadioItem key={option} value={option}>
                {option}
              </RadioItem>
            ))}
          </RadioGroup>
          <Field label="더 들려주고 싶은 말" hint="적지 않아도 돼요.">
            {(field) => (
              <Textarea
                {...field}
                maxLength={400}
                value={detail}
                onChange={(event) => setDetail(event.target.value)}
              />
            )}
          </Field>
          <Button type="submit" block disabled={report.pending || !message}>
            <Icon name="write" tone="paper" />
            {report.pending ? '듣고 있어요' : '이야기하기'}
          </Button>
        </form>
      </Reveal>
    </>
  )
}

/** 에이전트와 나눈 말. 새 답이 오면 스크린 리더가 읽는다. */
function Conversation({ talk, reply }: { talk: Missed['talk']; reply: string }) {
  const lines = [...talk, { role: 'agent' as const, text: reply }]
  return (
    <ol aria-label="회고 대화" aria-live="polite" className="flex flex-col gap-2">
      {lines.map((line, i) => (
        <li
          key={i}
          className={cn(
            'max-w-[85%] rounded-control px-4 py-2 leading-snug',
            line.role === 'user'
              ? 'self-end bg-moss text-parchment'
              : 'self-start bg-parchment-deep text-ink',
          )}
        >
          <span className="sr-only">{line.role === 'user' ? '나: ' : '조력자: '}</span>
          {line.text}
        </li>
      ))}
    </ol>
  )
}

const CHANGES: Record<Change, string> = {
  shrink: '더 작게 다시 하기',
  reschedule: '때를 바꿔 다시 하기',
  swap: '다른 행동 고르기',
  rest: '오늘은 쉬기',
}

/**
 * 하지 못한 날의 회고. 에이전트는 들은 이유에 맞는 조정 하나를 추천하고,
 * 고르는 것은 사용자다. 추천한 조정을 맨 위에 두되 다른 조정도 함께 보여준다.
 */
export function MissedReviewStage({
  stage,
  missed,
  ...clock
}: { stage: StageOf<'review'>; missed: Missed } & Clock) {
  const { last } = stage
  const { answer, pending } = useDecision(stage)
  const [message, setMessage] = useState('')
  const [change, setChange] = useState<Exclude<Change, 'rest'> | null>(null)
  const [action, setAction] = useState('')
  const [cue, setCue] = useState('편한 때')
  // 지난날의 행동은 오늘부터, 오늘의 행동은 내일부터 다시 한다.
  const today = localDay(clock.timezone)
  const nextDay = stage.day && stage.day < today ? today : addDays(stage.day ?? today, 1)
  const minutes =
    change === 'shrink'
      ? Math.max(1, Math.floor((last?.minutes ?? 2) / 2))
      : (last?.minutes ?? 5)
  const order: Change[] = [
    missed.suggestion,
    ...(['shrink', 'reschedule', 'swap', 'rest'] as const).filter(
      (c) => c !== missed.suggestion,
    ),
  ]

  function choose(next: Change) {
    if (next === 'rest') return void answer('rest')
    setChange(change === next ? null : next)
    setAction(next === 'shrink' ? (last?.title ?? '') : '')
  }

  const autoShrink = change === 'shrink' && action.trim() === (last?.title ?? '').trim()

  function replan() {
    if (change === 'reschedule')
      return answer('replan', { changes: { nextDay, cue, confirm: true } })
    const smaller = change === 'shrink'
    return answer('replan', {
      changes: {
        nextDay,
        action,
        minutes: smaller ? minutes : 5,
        smaller,
        autoShrink,
        confirm: !autoShrink,
      },
    })
  }

  return (
    <>
      <Conversation talk={missed.talk} reply={stage.summary ?? stage.guidance ?? ''} />

      {stage.actions.includes('reply') && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (message.trim()) void answer('reply', { changes: { message } })
          }}
        >
          <Input
            aria-label="조력자에게 답하기"
            placeholder="더 하고 싶은 말이 있나요?"
            maxLength={400}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <Button
            type="submit"
            size="icon"
            aria-label="보내기"
            disabled={pending || !message.trim()}
          >
            <Icon name="next" tone="paper" />
          </Button>
        </form>
      )}

      <p className="text-sm text-ink-soft">
        다시 한다면 {dayLabel(nextDay, clock.today)}로 준비할게요.
      </p>
      <div className="flex flex-col gap-3">
        {order.map((option) => (
          <Button
            key={option}
            variant={option === missed.suggestion ? 'primary' : 'secondary'}
            block
            aria-expanded={option === 'rest' ? undefined : change === option}
            disabled={pending || (option === 'shrink' && !last)}
            onClick={() => choose(option)}
          >
            {CHANGES[option]}
            {option === missed.suggestion && <span className="text-base">· 추천</span>}
          </Button>
        ))}
      </div>

      <Reveal show={!!change}>
        <div className="flex flex-col gap-3">
          {change === 'reschedule' ? (
            <div className="flex flex-col gap-2">
              <p id="missed-cue" className="text-sm">
                언제 하면 좋을까요?
              </p>
              <RadioGroup aria-labelledby="missed-cue" value={cue} onValueChange={setCue}>
                {CUES.map((option) => (
                  <RadioItem key={option} value={option}>
                    {option}
                  </RadioItem>
                ))}
              </RadioGroup>
            </div>
          ) : (
            <Field
              label={`${change === 'shrink' ? '어디까지 줄여볼까요?' : '어떤 행동을 해볼까요?'} · 약 ${change === 'shrink' ? minutes : 5}분`}
              hint={
                change === 'shrink' ? '부담 없이 할 수 있는 만큼만 남겨 주세요.' : undefined
              }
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
          )}
          <Button
            block
            disabled={pending || (change !== 'reschedule' && !action.trim())}
            onClick={() => void replan()}
          >
            <Icon name={autoShrink ? 'next' : 'done'} tone="paper" />
            {autoShrink ? '더 작은 첫 동작 추천받기' : '이 계획으로 정하기'}
          </Button>
        </div>
      </Reveal>

      <Button variant="ghost" block disabled={pending} onClick={() => void answer('record')}>
        이야기만 남길게요
      </Button>
    </>
  )
}
