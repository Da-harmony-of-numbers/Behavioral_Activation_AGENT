import { createServerFn } from '@tanstack/react-start'
import { attempt } from '@/features/game/attempt.server'
import { BackendError, backend } from '@/server/backend/client.server'
import { requireToken } from '@/server/session.server'
import {
  chatInputSchema,
  type OfferResult,
  offerInputSchema,
  utterancesInputSchema,
} from './schemas'

/** 문자로 말한다. 답은 대화 기록에 저장되고, 진행 중인 계획은 그대로 둔다. */
export const sendChat = createServerFn({ method: 'POST' })
  .validator(chatInputSchema)
  .handler(({ data }) =>
    attempt(() =>
      backend.startGoal(requireToken(), {
        request_id: data.requestId,
        intent: 'CHAT',
        local_day: data.day,
        calendar_known: false,
        message: data.text,
      }),
    ),
  )

/** 음성 통화의 최종 자막을 같은 대화 기록에 남긴다. 같은 발화는 한 번만 저장된다. */
export const saveUtterances = createServerFn({ method: 'POST' })
  .validator(utterancesInputSchema)
  .handler(({ data }) =>
    attempt(() => backend.saveUtterances(requireToken(), { utterances: data.utterances })),
  )

/** 브라우저의 WebRTC offer를 서버에 전하고 answer를 받는다. API 키는 서버에만 있다. */
export const startVoiceCall = createServerFn({ method: 'POST' })
  .validator(offerInputSchema)
  .handler(async ({ data }): Promise<OfferResult> => {
    try {
      return { ok: true, sdp: await backend.voiceCall(requireToken(), data.sdp) }
    } catch (error) {
      if (error instanceof BackendError)
        return { ok: false, code: error.code, message: error.message }
      throw error
    }
  })
