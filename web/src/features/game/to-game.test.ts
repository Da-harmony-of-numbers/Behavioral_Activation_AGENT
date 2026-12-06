import { describe, expect, it } from 'vitest'
import type { z } from 'zod'
import { sessionViewSchema } from '@/server/backend/schemas'
import { gameSchema } from './schemas'
import { toGame } from './to-game'

const now = new Date('2026-11-29T03:00:00Z') // 서울 12:00
type Workspace = NonNullable<z.input<typeof sessionViewSchema>['goal_workspace']>

const plan = (id: string, day: string) => ({
  id,
  version: 2,
  habit_id: 'habit',
  mission_day: day,
  cue: '저녁을 먹고 나서',
  steps: [{ id: 'today', title: `${id} 행동`, minutes: 3, start: null }],
})
const done = (id: string) => ({ plan: id, step: 'today', occurred_at: '2026-11-28T16:00:00Z' })

function game(workspace: Workspace, hold = false) {
  const view = sessionViewSchema.parse({
    support_hold: hold,
    support_reason: null,
    experience: { settings: { timezone: 'Asia/Seoul' } },
    goal_workspace: workspace,
  })
  return gameSchema.parse(toGame(view, now))
}

describe('toGame', () => {
  it('사용자 답을 기다리는 단계를 진행 중인 약속보다 먼저 보여준다', () => {
    const { stage } = game({
      plans: [plan('old', '2026-11-29')],
      run: {
        thread_id: 't',
        status: 'WAITING',
        interrupts: [
          {
            interrupt_id: 'i',
            kind: 'plan_approval',
            actions: ['approve', 'shrink'],
            draft: plan('draft', '2026-11-30'),
          },
        ],
      },
    })
    expect(stage).toMatchObject({ kind: 'approval', quest: { planId: 'draft', version: 2 } })
  })

  it('상태 확인과 안전 확인을 일반 조건 입력과 구분한다', () => {
    const kind = (reason: string) =>
      game({
        run: {
          thread_id: 't',
          status: 'WAITING',
          interrupts: [{ interrupt_id: 'i', kind: 'conditions', actions: ['update'], reason }],
        },
      }).stage.kind
    expect(kind('SCREENING_REQUIRED')).toBe('screening')
    expect(kind('CURRENT_SAFETY')).toBe('safety')
    expect(kind('CARE_OFFER')).toBe('safety')
    expect(kind('INSUFFICIENT_TIME')).toBe('conditions')
  })

  it('지난 약속보다 오늘 이후의 약속을 먼저 보여준다', () => {
    const { stage } = game({ plans: [plan('past', '2026-11-27'), plan('next', '2026-11-30')] })
    expect(stage).toMatchObject({ kind: 'active', quest: { planId: 'next' } })
  })

  it('교체된 계획은 약속으로 보여주지 않는다', () => {
    const retired = { ...plan('a', '2026-11-29'), retired_at: '2026-11-29T01:00:00Z' }
    expect(game({ plans: [retired] }).stage.kind).toBe('idle')
  })

  it('오늘 실천을 마쳤으면 그날을 돌아본 뒤 다음 실천을 정한다', () => {
    const result = game({
      habit: { id: 'habit', title: '안부', minutes: 3 },
      plans: [plan('a', '2026-11-29')],
      completions: [done('a')],
    })
    expect(result.stage).toEqual({ kind: 'idle', hasHabit: true, reviewDay: '2026-11-29' })
    // UTC로는 28일이지만 사용자의 시간대에서는 29일이다.
    expect(result.records).toMatchObject([{ title: 'a 행동', day: '2026-11-29' }])
  })

  it('하지 못한 날의 회고는 대화와 추천 조정을 함께 옮긴다', () => {
    const review = (extra: object) =>
      game({
        habit: { id: 'habit', title: '걷기', minutes: 5 },
        plans: [plan('a', '2026-11-28')],
        request: { local_day: '2026-11-28' },
        run: {
          thread_id: 't',
          status: 'WAITING',
          interrupts: [
            {
              interrupt_id: 'i',
              kind: 'review',
              actions: ['reply', 'replan', 'record', 'rest'],
              review: { summary: '기운이 없었군요.', ...extra },
            },
          ],
        },
      }).stage
    const talk = [{ role: 'user', text: '기운이 없었어요' }]
    expect(review({ barrier: 'energy', suggestion: 'shrink', talk })).toMatchObject({
      kind: 'review',
      day: '2026-11-28',
      last: { title: 'a 행동', minutes: 3 },
      missed: { suggestion: 'shrink', talk },
    })
    // 완료한 뒤의 회고에는 대화가 없다.
    expect(review({})).toMatchObject({ kind: 'review', missed: null })
  })

  it('세계 진행도를 계산하지 않고 백엔드 값 그대로 옮긴다', () => {
    const { world } = game({
      earth: {
        number: 2,
        completed_tasks: 9,
        required_tasks: null,
        departure_ready: false,
        journey_day: 4,
        practice_days: 3,
        choices: [{ plan_id: 'a', title: '안부' }],
      },
    })
    expect(world).toMatchObject({
      number: 2,
      completed: 9,
      required: null,
      departureReady: false,
    })
    expect(world.carry).toEqual([{ planId: 'a', title: '안부' }])
  })
})
