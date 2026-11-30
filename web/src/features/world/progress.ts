import { eras } from './eras'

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
