import { useShallow } from 'zustand/react/shallow'
import { type Look, styleFor } from './looks'
import { usePeople } from './people-store'

/** 내 캐릭터와 미션 동료는 모델 이름으로 알아본다. */
export const PLAYER_MODEL = 'person/player'
export const companionModel = (id: string) => `person/companion:${id}`
const COMPANION = 'person/companion:'

/** 직접 그리는 사람인가. 원래 Kenney 사람 모델로 놓았던 마을 사람도 모두 직접 그린다. */
export const isPerson = (model: string) =>
  model.startsWith('person/') || model.startsWith('mini-characters/')

/** 사람을 골랐을 때 쓰는 열쇠. 마을 사람은 시대 안의 자리로 알아본다. */
export function personKey(model: string, spot: string) {
  if (model === PLAYER_MODEL) return 'player'
  if (model.startsWith(COMPANION)) return `companion:${model.slice(COMPANION.length)}`
  return spot
}

/**
 * 사람의 생김새. 얼굴은 늘 내 캐릭터의 얼굴을 함께 쓰고, 머리·옷·소품은
 * 내 캐릭터 → 미션 동료 → 꾸며 둔 마을 사람 → 자리마다 정해진 모습 순서로 찾는다.
 */
export function useLookOf(model: string, key: string): Look {
  const { face, mine, companion, dressed } = usePeople(
    useShallow((s) => ({
      face: s.avatar.face,
      mine: s.avatar.style,
      companion: model.startsWith(COMPANION)
        ? s.companions.find((c) => companionModel(c.id) === model)?.style
        : undefined,
      dressed: s.dressed[key],
    })),
  )
  if (model === PLAYER_MODEL) return { face, style: mine }
  return { face, style: companion ?? dressed ?? styleFor(key) }
}
