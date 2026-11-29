import { describe, expect, it } from 'vitest'
import { eras } from './eras'
import { eraProgress } from './progress'

describe('eraProgress', () => {
  it('실천할 때마다 새로 생기는 것이 하나 이상 있다', () => {
    eras.forEach((_, index) => {
      const number = index + 1
      const required = number * 2 + 1
      for (let completed = 1; completed <= required; completed++) {
        const before = eraProgress({ number, completed: completed - 1, required })
        const after = eraProgress({ number, completed, required })
        expect(after.unlocked).toBeGreaterThan(before.unlocked)
      }
    })
  })

  it('목표를 채우면 모두 생기고, 더 실천해도 넘치지 않는다', () => {
    const total = eras[0]!.upgrades.length
    expect(eraProgress({ number: 1, completed: 3, required: 3 }).unlocked).toBe(total)
    expect(eraProgress({ number: 1, completed: 9, required: 3 })).toMatchObject({
      unlocked: total,
      percent: 100,
    })
  })

  it('준비한 시대보다 멀리 가도 마지막 시대를 보여준다', () => {
    expect(eraProgress({ number: 99, completed: 0, required: 199 }).era).toBe(eras.at(-1))
  })
})
