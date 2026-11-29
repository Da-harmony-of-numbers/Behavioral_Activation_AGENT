import { z } from 'zod'
import { decisionActionSchema, lifeAreaSchema } from '@/server/backend/schemas'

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

export const gameSchema = z.object({
  timezone: z.string(),
  today: z.string(),
  player: z.object({ name: z.string(), area: areaSchema, value: z.string() }).nullable(),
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

export const beginInputSchema = z.object({
  requestId,
  name: text(12),
  area: areaSchema,
  value: text(240).min(1, '중요하게 여기는 것을 한 문장으로 적어 주세요.'),
})

export const askQuestInputSchema = z
  .object({
    requestId,
    day,
    energy: energySchema,
    area: areaSchema,
    value: text(240).min(1),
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
