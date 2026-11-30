import { type At, model } from '../schemas'

/** 아래부터 쌓는 우주선 조각의 이름 */
export const VESSEL_PARTS = ['engine', 'fins', 'fuel', 'boosters', 'nose'] as const
type Part = (typeof VESSEL_PARTS)[number]

/** Space Kit의 로켓 두 종류. 조각마다 원본 높이와 가장 긴 변 */
const KITS: Record<
  'A' | 'B',
  Record<Part, { model: string; height: number; longest: number }>
> = {
  A: {
    engine: { model: 'space-kit/rocket_baseA', height: 1.6, longest: 1.8 },
    fins: { model: 'space-kit/rocket_finsA', height: 0.7, longest: 1.2 },
    fuel: { model: 'space-kit/rocket_fuelA', height: 0.5, longest: 1 },
    boosters: { model: 'space-kit/rocket_sidesA', height: 1, longest: 1 },
    nose: { model: 'space-kit/rocket_topA', height: 0.8, longest: 1 },
  },
  B: {
    engine: { model: 'space-kit/rocket_baseB', height: 1.3, longest: 1.8 },
    fins: { model: 'space-kit/rocket_finsB', height: 0.7, longest: 1.2 },
    fuel: { model: 'space-kit/rocket_fuelB', height: 1, longest: 1 },
    boosters: { model: 'space-kit/rocket_sidesB', height: 1, longest: 1.3 },
    nose: { model: 'space-kit/rocket_topB', height: 1.1, longest: 1 },
  },
}

/**
 * 발사대에서 한 단씩 쌓아 올리는 우주선. 조각을 따로 놓으므로 실천할 때마다 하나씩 생기고,
 * 다음 시대로 떠날 때 모든 조각이 함께 날아오른다. 조각마다 같은 비율(scale)을 곱해 폭과 높이를 맞춘다.
 */
export function vessel(kind: 'A' | 'B', pad: At, scale: number) {
  const parts = KITS[kind]
  return (part: Part) => {
    const below = VESSEL_PARTS.slice(0, VESSEL_PARTS.indexOf(part)).reduce(
      (y, p) => y + parts[p].height,
      0,
    )
    return model(parts[part].model, pad, parts[part].longest * scale, 0, {
      lift: below * scale,
      // 아래 조각 위에 얹으므로 서로 겹치는 것은 괜찮다.
      overlay: part !== 'engine',
      launch: part === 'engine' ? 'engine' : 'body',
    })
  }
}
