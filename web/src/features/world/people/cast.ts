import type { Blocked } from '../scene/actor'
import { fromScreen } from '../scene/geometry'
import type { At, ItemOf } from '../schemas'
import { companionModel, PLAYER_MODEL } from './look-of'
import type { Companion } from './people-store'

/** 서 있을 자리 둘레에 비워 둘 반지름 */
const ROOM = 0.6
/** 서로 떨어져 서는 거리 */
const APART = 1.3

/** 마을 가운데에서 가까운 빈자리부터 count개를 고른다. 같은 마을이면 늘 같은 자리다. */
export function castSpots(blocked: Blocked, count: number): At[] {
  const candidates: At[] = []
  for (let depth = -9; depth <= 9; depth += 0.5)
    for (let across = -4.5; across <= 4.5; across += 0.5)
      candidates.push(fromScreen([across, depth]))
  candidates.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
  const chosen: At[] = []
  for (const at of candidates) {
    if (chosen.length >= count) break
    const free = [0, 1, 2, 3, 4].every((i) => {
      if (i === 0) return !blocked(at)
      const a = (i / 4) * Math.PI * 2
      return !blocked([at[0] + Math.cos(a) * ROOM, at[1] + Math.sin(a) * ROOM])
    })
    if (free && chosen.every((c) => Math.hypot(c[0] - at[0], c[1] - at[1]) >= APART))
      chosen.push(at)
  }
  return chosen
}

const villager = (model: string, at: At): ItemOf<'actor'> => ({
  type: 'actor',
  model,
  height: 0.92,
  stops: [{ at, act: 'idle', wait: 2, face: 45 }],
  speed: 0.85,
})

/** 내 캐릭터와 미션 동료를 마을의 빈자리에 세운다. */
export function castItems(blocked: Blocked, companions: Companion[]) {
  const models = [PLAYER_MODEL, ...companions.map((c) => companionModel(c.id))]
  const spots = castSpots(blocked, models.length)
  return models.flatMap((model, i) => (spots[i] ? [villager(model, spots[i])] : []))
}
