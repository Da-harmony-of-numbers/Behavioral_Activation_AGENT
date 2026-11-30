import { eras } from './eras'
import type { Era } from './schemas'

/** 처음부터 있던 것과 지금까지 생긴 것 중에 다음 시대로 떠날 때 날아오를 우주선 조각이 있는가 */
export const hasVessel = (era: Era, unlocked: number) =>
  [...era.base, ...era.upgrades.slice(0, unlocked).flatMap((upgrade) => upgrade.items)].some(
    (item) =>
      (item.type === 'model' || item.type === 'block' || item.type === 'part') && item.launch,
  )

type Progress = { number: number; completed: number; required: number | null }

/**
 * 백엔드의 세계 번호와 실천 횟수를 화면의 시대와 건물 수로 바꾼다.
 * 준비한 시대보다 멀리 가면 마지막 시대를 계속 보여준다.
 */
export function eraProgress({ number, completed, required }: Progress) {
  const era = eras[Math.min(number, eras.length) - 1]!
  const total = era.upgrades.length
  const goal = required ?? total
  const ratio = Math.min(1, completed / goal)
  return {
    era,
    unlocked: Math.floor(ratio * total + 1e-6),
    percent: Math.round(ratio * 100),
  }
}
