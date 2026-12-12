import { useServerFn } from '@tanstack/react-start'
import { useEffect } from 'react'
import type { Game } from '@/features/game/schemas'
import { companionQuote, draftCompanion } from './people.functions'
import { type Companion, planMark, titleKey, usePeople } from './people-store'

/** 같은 미션이나 같은 날의 한마디를 두 번 묻지 않게 기다리는 요청을 기억한다. */
const asking = new Set<string>()

/**
 * 진행 중인 미션에 동료가 없으면 에이전트에게 만들어 달라고 한다.
 * 미션은 단계마다 제목이 바뀌므로 같은 계획을 만난 동료가 먼저이고, 날마다 계획이 새로 생기는
 * 습관은 제목으로 알아본다. 사용자가 보낸 동료는 다시 만들지 않고, 지원 모드에서는 묻지 않는다.
 */
export function useMissionCompanions(game: Game) {
  const draft = useServerFn(draftCompanion)
  const quest = game.stage.kind === 'active' ? game.stage.quest : null
  const title = quest?.title
  const planId = quest?.planId
  const hold = game.support.hold
  const area = game.player?.area ?? null
  useEffect(() => {
    if (!title || !planId || hold) return
    const { companions, dismissed, linkPlan, addCompanion } = usePeople.getState()
    const next = companionFor(companions, dismissed, title, planId)
    if (next.kind === 'link') return linkPlan(next.id, planId)
    // 단계가 바뀌어도 같은 계획이면 한 번만 묻는다.
    const key = planMark(planId)
    if (next.kind === 'skip' || asking.has(key)) return
    asking.add(key)
    void draft({ data: { title, area } })
      .then((result) => {
        if (result.ok) addCompanion({ id: next.id, planIds: [planId], ...result.draft })
      })
      .finally(() => asking.delete(key))
  }, [title, planId, hold, area, draft])
}

/**
 * 진행 중인 미션에 동료를 어떻게 이어 줄지 정한다.
 *   link    이 계획을 이미 만난 동료, 또는 같은 제목(날마다 하는 습관)의 동료에게 잇는다.
 *   create  새 동료를 만든다.
 *   skip    사용자가 보낸 동료의 미션이면 아무것도 하지 않는다.
 */
export function companionFor(
  companions: Companion[],
  dismissed: string[],
  title: string,
  planId: string,
): { kind: 'link' | 'create' | 'skip'; id: string } {
  const id = titleKey(title)
  if (dismissed.includes(id) || dismissed.includes(planMark(planId)))
    return { kind: 'skip', id }
  const known =
    companions.find((c) => c.planIds.includes(planId)) ?? companions.find((c) => c.id === id)
  return known ? { kind: 'link', id: known.id } : { kind: 'create', id }
}

/** 동료와 함께하는 미션의 지금 모습. 제목은 서버 값에서 찾는다. */
export function missionOf(game: Game, companion: Companion) {
  const quest = game.stage.kind === 'active' ? game.stage.quest : null
  const active =
    quest &&
    (companion.planIds.includes(quest.planId) || titleKey(quest.title) === companion.id)
      ? quest
      : null
  const plans = new Set(companion.planIds)
  const done = game.records.filter(
    (record) => plans.has(record.key.split(':')[0]!) || titleKey(record.title) === companion.id,
  )
  const days = new Set(done.map((record) => record.day))
  const title =
    active?.title ??
    game.world.carry.find((choice) => titleKey(choice.title) === companion.id)?.title ??
    done[0]?.title ??
    null
  return { title, active, days: days.size, doneToday: days.has(game.today) }
}

/** 동료가 오늘 건네는 한마디. 하루에 한 번만 에이전트에게 묻고 그날은 같은 말을 보여준다. */
export function useDailyQuote(game: Game, companion: Companion, title: string | null) {
  const ask = useServerFn(companionQuote)
  const today = game.today
  const saved = usePeople((s) => s.quotes[companion.id])
  const fresh = saved?.day === today ? saved.text : null
  const hold = game.support.hold
  useEffect(() => {
    if (fresh || !title || hold) return
    const key = `${companion.id}:${today}`
    if (asking.has(key)) return
    asking.add(key)
    void ask({ data: { title, role: companion.role, day: today } })
      .then((result) => {
        if (result.ok) usePeople.getState().rememberQuote(companion.id, today, result.text)
      })
      .finally(() => asking.delete(key))
  }, [fresh, title, hold, companion.id, companion.role, today, ask])
  return fresh
}
