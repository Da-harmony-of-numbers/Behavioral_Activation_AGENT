import { createServerFn } from '@tanstack/react-start'
import { BackendError, backend } from '@/server/backend/client.server'
import type { SessionView } from '@/server/backend/schemas'
import { clearToken, createSession, readToken, requireToken } from '@/server/session.server'
import * as s from './schemas'
import { VARIED_ROUTINE } from './routines'
import { toGame } from './to-game'

/** 백엔드의 공통 안내만으로 다음에 할 일을 알기 어려운 오류 */
const hints: Record<string, string> = {
  FOLLOW_UP_REQUIRED: '전문가의 확인이 끝난 뒤에 다시 시작할 수 있어요.',
  STALE_INTERRUPT: '내용이 바뀌었어요. 새로 나온 내용을 확인해 주세요.',
  WORLD_DEPARTURE_UNAVAILABLE: '아직 다음 시대로 갈 수 없어요. 진행 상황을 확인해 주세요.',
}

/**
 * 백엔드가 응답에 담아 준 최신 상태를 함께 돌려줘서 다시 조회하지 않게 한다.
 * 예상한 백엔드 오류는 값으로 돌려주고, 나머지는 그대로 던진다.
 */
async function attempt(work: () => Promise<SessionView>): Promise<s.CommandResult> {
  try {
    return { ok: true, game: s.gameSchema.parse(toGame(await work())) }
  } catch (error) {
    if (error instanceof BackendError)
      return {
        ok: false,
        code: error.code,
        message: hints[error.code] ?? error.message,
      }
    throw error
  }
}

export const getGame = createServerFn({ method: 'GET' }).handler(
  async (): Promise<s.Game | null> => {
    const token = readToken()
    if (!token) return null
    try {
      return s.gameSchema.parse(toGame(await backend.state(token)))
    } catch (error) {
      if (error instanceof BackendError && error.status === 401) {
        clearToken()
        return null
      }
      throw error
    }
  },
)

/** 확인한 선호와 반복되는 순간만 제안에 쓴다. */
const goalProfile = ({
  value,
  preference,
  routine,
}: Pick<s.Profile, 'value' | 'preference' | 'routine'>) => ({
  values: value ? [value] : [],
  preferences: preference ? [preference] : [],
  routines: routine && routine !== VARIED_ROUTINE ? [routine] : [],
})

function startCheck(token: string, view: SessionView, requestId: string, day: string) {
  const {
    value = '',
    preference = '',
    routine = '',
  } = view.experience.settings.value_profile ?? {}
  return backend.startGoal(token, {
    request_id: requestId,
    intent: 'HABIT_CHECK',
    local_day: day,
    calendar_known: false,
    profile: goalProfile({ value, preference, routine }),
  })
}

export const saveBasics = createServerFn({ method: 'POST' })
  .validator(s.basicsInputSchema)
  .handler(({ data }) =>
    attempt(async () =>
      backend.saveOnboarding(readToken() ?? (await createSession()), {
        request_id: data.requestId,
        step: 'basics',
        display_name: data.name,
        routine: data.routine,
      }),
    ),
  )

/** 영역만 저장하고 나중에 이어서 정한다. */
export const saveArea = createServerFn({ method: 'POST' })
  .validator(s.areaInputSchema)
  .handler(({ data }) =>
    attempt(() =>
      backend.saveOnboarding(requireToken(), {
        request_id: data.requestId,
        step: 'area',
        area: data.area,
      }),
    ),
  )

/** 가치와 선호를 저장한다. 상태 확인이 남아 있으면 바로 이어서 연다. */
export const saveProfile = createServerFn({ method: 'POST' })
  .validator(s.profileInputSchema)
  .handler(({ data }) =>
    attempt(async () => {
      const token = requireToken()
      const view = await backend.saveOnboarding(token, {
        request_id: data.requestId,
        step: 'profile',
        area: data.area,
        value: data.value,
        preference: data.preference,
        action_candidate: data.actionCandidate,
        note: data.note,
      })
      if (view.support_hold || view.goal_workspace?.onboarding_step !== 'readiness') return view
      return startCheck(token, view, `${data.requestId}:check`, data.day)
    }),
  )

export const checkReadiness = createServerFn({ method: 'POST' })
  .validator(s.checkInputSchema)
  .handler(({ data }) =>
    attempt(async () => {
      const token = requireToken()
      return startCheck(token, await backend.state(token), data.requestId, data.day)
    }),
  )

export const askForQuest = createServerFn({ method: 'POST' })
  .validator(s.askQuestInputSchema)
  .handler(({ data }) =>
    attempt(() =>
      backend.startGoal(requireToken(), {
        request_id: data.requestId,
        intent: 'HABIT_SETUP',
        local_day: data.day,
        calendar_known: false,
        energy: data.energy,
        profile: goalProfile(data),
        habit_entry: {
          area: data.area,
          value: data.value,
          mode: data.mode,
          // 지금 고른 방법에 쓴 글만 보낸다. 직접 쓴 행동이 함께 가면 추천하지 않는다.
          scene: data.mode === 'suggest' ? data.scene : '',
          action: data.mode === 'direct' ? data.action : '',
        },
      }),
    ),
  )

export const continueHabit = createServerFn({ method: 'POST' })
  .validator(s.continueHabitInputSchema)
  .handler(({ data }) =>
    attempt(() =>
      backend.startGoal(requireToken(), {
        request_id: data.requestId,
        intent: 'HABIT',
        local_day: data.day,
        calendar_known: false,
        energy: data.energy,
      }),
    ),
  )

export const reviewQuest = createServerFn({ method: 'POST' })
  .validator(s.reviewInputSchema)
  .handler(({ data }) =>
    attempt(() =>
      backend.startGoal(requireToken(), {
        request_id: data.requestId,
        intent: 'HABIT_REVIEW',
        local_day: data.day,
        calendar_known: false,
        message: '실천을 마쳤어요.',
      }),
    ),
  )

export const reportMissed = createServerFn({ method: 'POST' })
  .validator(s.missedInputSchema)
  .handler(({ data }) =>
    attempt(() =>
      backend.startGoal(requireToken(), {
        request_id: data.requestId,
        intent: 'HABIT_REVIEW',
        outcome: 'missed',
        local_day: data.day,
        calendar_known: false,
        message: data.message,
      }),
    ),
  )

export const decide = createServerFn({ method: 'POST' })
  .validator(s.decisionInputSchema)
  .handler(({ data }) =>
    attempt(() => {
      const { nextDay, autoShrink, ...changes } = data.changes ?? {}
      return backend.resumeGoal(requireToken(), {
        request_id: data.requestId,
        thread_id: data.threadId,
        interrupt_id: data.interruptId,
        decision: {
          action: data.action,
          ...(data.draft ? { draft_id: data.draft.id, version: data.draft.version } : {}),
          ...(data.topicId ? { topic_id: data.topicId } : {}),
          changes: {
            ...changes,
            ...(nextDay ? { next_day: nextDay } : {}),
            ...(autoShrink !== undefined ? { auto_shrink: autoShrink } : {}),
          },
        },
      })
    }),
  )

export const submitScreening = createServerFn({ method: 'POST' })
  .validator(s.screeningInputSchema)
  .handler(({ data }) =>
    attempt(async () => {
      const token = requireToken()
      const view = await backend.saveAssessment(token, {
        request_id: data.requestId,
        answers: data.answers,
      })
      // 백엔드가 지원 화면으로 전환했다면 계획을 이어가지 않는다.
      if (view.support_hold) return view
      return backend.resumeGoal(token, {
        request_id: `${data.requestId}:resume`,
        thread_id: data.threadId,
        interrupt_id: data.interruptId,
        decision: { action: 'update' },
      })
    }),
  )

export const completeQuest = createServerFn({ method: 'POST' })
  .validator(s.completeInputSchema)
  .handler(({ data }) =>
    attempt(() =>
      backend.completeStep(requireToken(), {
        event_id: data.requestId,
        plan_id: data.planId,
        version: data.version,
        step_id: data.stepId,
        occurred_at: data.occurredAt,
      }),
    ),
  )

export const departWorld = createServerFn({ method: 'POST' })
  .validator(s.departInputSchema)
  .handler(({ data }) =>
    attempt(() =>
      backend.moveWorld(requireToken(), {
        request_id: data.requestId,
        action: 'depart',
        world: data.world,
        plan_id: data.planId,
      }),
    ),
  )

export const requestHelp = createServerFn({ method: 'POST' })
  .validator(s.helpInputSchema)
  .handler(({ data }) =>
    attempt(() =>
      backend.sendEvent(requireToken(), { event_id: data.requestId, kind: 'help' }),
    ),
  )

export const returnFromSupport = createServerFn({ method: 'POST' })
  .validator(s.supportReturnInputSchema)
  .handler(({ data }) =>
    attempt(() =>
      backend.returnFromSupport(requireToken(), {
        request_id: data.requestId,
        support_epoch: data.epoch,
        message: data.message,
      }),
    ),
  )

/** 개발 서버에서만 쿠키를 지운다. 백엔드의 기록과 지원 상태는 바꾸지 않는다. */
export const forgetSession = createServerFn({ method: 'POST' }).handler(async () => {
  if (!import.meta.env.DEV) throw new Error('Not available')
  clearToken()
})
