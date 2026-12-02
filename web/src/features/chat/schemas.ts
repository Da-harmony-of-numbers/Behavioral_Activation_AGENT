import { z } from 'zod'

/** 캐릭터가 답할 때의 태도. 음성 무대에서 취하는 자세에 연결한다. */
export const presetSchema = z.enum(['calm', 'curious', 'empathy', 'encourage'])
export type Preset = z.infer<typeof presetSchema>

export const chatModeSchema = z.enum(['text', 'voice'])
export type ChatMode = z.infer<typeof chatModeSchema>

/** 음성 대화에서 캐릭터가 화면에 띄우는 행동 제안. 저장 버튼을 눌러야 오늘의 행동이 된다. */
export const proposalSchema = z.object({
  title: z.string().trim().min(1).max(60),
  minutes: z.number().int().min(1).max(30),
})
export type Proposal = z.infer<typeof proposalSchema>

// ── server fn 입력 ─────────────────────────────────────
const requestId = z.uuid()

export const chatInputSchema = z.object({
  requestId,
  day: z.iso.date(),
  text: z.string().trim().min(1).max(500),
})

export const utterancesInputSchema = z.object({
  requestId,
  utterances: z
    .array(
      z.object({
        id: z
          .string()
          .regex(/^[\w-]+$/)
          .max(100),
        role: z.enum(['user', 'assistant', 'assistant_interrupted']),
        text: z.string().trim().min(1).max(2000),
      }),
    )
    .min(1)
    .max(20),
})
export type Utterance = z.infer<typeof utterancesInputSchema>['utterances'][number]

export const offerInputSchema = z.object({ sdp: z.string().startsWith('v=0').max(20_000) })
export type OfferResult =
  { ok: true; sdp: string } | { ok: false; code: string; message: string }

/**
 * Realtime 서버 이벤트 중 쓰는 필드만 읽는다. 모르는 이벤트와 필드는 그대로 지나간다.
 * https://developers.openai.com/api/reference/resources/realtime/server-events
 */
export const realtimeEventSchema = z.looseObject({
  type: z.string(),
  response_id: z.string().optional(),
  item_id: z.string().optional(),
  delta: z.string().optional(),
  transcript: z.string().optional(),
  response: z
    .looseObject({
      id: z.string(),
      status: z.string().optional(),
      output: z.array(z.looseObject({ type: z.string() })).optional(),
    })
    .optional(),
  name: z.string().optional(),
  arguments: z.string().optional(),
  call_id: z.string().optional(),
})
export type RealtimeEvent = z.infer<typeof realtimeEventSchema>
