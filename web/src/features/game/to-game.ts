import type { z } from 'zod'
import { localDay } from '@/lib/time'
import type { planSchema, scheduledStepSchema, SessionView } from '@/server/backend/schemas'
import type { ChatMessage, Game, Quest, Stage } from './schemas'

type Plan = z.infer<typeof planSchema>
type Step = z.infer<typeof scheduledStepSchema>

function toQuest(plan: Plan, step: Step): Quest {
  return {
    planId: plan.id,
    version: plan.version,
    stepId: step.id,
    title: step.title,
    minutes: step.minutes,
    day: plan.mission_day ?? (step.start ? step.start.slice(0, 10) : null),
    startsAt: step.start,
    cue: plan.cue ?? null,
    rationale: plan.rationale ?? null,
  }
}

function toStage(view: SessionView, today: string): Stage {
  const ws = view.goal_workspace
  const run = ws?.run
  const stop = run?.interrupts[0]
  if (run && stop) {
    const waiting = {
      threadId: run.thread_id,
      interruptId: stop.interrupt_id,
      actions: stop.actions,
      guidance: stop.guidance ?? null,
    }
    switch (stop.kind) {
      case 'first_action':
        if (stop.proposal) {
          const { goal, action, minutes, cue } = stop.proposal
          return { kind: 'proposal', ...waiting, goal, action, minutes, cue }
        }
        break
      case 'plan_approval': {
        const first = stop.draft?.steps[0]
        if (stop.draft && first) {
          const steps = stop.draft.steps.map((s) => ({ title: s.title, minutes: s.minutes }))
          return { kind: 'approval', ...waiting, quest: toQuest(stop.draft, first), steps }
        }
        break
      }
      case 'topic_choice':
        return { kind: 'topics', ...waiting, topics: stop.topics }
      case 'review': {
        const day = ws?.request?.local_day ?? null
        const last = ws?.plans.find(
          (p) => day && p.mission_day === day && p.habit_id === ws.habit?.id && !p.retired_at,
        )?.steps[0]
        return {
          kind: 'review',
          ...waiting,
          summary: stop.review?.summary ?? null,
          day,
          last: last ? { title: last.title, minutes: last.minutes } : null,
        }
      }
      case 'conditions':
        if (stop.reason === 'SCREENING_REQUIRED') return { kind: 'screening', ...waiting }
        if (stop.reason === 'CURRENT_SAFETY' || stop.reason === 'CARE_OFFER')
          return { kind: 'safety', ...waiting }
    }
    return { kind: 'conditions', ...waiting, reason: stop.reason ?? null }
  }
  if (run?.status === 'RUNNING') return { kind: 'running' }

  const done = new Set(ws?.completions.map((c) => `${c.plan}:${c.step}`))
  const open = (ws?.plans ?? [])
    .filter((plan) => !plan.retired_at)
    .flatMap((plan) => {
      const step = plan.steps.find((s) => !done.has(`${plan.id}:${s.id}`))
      return step ? [toQuest(plan, step)] : []
    })
    // 오늘 이후의 약속을 먼저, 없으면 가장 최근에 지난 약속을 보여준다.
    .sort((a, b) => (a.day ?? today).localeCompare(b.day ?? today))
  const quest = open.find((q) => (q.day ?? today) >= today) ?? open.at(-1)
  if (quest) return { kind: 'active', quest }

  const lastDay = (ws?.plans ?? [])
    .filter((p) => p.habit_id && p.habit_id === ws?.habit?.id && p.mission_day && !p.retired_at)
    .map((p) => p.mission_day!)
    .sort()
    .at(-1)
  return {
    kind: 'idle',
    hasHabit: !!ws?.habit,
    reviewDay: lastDay && lastDay >= today ? lastDay : null,
  }
}

const SPEAKER: Record<string, Pick<ChatMessage, 'from' | 'interrupted'>> = {
  user: { from: 'user', interrupted: false },
  assistant: { from: 'character', interrupted: false },
  assistant_interrupted: { from: 'character', interrupted: true },
}

function toConversation(view: SessionView): ChatMessage[] {
  return view.experience.conversations.flatMap((m) => {
    const speaker = SPEAKER[m.role]
    return speaker ? [{ id: m.id, text: m.content, ...speaker }] : []
  })
}

/** 백엔드 SessionView를 화면에 필요한 값으로만 줄인다. 진행도는 계산하지 않고 그대로 옮긴다. */
export function toGame(view: SessionView, now = new Date()): Game {
  const { settings } = view.experience
  const { timezone, value_profile: saved, onboarding_draft: draft } = settings
  const today = localDay(timezone, now)
  const ws = view.goal_workspace
  const earth = ws?.earth
  const steps = new Map(
    (ws?.plans ?? []).flatMap((p) => p.steps.map((s) => [`${p.id}:${s.id}`, s] as const)),
  )
  const profile = {
    name: (saved ?? draft)?.display_name ?? '',
    routine: (saved ?? draft)?.routine ?? '',
    area: saved?.area ?? null,
    value: saved?.value ?? '',
    preference: saved?.preference ?? '',
    actionCandidate: saved?.action_candidate ?? '',
  }
  return {
    timezone,
    today,
    onboarding: ws?.onboarding_step ?? 'basics',
    profile,
    player:
      saved?.status === 'VALUE_CONFIRMED' && saved.value
        ? { ...profile, area: saved.area }
        : null,
    support: {
      hold: view.support_hold,
      reason: view.support_reason,
      epoch: ws?.support_epoch ?? 0,
    },
    world: {
      number: earth?.number ?? 1,
      completed: earth?.completed_tasks ?? 0,
      required: earth ? earth.required_tasks : 3,
      departureReady: earth?.departure_ready ?? false,
      journeyDay: earth?.journey_day ?? 0,
      practiceDays: earth?.practice_days ?? 0,
      carry: (earth?.choices ?? []).map((c) => ({ planId: c.plan_id, title: c.title })),
    },
    stage: toStage(view, today),
    conversation: toConversation(view),
    records: (ws?.completions ?? []).map((c) => {
      const step = steps.get(`${c.plan}:${c.step}`)
      return {
        key: `${c.plan}:${c.step}`,
        title: step?.title ?? '완료한 행동',
        minutes: step?.minutes ?? null,
        completedAt: c.occurred_at,
        day: localDay(timezone, new Date(c.occurred_at)),
      }
    }),
  }
}
