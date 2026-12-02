import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import * as s from './schemas'

const propertySchema = z.looseObject({
  enum: z.array(z.union([z.string(), z.number()])).optional(),
})
const contract = z
  .object({
    components: z.object({
      schemas: z.record(
        z.string(),
        z.looseObject({
          properties: z.record(z.string(), propertySchema).default({}),
          required: z.array(z.string()).default([]),
        }),
      ),
    }),
  })
  .parse(
    JSON.parse(
      readFileSync(new URL('../../../../docs/contracts/openapi.json', import.meta.url), 'utf8'),
    ),
  ).components.schemas

const responses = {
  SessionCreated: s.sessionCreatedSchema,
  SessionView: s.sessionViewSchema,
  GoalWorkspace: s.workspaceSchema,
  GoalRun: s.runSchema,
  GoalInterrupt: s.interruptSchema,
  GoalPlan: s.planSchema,
  ScheduledStep: s.scheduledStepSchema,
  GoalCompletion: s.completionSchema,
  EarthWorld: s.earthSchema,
  PracticeAction: s.practiceActionSchema,
  Topic: s.topicSchema,
  Preferences: s.preferencesSchema,
  ValueProfile: s.valueProfileSchema,
  OnboardingDraft: s.onboardingDraftSchema,
  MessageView: s.messageViewSchema,
  CompanionDraft: s.companionDraftSchema,
  Quote: s.quoteSchema,
}

const requests = {
  OnboardingBasics: s.onboardingBasicsSchema,
  OnboardingArea: s.onboardingAreaSchema,
  OnboardingProfile: s.onboardingProfileSchema,
  GoalProfile: s.goalProfileSchema,
  AssessmentRequest: s.assessmentRequestSchema,
  EventRequest: s.eventRequestSchema,
  GoalRequest: s.goalRequestSchema,
  HabitEntry: s.habitEntrySchema,
  Decision: s.decisionSchema,
  GoalResumeRequest: s.goalResumeRequestSchema,
  GoalCompletionRequest: s.goalCompletionRequestSchema,
  EarthRequest: s.earthRequestSchema,
  SupportReturnRequest: s.supportReturnRequestSchema,
  Utterance: s.utteranceSchema,
  UtterancesRequest: s.utterancesRequestSchema,
  CompanionRequest: s.companionRequestSchema,
  QuoteRequest: s.quoteRequestSchema,
}

describe('백엔드 OpenAPI 계약', () => {
  it.each(Object.entries({ ...responses, ...requests }))(
    '%s의 필드가 모두 있다',
    (name, schema) => {
      const fields = Object.keys(contract[name]?.properties ?? {})
      expect(fields).toEqual(expect.arrayContaining(Object.keys(schema.shape)))
    },
  )

  it.each(Object.entries(requests))('%s의 필수 필드를 빠뜨리지 않는다', (name, schema) => {
    expect(Object.keys(schema.shape)).toEqual(expect.arrayContaining(contract[name]!.required))
  })

  it('선택지 목록이 같다', () => {
    expect([...s.decisionActionSchema.options].sort()).toEqual(
      [...contract.Decision!.properties.action!.enum!].sort(),
    )
    expect([...s.lifeAreaSchema.options].sort()).toEqual(
      [...contract.ValueProfile!.properties.area!.enum!].sort(),
    )
    const step = z
      .object({ anyOf: z.array(z.looseObject({ enum: z.array(z.string()).optional() })) })
      .parse(contract.GoalWorkspace!.properties.onboarding_step)
    expect([...s.onboardingStepSchema.options].sort()).toEqual(
      step.anyOf.flatMap((option) => option.enum ?? []).sort(),
    )
    expect([...s.interruptSchema.shape.kind.options].sort()).toEqual(
      [...contract.GoalInterrupt!.properties.kind!.enum!].sort(),
    )
  })
})
