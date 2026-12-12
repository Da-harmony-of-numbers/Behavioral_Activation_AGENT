import { z } from 'zod'
import { areaSchema } from '@/features/game/schemas'
import { styleSchema } from './looks'

/** 미션 동료를 만들어 달라고 할 때 보내는 미션 */
export const companionInputSchema = z.object({
  title: z.string().min(1).max(120),
  area: areaSchema.nullable(),
})

/** 그날의 한마디를 물을 때 보내는 것 */
export const quoteInputSchema = z.object({
  title: z.string().min(1).max(120),
  role: z.string().min(1).max(24),
  day: z.iso.date(),
})

/** 에이전트가 만든 미션 동료 (화면에서 쓰는 모양) */
export const companionDraftSchema = z.object({
  name: z.string(),
  role: z.string(),
  greeting: z.string(),
  style: styleSchema,
})
export type CompanionDraft = z.infer<typeof companionDraftSchema>

type Failure = { ok: false; code: string; message: string }
export type DraftResult = { ok: true; draft: CompanionDraft } | Failure
export type QuoteResult = { ok: true; text: string } | Failure
