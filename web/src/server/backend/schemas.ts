import { z } from 'zod'

/**
 * FastAPI가 주고받는 원본 모양(snake_case). 화면에서 쓰는 필드만 정의한다.
 * 이름과 필드가 docs/contracts/openapi.json과 맞는지 contract.test.ts에서 검사한다.
 */
export const lifeAreaSchema = z.enum([
  'RELATIONSHIPS',
  'EDUCATION_CAREER',
  'RECREATION',
  'MIND_BODY_SPIRIT',
  'DAILY_RESPONSIBILITIES',
])

export const decisionActionSchema = z.enum([
  'approve',
  'revise',
  'cancel',
  'select',
  'defer',
  'update',
  'replan',
  'record',
  'rest',
  'reschedule',
  'shrink',
  'detail',
  'first_step',
  'minimum',
  'shrink_step',
  'continue_safe',
  'support',
  'urgent_help',
])

export const errorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
})

export const sessionCreatedSchema = z.object({ access_token: z.string().min(1) })

// 설정은 전체를 다시 저장해야 하므로 모르는 필드도 버리지 않는다.
export const valueProfileSchema = z.looseObject({
  display_name: z.string().optional(),
  area: lifeAreaSchema,
  value: z.string().optional(),
  status: z.enum(['AREA_ONLY', 'VALUE_CONFIRMED']),
})
export const preferencesSchema = z.looseObject({
  timezone: z.string().default('Asia/Seoul'),
  onboarding_complete: z.boolean().optional(),
  value_profile: valueProfileSchema.nullish(),
})

export const scheduledStepSchema = z.object({
  id: z.string(),
  title: z.string(),
  minutes: z.number(),
  start: z.string().nullable(),
})

export const planSchema = z.object({
  id: z.string(),
  version: z.number(),
  steps: z.array(scheduledStepSchema),
  retired_at: z.string().nullish(),
  habit_id: z.string().nullish(),
  mission_day: z.string().nullish(),
  rationale: z.string().nullish(),
  cue: z.string().nullish(),
})

export const topicSchema = z.object({ id: z.string(), title: z.string(), minutes: z.number() })

export const practiceActionSchema = z.object({
  goal: z.string(),
  action: z.string(),
  cue: z.string().default(''),
  minutes: z.number().default(5),
})

export const interruptSchema = z.object({
  interrupt_id: z.string(),
  kind: z.enum(['topic_choice', 'first_action', 'conditions', 'plan_approval', 'review']),
  actions: z.array(decisionActionSchema),
  proposal: practiceActionSchema.nullish(),
  topics: z.array(topicSchema).default([]),
  draft: planSchema.nullish(),
  reason: z.string().nullish(),
  guidance: z.string().nullish(),
  review: z.looseObject({ summary: z.string().optional() }).nullish(),
})

export const runSchema = z.object({
  thread_id: z.string(),
  status: z.string(),
  interrupts: z.array(interruptSchema),
})

export const completionSchema = z.object({
  plan: z.string(),
  step: z.string(),
  occurred_at: z.string(),
})

export const earthSchema = z.object({
  number: z.number().int().min(1),
  completed_tasks: z.number().int().min(0),
  /** 예전 주간 정책으로 시작한 세계에는 목표 횟수가 없다. */
  required_tasks: z.number().int().nullable(),
  departure_ready: z.boolean(),
  journey_day: z.number(),
  practice_days: z.number(),
  choices: z.array(z.object({ plan_id: z.string(), title: z.string() })),
})

export const workspaceSchema = z.object({
  run: runSchema.nullish(),
  request: z.object({ local_day: z.string().nullish() }).nullish(),
  habit: topicSchema.nullish(),
  plans: z.array(planSchema).default([]),
  completions: z.array(completionSchema).default([]),
  earth: earthSchema.nullish(),
  support_epoch: z.number().int().default(0),
})

export const sessionViewSchema = z.object({
  support_hold: z.boolean(),
  support_reason: z.string().nullable(),
  experience: z.object({ settings: preferencesSchema }),
  goal_workspace: workspaceSchema.nullish(),
})
export type SessionView = z.infer<typeof sessionViewSchema>

// ── 요청 ──────────────────────────────────────────────
const id = z.string().min(1).max(100)
const localDay = z.iso.date()

export const preferencesRequestSchema = z.object({
  request_id: z.uuid(),
  settings: preferencesSchema,
})

export const habitEntrySchema = z.object({
  area: lifeAreaSchema,
  value: z.string().min(1).max(240),
  mode: z.enum(['suggest', 'direct']),
  scene: z.string().max(500),
  action: z.string().max(160),
})

export const goalRequestSchema = z.object({
  request_id: id,
  intent: z.enum(['HABIT', 'HABIT_SETUP', 'HABIT_REVIEW']),
  local_day: localDay,
  // 시간 배치는 아직 화면에서 받지 않는다. 계기(cue)로 실천하는 흐름만 사용한다.
  calendar_known: z.literal(false),
  message: z.string().max(2000).optional(),
  energy: z.enum(['low', 'regular']).optional(),
  profile: z.object({ values: z.array(z.string()) }).optional(),
  habit_entry: habitEntrySchema.optional(),
})

export const decisionSchema = z.object({
  action: decisionActionSchema,
  draft_id: z.string().optional(),
  version: z.number().int().min(1).optional(),
  topic_id: z.string().optional(),
  changes: z.record(z.string(), z.unknown()).optional(),
})

export const goalResumeRequestSchema = z.object({
  request_id: id,
  thread_id: z.string(),
  interrupt_id: z.string(),
  decision: decisionSchema,
})

export const assessmentRequestSchema = z.object({
  request_id: z.uuid(),
  answers: z.array(z.number().int().min(0).max(3)).length(9),
})

export const goalCompletionRequestSchema = z.object({
  event_id: id,
  plan_id: z.string(),
  version: z.number().int().min(1),
  step_id: z.string(),
  occurred_at: z.iso.datetime(),
})

export const earthRequestSchema = z.object({
  request_id: id,
  action: z.literal('depart'),
  world: z.number().int().min(1),
  plan_id: z.string(),
})

export const eventRequestSchema = z.object({ event_id: z.uuid(), kind: z.literal('help') })

export const supportReturnRequestSchema = z.object({
  request_id: id,
  support_epoch: z.number().int().min(0),
  message: z.string().min(1).max(2000),
})
