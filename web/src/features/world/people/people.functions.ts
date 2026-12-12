import { createServerFn } from '@tanstack/react-start'
import { BackendError, backend } from '@/server/backend/client.server'
import { requireToken } from '@/server/session.server'
import { HAIR_COLOR } from './looks'
import {
  companionInputSchema,
  type DraftResult,
  type QuoteResult,
  quoteInputSchema,
} from './schemas'

/** 예상한 백엔드 오류는 값으로 돌려주고, 나머지는 그대로 던진다. */
function failure(error: unknown) {
  if (error instanceof BackendError)
    return { ok: false as const, code: error.code, message: error.message }
  throw error
}

/** 승인한 미션을 보고 에이전트가 함께할 마을 사람을 만든다. */
export const draftCompanion = createServerFn({ method: 'POST' })
  .validator(companionInputSchema)
  .handler(async ({ data }): Promise<DraftResult> => {
    try {
      const draft = await backend.draftCompanion(requireToken(), {
        title: data.title,
        area: data.area,
      })
      // 머리색은 에이전트가 고르지 않으므로 이름에서 정해 사람마다 다르게 한다.
      const hairColor =
        [...draft.name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % HAIR_COLOR.length
      return {
        ok: true,
        draft: {
          name: draft.name,
          role: draft.role,
          greeting: draft.greeting,
          style: { hair: draft.hair, hairColor, outfit: draft.outfit, prop: draft.prop },
        },
      }
    } catch (error) {
      return failure(error)
    }
  })

/** 미션 동료가 오늘 건넬 한마디 */
export const companionQuote = createServerFn({ method: 'POST' })
  .validator(quoteInputSchema)
  .handler(async ({ data }): Promise<QuoteResult> => {
    try {
      const quote = await backend.companionQuote(requireToken(), data)
      return { ok: true, text: quote.text }
    } catch (error) {
      return failure(error)
    }
  })
