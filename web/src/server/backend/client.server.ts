import type { z } from 'zod'
import { readEnv } from '../env'
import * as s from './schemas'

export class BackendError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

async function request<T extends z.ZodType>(
  path: string,
  response: T,
  init: { method: 'GET' | 'POST'; token?: string; body?: unknown },
): Promise<z.infer<T>> {
  let result: Response
  try {
    result = await fetch(readEnv().BACKEND_URL + path, {
      method: init.method,
      headers: {
        'Content-Type': 'application/json',
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      // 백엔드의 모델 호출 제한(35초 × 최대 2회)보다 길게 기다린다.
      signal: AbortSignal.timeout(80_000),
    })
  } catch {
    throw new BackendError(
      0,
      'CONNECTION_ERROR',
      '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.',
    )
  }
  const json: unknown = await result.json().catch(() => null)
  if (!result.ok) {
    const known = s.errorSchema.safeParse(json)
    throw new BackendError(
      result.status,
      known.success ? known.data.error.code : 'REQUEST_ERROR',
      known.success ? known.data.error.message : '입력 내용을 확인하고 다시 시도해 주세요.',
    )
  }
  return response.parse(json)
}

/** 요청을 zod로 검증해 보내고, 갱신된 세션 상태를 검증해 돌려준다. */
const command =
  <T extends z.ZodType>(path: string, schema: T) =>
  (token: string, body: z.input<T>) =>
    request(path, s.sessionViewSchema, { method: 'POST', token, body: schema.parse(body) })

/** 음성 통화를 연다. 브라우저의 WebRTC offer를 보내고 answer를 받는다. 본문은 JSON이 아니라 SDP다. */
async function voiceCall(token: string, offer: string): Promise<string> {
  let result: Response
  try {
    result = await fetch(readEnv().BACKEND_URL + '/api/voice/calls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/sdp', Authorization: `Bearer ${token}` },
      body: offer,
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new BackendError(0, 'CONNECTION_ERROR', '서버에 연결하지 못했어요.')
  }
  const text = await result.text()
  if (!result.ok) {
    const known = s.errorSchema.safeParse(
      (() => {
        try {
          return JSON.parse(text)
        } catch {
          return null
        }
      })(),
    )
    throw new BackendError(
      result.status,
      known.success ? known.data.error.code : 'VOICE_CONNECTION_FAILED',
      known.success ? known.data.error.message : '음성 연결을 만들지 못했어요.',
    )
  }
  return text
}

export const backend = {
  createSession: () => request('/api/sessions', s.sessionCreatedSchema, { method: 'POST' }),
  state: (token: string) =>
    request('/api/state', s.sessionViewSchema, { method: 'GET', token }),
  saveOnboarding: command('/api/onboarding', s.onboardingRequestSchema),
  saveAssessment: command('/api/assessments', s.assessmentRequestSchema),
  sendEvent: command('/api/events', s.eventRequestSchema),
  startGoal: command('/api/goals/start', s.goalRequestSchema),
  resumeGoal: command('/api/goals/resume', s.goalResumeRequestSchema),
  completeStep: command('/api/goals/complete', s.goalCompletionRequestSchema),
  moveWorld: command('/api/goals/world', s.earthRequestSchema),
  returnFromSupport: command('/api/goals/support-return', s.supportReturnRequestSchema),
  saveUtterances: command('/api/voice/utterances', s.utterancesRequestSchema),
  voiceCall,
  draftCompanion: (token: string, body: z.input<typeof s.companionRequestSchema>) =>
    request('/api/companions/draft', s.companionDraftSchema, {
      method: 'POST',
      token,
      body: s.companionRequestSchema.parse(body),
    }),
  companionQuote: (token: string, body: z.input<typeof s.quoteRequestSchema>) =>
    request('/api/companions/quote', s.quoteSchema, {
      method: 'POST',
      token,
      body: s.quoteRequestSchema.parse(body),
    }),
}
