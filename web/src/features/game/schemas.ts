import { z } from 'zod'
import {
  decisionActionSchema,
  lifeAreaSchema,
  onboardingStepSchema,
} from '@/server/backend/schemas'

/** 화면이 쓰는 게임 상태. 백엔드 값을 옮긴 것이며 진행도를 따로 계산하지 않는다. */
export const areaSchema = lifeAreaSchema
export type Area = z.infer<typeof areaSchema>

export const energySchema = z.enum(['regular', 'low'])
export type Energy = z.infer<typeof energySchema>

export const decisionNameSchema = decisionActionSchema
export type DecisionName = z.infer<typeof decisionNameSchema>

export const questSchema = z.object({
  planId: z.string(),
  version: z.number().int(),
  stepId: z.string(),
  title: z.string(),
  minutes: z.number(),
  day: z.string().nullable(),
  /** 정한 시각(ISO). 계기로 실천하면 없다. */
  startsAt: z.string().nullable(),
  /** '저녁을 먹고 나서' 같은 계기 */
  cue: z.string().nullable(),
  rationale: z.string().nullable(),
})
export type Quest = z.infer<typeof questSchema>

const waiting = {
  threadId: z.string(),
  interruptId: z.string(),
  actions: z.array(decisionNameSchema),
  guidance: z.string().nullable(),
}

/** 지금 보여줄 단계 하나. 백엔드가 사용자 답을 기다리는 지점이 항상 먼저다. */
export const stageSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('idle'),
    hasHabit: z.boolean(),
    /** 값이 있으면 이 날의 실천을 돌아보고 다음 실천을 정한다. */
    reviewDay: z.string().nullable(),
  }),
  z.object({ kind: z.literal('running') }),
  z.object({ kind: z.literal('active'), quest: questSchema }),
  z.object({ kind: z.literal('screening'), ...waiting }),
  z.object({ kind: z.literal('safety'), ...waiting }),
  z.object({ kind: z.literal('conditions'), ...waiting, reason: z.string().nullable() }),
  z.object({
    kind: z.literal('topics'),
    ...waiting,
    topics: z.array(z.object({ id: z.string(), title: z.string(), minutes: z.number() })),
  }),
  z.object({
    kind: z.literal('proposal'),
    ...waiting,
    goal: z.string(),
    action: z.string(),
    minutes: z.number(),
    cue: z.string(),
  }),
  z.object({
    kind: z.literal('approval'),
    ...waiting,
    quest: questSchema,
    steps: z.array(z.object({ title: z.string(), minutes: z.number() })),
  }),
  z.object({
    kind: z.literal('review'),
    ...waiting,
    summary: z.string().nullable(),
    day: z.string().nullable(),
    /** 방금 돌아보는 행동. 같은 크기로 다시 하거나 더 작게 바꿀 때 쓴다. */
    last: z.object({ title: z.string(), minutes: z.number() }).nullable(),
    /** 하지 못한 날의 대화. 완료한 뒤의 회고에서는 null이다. */
    missed: z
      .object({
        talk: z.array(z.object({ role: z.enum(['user', 'agent']), text: z.string() })),
        suggestion: z.enum(['shrink', 'reschedule', 'swap', 'rest']),
      })
      .nullable(),
  }),
])
export type Stage = z.infer<typeof stageSchema>
export type StageOf<K extends Stage['kind']> = Extract<Stage, { kind: K }>

export const recordSchema = z.object({
  key: z.string(),
  title: z.string(),
  minutes: z.number().nullable(),
  completedAt: z.string(),
  day: z.string(),
})

export const worldProgressSchema = z.object({
  number: z.number().int().min(1),
  completed: z.number().int().min(0),
  required: z.number().int().nullable(),
  departureReady: z.boolean(),
  journeyDay: z.number(),
  practiceDays: z.number(),
  /** 다음 시대로 이어갈 수 있는 실천 */
  carry: z.array(z.object({ planId: z.string(), title: z.string() })),
})
export type WorldProgress = z.infer<typeof worldProgressSchema>

/** 지금까지 저장한 내 정보. 아직 고르지 않은 값은 비어 있다. */
export const profileSchema = z.object({
  name: z.string(),
  routine: z.string(),
  area: areaSchema.nullable(),
  value: z.string(),
  preference: z.string(),
  /** 가치보다 먼저 적어 둔 행동. 승인하기 전까지는 후보일 뿐이다. */
  actionCandidate: z.string(),
})
export type Profile = z.infer<typeof profileSchema>

/** 가치까지 정한 사용자의 정보 */
export const playerSchema = profileSchema.extend({ area: areaSchema })
export type Player = z.infer<typeof playerSchema>

export const gameSchema = z.object({
  timezone: z.string(),
  today: z.string(),
  /** 서버가 확인한 시작 단계. 화면에서 따로 계산하지 않는다. */
  onboarding: onboardingStepSchema,
  profile: profileSchema,
  player: playerSchema.nullable(),
  support: z.object({
    hold: z.boolean(),
    reason: z.string().nullable(),
    epoch: z.number().int(),
  }),
  world: worldProgressSchema,
  stage: stageSchema,
  records: z.array(recordSchema),
})
export type Game = z.infer<typeof gameSchema>

// ── server fn 입력 ─────────────────────────────────────
const requestId = z.uuid()
const day = z.iso.date()
const text = (max: number) => z.string().trim().max(max)

export const basicsInputSchema = z.object({ requestId, name: text(12), routine: text(160) })
export const areaInputSchema = z.object({ requestId, area: areaSchema })
export const profileInputSchema = z.object({
  requestId,
  day,
  area: areaSchema,
  value: text(240).min(1),
  preference: text(160),
  actionCandidate: text(160),
  /** 최근 경험. 위험 신호만 확인하고 저장하지 않는다. */
  note: text(500),
})
export const checkInputSchema = z.object({ requestId, day })

export const askQuestInputSchema = z
  .object({
    requestId,
    day,
    energy: energySchema,
    area: areaSchema,
    value: text(240).min(1),
    preference: text(160),
    routine: text(160),
    mode: z.enum(['suggest', 'direct']),
    scene: text(500),
    action: text(160),
  })
  .refine((v) => v.mode === 'suggest' || v.action.length > 0, {
    path: ['action'],
    message: '해보고 싶은 행동을 적어 주세요.',
  })

export const continueHabitInputSchema = z.object({ requestId, day, energy: energySchema })
export const reviewInputSchema = z.object({ requestId, day })
/** 정한 행동을 하지 못했을 때. 무엇이 걸렸는지 한마디로 시작한다. */
export const missedInputSchema = z.object({ requestId, day, message: text(500).min(1) })

export const decisionInputSchema = z.object({
  requestId,
  threadId: z.string(),
  interruptId: z.string(),
  action: decisionNameSchema,
  draft: z.object({ id: z.string(), version: z.number().int().min(1) }).optional(),
  topicId: z.string().optional(),
  changes: z
    .object({
      goal: text(160).min(1),
      action: text(160).min(1),
      cue: text(160),
      minutes: z.number().int().min(1).max(60),
      nextDay: day,
      smaller: z.boolean(),
      autoShrink: z.boolean(),
      confirm: z.boolean(),
      /** 회고 대화에 이어서 하는 말 */
      message: text(500).min(1),
    })
    .partial()
    .optional(),
})

export const screeningInputSchema = z.object({
  requestId,
  threadId: z.string(),
  interruptId: z.string(),
  answers: z.array(z.number().int().min(0).max(3)).length(9),
})

export const completeInputSchema = z.object({
  requestId,
  planId: z.string(),
  version: z.number().int().min(1),
  stepId: z.string(),
  occurredAt: z.iso.datetime(),
})

export const departInputSchema = z.object({
  requestId,
  world: z.number().int().min(1),
  planId: z.string(),
})

export const helpInputSchema = z.object({ requestId })

export const supportReturnInputSchema = z.object({
  requestId,
  epoch: z.number().int().min(0),
  message: text(2000).min(1),
})

export const commandResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), game: gameSchema }),
  z.object({ ok: z.literal(false), code: z.string(), message: z.string() }),
])
export type CommandResult = z.infer<typeof commandResultSchema>
