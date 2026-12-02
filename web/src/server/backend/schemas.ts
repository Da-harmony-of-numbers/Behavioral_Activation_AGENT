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

export const valueProfileSchema = z.object({
  display_name: z.string().default(''),
  routine: z.string().default(''),
  preference: z.string().default(''),
  action_candidate: z.string().nullish(),
  area: lifeAreaSchema,
  value: z.string().default(''),
  status: z.enum(['AREA_ONLY', 'VALUE_CONFIRMED']),
})
/** 영역을 고르기 전에 저장한 기본 정보 */
export const onboardingDraftSchema = z.object({
  display_name: z.string().default(''),
  routine: z.string().default(''),
})
export const preferencesSchema = z.object({
  timezone: z.string().default('Asia/Seoul'),
  value_profile: valueProfileSchema.nullish(),
  onboarding_draft: onboardingDraftSchema.nullish(),
})

/** 서버가 확인한 시작 단계. 첫 계획을 승인하면 done이 된다. */
export const onboardingStepSchema = z.enum([
  'basics',
  'area',
  'value',
  'readiness',
  'first_plan',
  'done',
])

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
  onboarding_step: onboardingStepSchema.nullish(),
  run: runSchema.nullish(),
  request: z.object({ local_day: z.string().nullish() }).nullish(),
  habit: topicSchema.nullish(),
  plans: z.array(planSchema).default([]),
  completions: z.array(completionSchema).default([]),
  earth: earthSchema.nullish(),
  support_epoch: z.number().int().default(0),
})

/** 문자와 음성이 함께 쓰는 대화의 한 마디. 음성 기록의 id는 통화의 item ID로 만든다. */
export const messageViewSchema = z.object({
  id: z.string(),
  role: z.string(),
  content: z.string(),
  created_at: z.string(),
})

export const sessionViewSchema = z.object({
  support_hold: z.boolean(),
  support_reason: z.string().nullable(),
  experience: z.object({
    settings: preferencesSchema,
    conversations: z.array(messageViewSchema).default([]),
  }),
  goal_workspace: workspaceSchema.nullish(),
})
export type SessionView = z.infer<typeof sessionViewSchema>

// ── 요청 ──────────────────────────────────────────────
const id = z.string().min(1).max(100)
const localDay = z.iso.date()

export const onboardingBasicsSchema = z.object({
  request_id: z.uuid(),
  step: z.literal('basics'),
  display_name: z.string().max(12),
  routine: z.string().max(160),
})
export const onboardingAreaSchema = z.object({
  request_id: z.uuid(),
  step: z.literal('area'),
  area: lifeAreaSchema,
})
export const onboardingProfileSchema = z.object({
  request_id: z.uuid(),
  step: z.literal('profile'),
  area: lifeAreaSchema,
  value: z.string().min(1).max(240),
  preference: z.string().max(160),
  action_candidate: z.string().max(160),
  /** 위험 신호만 확인하고 저장하지 않는다. */
  note: z.string().max(500),
})
export const onboardingRequestSchema = z.discriminatedUnion('step', [
  onboardingBasicsSchema,
  onboardingAreaSchema,
  onboardingProfileSchema,
])

export const habitEntrySchema = z.object({
  area: lifeAreaSchema,
  value: z.string().min(1).max(240),
  mode: z.enum(['suggest', 'direct']),
  scene: z.string().max(500),
  action: z.string().max(160),
})

export const goalProfileSchema = z.object({
  values: z.array(z.string()),
  preferences: z.array(z.string()),
  routines: z.array(z.string()),
})

export const goalRequestSchema = z.object({
  request_id: id,
  intent: z.enum(['HABIT', 'HABIT_CHECK', 'HABIT_SETUP', 'HABIT_REVIEW', 'CHAT']),
  local_day: localDay,
  // 시간 배치는 아직 화면에서 받지 않는다. 계기(cue)로 실천하는 흐름만 사용한다.
  calendar_known: z.literal(false),
  message: z.string().max(2000).optional(),
  energy: z.enum(['low', 'regular']).optional(),
  profile: goalProfileSchema.optional(),
  habit_entry: habitEntrySchema.optional(),
})

export const utteranceSchema = z.object({
  id: z
    .string()
    .regex(/^[\w-]+$/)
    .max(100),
  /** 사용자가 말을 시작해 끊긴 답. 기록에는 남지만 다음 대화의 맥락에서는 빠진다. */
  role: z.enum(['user', 'assistant', 'assistant_interrupted']),
  text: z.string().min(1).max(2000),
})
export const utterancesRequestSchema = z.object({
  utterances: z.array(utteranceSchema).min(1).max(20),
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

/** 미션 동료: 에이전트가 미션을 보고 만든 마을 사람과 그날의 한마디. 서버는 저장하지 않는다. */
export const companionRequestSchema = z.object({
  title: z.string().min(1).max(120),
  area: lifeAreaSchema.nullable().optional(),
})
export const companionDraftSchema = z.object({
  name: z.string().min(1).max(12),
  role: z.string().min(1).max(24),
  greeting: z.string().min(1).max(90),
  hair: z.enum(['short', 'long', 'bun', 'curly', 'cap']),
  outfit: z.enum(['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'brown']),
  prop: z.enum([
    'none',
    'book',
    'ball',
    'flower',
    'cup',
    'broom',
    'pencil',
    'bag',
    'headphones',
  ]),
})
export type CompanionDraft = z.infer<typeof companionDraftSchema>
export const quoteRequestSchema = z.object({
  title: z.string().min(1).max(120),
  role: z.string().min(1).max(24),
  day: z.iso.date(),
})
export const quoteSchema = z.object({ text: z.string().min(1).max(100) })
