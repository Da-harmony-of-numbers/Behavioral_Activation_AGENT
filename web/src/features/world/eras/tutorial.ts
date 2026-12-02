import type { TutorialStage } from '@/features/game/tutorial-store'
import { animal, type At, type Era, type EraInput, eraSchema, tree } from '../schemas'
import { PLAYER_MODEL } from '../people/look-of'
import { QUIET_NATURE, screen } from './ship'
import { stone } from './stone'

/**
 * 처음 시작하는 과정(튜토리얼)의 장면. 물속의 첫 생명이 입력 단계마다 한 번씩 진화해 석기 시대에 닿는다.
 * 각 장면은 배경(base)과 그 단계의 플레이어 생물(upgrades 하나)로 이루어지고,
 * 장면이 바뀔 때마다 생물이 빛기둥 속에서 새 모습으로 나타난다(reveal).
 */
type ItemIn = EraInput['base'][number]

/** 석기 시대의 색에서 필요한 것만 바꾼다. */
const palette = (colors: Partial<EraInput['palette']>): EraInput['palette'] => ({
  ...stone.palette,
  ...colors,
})

const creature = (
  kind: Extract<ItemIn, { type: 'creature' }>['kind'],
  at: At,
  size: number,
  rest: { face?: number; lift?: number; roam?: number } = {},
): ItemIn => ({ type: 'creature', kind, at, size, face: -35, ...rest })

/** 처음 두 발로 선 사람 */
const firstPerson = (id: string, at: At, height: number, act = 'idle'): ItemIn => ({
  type: 'actor',
  model: `mini-characters/character-${id}`,
  height,
  stops: [{ at, act, face: 45 }],
})

/** 물속 장면의 빛: 위에서 내려오는 빛줄기, 떠다니는 플랑크톤, 떠오르는 물방울 */
const underwater = (light: string, seed: number): ItemIn[] => [
  { type: 'glow', at: screen(0, 1), size: 16, color: light, strength: 0.35 },
  { type: 'glow', at: screen(-3, 7), size: 9, color: light, strength: 0.3 },
  { type: 'glow', at: screen(3.5, -6), size: 8, color: light, strength: 0.25 },
  { type: 'sparkles', at: [0, 0], radius: 13, count: 120, color: '#d8fff4', size: 0.22, seed },
  { type: 'motes', at: [0, 0], radius: 8, count: 50, color: '#e8fbff', seed },
]

/** 한 장면. 플레이어 생물은 단계 하나로 넣어 나타날 때 연출이 붙는다. */
function scene(
  id: Era['id'],
  name: string,
  colors: Partial<EraInput['palette']>,
  base: ItemIn[],
  player: ItemIn[],
  rest: Partial<EraInput> = {},
): Era {
  return eraSchema.parse({
    id,
    name,
    tagline: '',
    palette: palette(colors),
    patches: [],
    base,
    upgrades: [{ name, items: player }],
    nature: { seed: 3, ...QUIET_NATURE },
    reveal: true,
    ...rest,
  } satisfies EraInput)
}

const deepSea = {
  ground: '#0e3a4e',
  groundShade: '#103f54',
  bank: '#1d5a6e',
  sun: '#cff8ff',
  sky: '#bdf3ff',
  shade: '#2a5a70',
}
const shallowSea = {
  ground: '#1d6377',
  groundShade: '#216a7e',
  bank: '#d8c79a',
  sun: '#e8fbff',
  sky: '#d6f6ff',
  shade: '#3f7a88',
}

export const TUTORIAL_ERAS: Record<Exclude<TutorialStage, 'stone'>, Era> = {
  // 깊은 바닷속: 빛이 희미하게 내려오고 작은 생명들이 떠다닌다.
  protist: scene(
    'protist',
    '깊은 바닷속',
    deepSea,
    [
      ...underwater('#7fe8d0', 5),
      creature('protist', [-3.2, 2.4], 0.5, { lift: 1.4, roam: 0.8 }),
      creature('protist', [2.8, -3.4], 0.45, { lift: 0.9, roam: 0.6 }),
      creature('protist', [3.6, 3.2], 0.4, { lift: 1.8, roam: 1 }),
      creature('protist', [-2.6, -4], 0.35, { lift: 2.2, roam: 0.7 }),
    ],
    [creature('protist', [0, 0], 1.3, { lift: 1.2 })],
  ),
  // 얕은 바다: 햇빛이 들고, 모래 바닥에 물풀과 산호가 자란다.
  fish: scene(
    'fish',
    '얕은 바다',
    shallowSea,
    [
      ...underwater('#bff6ff', 7),
      creature('kelp', [-3, -2], 1.4),
      creature('kelp', [-3.8, 1.2], 1.1),
      creature('kelp', [3.4, 3.6], 1.3),
      creature('coral', [2.6, -3.4], 1.3),
      creature('coral', [-1.6, 4.2], 1.1),
      creature('fish', [-1.5, -5], 0.6, { lift: 1.8, roam: 1.2 }),
      creature('fish', [4, 0], 0.5, { lift: 1.4, roam: 0.9 }),
    ],
    [creature('fish', [0, 0], 1.6, { lift: 1 })],
    {
      patches: [
        { shape: 'disc', surface: 'bank', at: [0, 0], radius: 6 },
        { shape: 'disc', surface: 'bank', at: [-4, 5], radius: 3 },
      ],
    },
  ),
  // 물가: 물에서 막 뭍으로 올라오는 곳
  amphibian: scene(
    'amphibian',
    '물가',
    { ground: '#8fae62', groundShade: '#9ab86c' },
    [
      creature('kelp', [-5.4, -3], 1),
      creature('kelp', [-6, 0.8], 0.8),
      { type: 'motes', at: [0, 0], radius: 6, count: 20, color: '#f6ffe8', seed: 9 },
    ],
    [creature('amphibian', [0.6, 0.6], 1.7)],
    {
      patches: [
        {
          shape: 'ribbon',
          surface: 'bank',
          width: 9,
          points: [
            [-20, 12],
            [-6, 2],
            [-2, -20],
          ],
        },
        {
          shape: 'ribbon',
          surface: 'water',
          width: 6.5,
          points: [
            [-20, 12],
            [-6, 2],
            [-2, -20],
          ],
        },
      ],
      nature: { seed: 13, round: 0, pine: 20, rocks: 40, bushes: 50, tufts: 220 },
    },
  ),
  // 고사리 숲: 키 큰 고사리 나무 사이를 단단한 비늘의 파충류가 걷는다.
  reptile: scene(
    'reptile',
    '고사리 숲',
    {
      ground: '#7f9e4c',
      groundShade: '#8aa856',
      foliage: ['#5f9a3e', '#6fae48', '#4f8a3a', '#7fbe52'],
    },
    [
      tree([-3.4, -2.6], 3.2, 'pine'),
      tree([3.8, -3], 2.8, 'pine'),
      tree([-2.8, 3.6], 2.6, 'pine'),
    ],
    [creature('reptile', [0, 0.2], 1.8)],
    { nature: { seed: 17, round: 30, pine: 110, rocks: 40, bushes: 120, tufts: 200 } },
  ),
  // 푸른 숲: 따뜻한 털의 작은 포유류들이 뛰논다.
  mammal: scene(
    'mammal',
    '푸른 숲',
    { ground: '#9bb06a', groundShade: '#a6b874' },
    [
      creature('mammal', [-3, 2.8], 0.9, { roam: 0.8 }),
      creature('mammal', [3.2, -2.4], 0.8, { roam: 0.6 }),
      tree([-3.6, -2.8], 2.6),
      tree([3.4, 3.2], 2.4),
    ],
    [creature('mammal', [0, 0], 1.4)],
    { nature: { seed: 19, round: 160, pine: 40, rocks: 40, bushes: 130, tufts: 220 } },
  ),
  // 너른 들판: 숲을 나와 넓은 들판에 선 유인원
  ape: scene(
    'ape',
    '너른 들판',
    {
      ground: '#c4b46e',
      groundShade: '#cdbd78',
      foliage: ['#8faa52', '#9cb85c', '#7f9a48', '#a8c066'],
    },
    [
      creature('ape', [-3.2, 2.6], 1.3, { face: 20 }),
      tree([3.6, -3], 3),
      tree([-4, -3.4], 2.4),
    ],
    [creature('ape', [0, 0], 1.4)],
    { nature: { seed: 23, round: 40, pine: 6, rocks: 30, bushes: 50, tufts: 260 } },
  ),
  // 첫 사람들: 두 발로 서서 함께 지내기 시작한 사람들
  human: scene(
    'human',
    '첫 사람들',
    stone.palette,
    [
      firstPerson('female-c', [-2.4, 1.6], 0.8, 'emote-yes'),
      animal('deer', 0.9, [{ at: [3.6, 3.4], act: 'eat', face: 200 }]),
      tree([-3.6, -2.6], 2.6),
      tree([3.4, -3], 2.4, 'pine'),
    ],
    // 내 캐릭터. 이 장면에서 처음 모습을 꾸민다.
    [
      {
        type: 'actor',
        model: PLAYER_MODEL,
        height: 1.1,
        stops: [{ at: [0.4, -0.2], act: 'idle', face: 45 }],
      },
    ],
    { nature: { seed: 29, round: 60, pine: 40, rocks: 50, bushes: 90, tufts: 240 } },
  ),
}
