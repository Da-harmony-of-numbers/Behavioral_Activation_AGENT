import { animal, type At, type EraInput, model, person, tree } from '../schemas'

/** 성은 한 칸이 1.5인 4×4 격자다. [0, 0]이 가장 뒤쪽, [3, 3]이 카메라와 가장 가까운 모서리다. */
const UNIT = 1.5
const CASTLE: At = [-2.8, -2.8]
const cell = (i: number, j: number): At => [
  CASTLE[0] + (i - 1.5) * UNIT,
  CASTLE[1] + (j - 1.5) * UNIT,
]

/** face가 0이면 ±x쪽, 90이면 ±z쪽에 톱니 모양의 성가퀴가 온다. */
const castle = (at: At, parts: string[], face = 0, unit = UNIT) => ({
  type: 'block' as const,
  set: 'castle',
  models: parts.map((part) => `castle-kit/${part}`),
  at,
  unit,
  face,
})
const tall = ['tower-square-base', 'tower-square-mid-windows', 'tower-square-top-roof-high']

/**
 * 성의 +x쪽과 +z쪽 벽을 따라 두 길(x = 1.1, z = 1.1)이 만난다.
 *   위: 성   양옆: 나무 골조집   가운데: 장터 광장   앞쪽: 대장간, 채소밭, 여관
 * 성문 앞이 보이도록 오른쪽 집은 길에서 조금 떨어뜨린다.
 * 처음에는 오래된 탑과 뒤쪽 성벽만 있고, 마을이 커지면서 성이 완성된다.
 */
export const medieval: EraInput = {
  id: 'medieval',
  name: '중세 시대',
  tagline: '함께 쌓아 더 단단해져요',
  palette: {
    ground: '#98ae72',
    groundShade: '#a8ba7e',
    path: '#c9bba4',
    plaza: '#d3c7b3',
    road: '#b3a591',
    bed: '#a3947f',
    water: '#79b3ba',
    bank: '#c5b998',
    rail: '#85817f',
    marking: '#ece2cf',
    foliage: ['#7fa052', '#92b05d', '#6d914c', '#a6bd69'],
    trunk: '#76543f',
    rock: ['#b4ada4', '#c6beb3', '#a09a93'],
    wall: '#f0e0c5',
    wallAccent: '#dfc29f',
    roof: '#a9776a',
    trim: '#95714f',
    glow: '#ffcd62',
    sun: '#ffe9cb',
    sky: '#fff2e2',
    shade: '#8d9080',
    kit: { saturation: 0.7, tint: '#d8c8b0', amount: 0.16 },
  },
  patches: [
    { shape: 'rect', surface: 'path', at: [1.1, 0], size: [1.3, 90] },
    { shape: 'rect', surface: 'path', at: [0, 1.1], size: [90, 1.3] },
    { shape: 'rect', surface: 'plaza', at: [4.6, 4.6], size: [5.7, 5.7] },
  ],
  base: [
    castle(CASTLE, tall, 0, 1.8),
    castle(cell(0, 0), ['tower-square']),
    castle(cell(0, 1), ['wall']),
    castle(cell(0, 2), ['wall']),
    castle(cell(1, 0), ['wall'], 90),
    castle(cell(2, 0), ['wall'], 90),
    {
      type: 'house',
      at: [4.3, -1.2],
      size: [2.4, 2.4],
      front: 'z',
      floors: 2,
      extras: ['timber'],
    },
    {
      type: 'house',
      at: [-1.2, 4.3],
      size: [2.4, 2.4],
      front: 'x',
      floors: 2,
      extras: ['timber', 'chimney'],
    },
    { type: 'field', at: [9, 9], size: [3, 2.8] },
    { type: 'crops', at: [9, 9], size: [3, 2.8], crop: 'greens' },
    tree([-1.8, 7.4], 2.3),
    tree([7.6, -2.2], 2.4, 'pine'),
    person(
      'female-b',
      [
        { at: [1.1, -3.4], wait: 1 },
        { at: [1.1, 9], wait: 1.5 },
      ],
      0.85,
    ),
  ],
  upgrades: [
    {
      name: '장이 서는 날',
      items: [
        model('fantasy-town-kit/stall-red', [4.4, 2.6], 1.6, 90),
        model('fantasy-town-kit/stall-green', [2.6, 6], 1.6),
        person('male-a', [{ at: [4.4, 3.8], act: 'interact-right', face: 180 }]),
      ],
    },
    {
      name: '대장간',
      items: [
        {
          type: 'house',
          at: [3.4, 9.2],
          size: [2.6, 2.2],
          front: 'x',
          accent: true,
          extras: ['timber', 'chimney'],
        },
        model('survival-kit/workbench-grind', [5.4, 8.8], 0.9, 90),
        person('male-f', [{ at: [6.3, 8.8], act: 'interact-left', face: 270 }]),
      ],
    },
    {
      name: '광장 분수',
      items: [
        model('fantasy-town-kit/fountain-round-detail', [5, 5.2], 1.7),
        person('female-e', [{ at: [3.7, 4.6], act: 'emote-yes', face: 90 }]),
        animal(
          'cat',
          0.5,
          [
            { at: [4.2, 6.8], act: 'idle', wait: 4 },
            { at: [5.4, 7], act: 'gesture-positive', wait: 2 },
          ],
          0.5,
        ),
      ],
    },
    {
      name: '여행자의 여관',
      items: [
        {
          type: 'house',
          at: [9.3, 3.6],
          size: [2.2, 2.6],
          front: 'x',
          floors: 2,
          extras: ['timber', 'planters'],
        },
        model('fantasy-town-kit/cart-high', [8.8, 6.1], 1.4, 90),
      ],
    },
    {
      name: '성문과 성벽',
      items: [
        castle(cell(3, 1), ['wall']),
        // 문 조각은 두께가 반 칸이라 바깥쪽 벽면에 맞춘다.
        castle([cell(3, 2)[0] + UNIT / 4, cell(3, 2)[1]], ['wall-doorway'], 180),
        castle(cell(3, 3), ['tower-square']),
        castle(cell(1, 3), ['wall'], 90),
        castle(cell(2, 3), ['wall'], 90),
      ],
    },
    {
      name: '높은 망루',
      items: [castle(cell(3, 0), tall), castle(cell(0, 3), tall)],
    },
    {
      name: '마을 축제',
      items: [
        model('castle-kit/flag-wide', [0.5, -0.5], 1.3),
        model('castle-kit/flag-wide', [-0.5, 0.5], 1.3, 90),
        { type: 'lamp', at: [2.2, 2.2] },
        { type: 'lamp', at: [7, 7] },
        person('female-a', [{ at: [6.4, 4], act: 'emote-yes', face: 225 }]),
        person('male-c', [{ at: [6.8, 5], act: 'emote-yes', face: 270 }]),
      ],
    },
  ],
  nature: { seed: 37, round: 130, pine: 80, rocks: 40, bushes: 110, tufts: 210 },
}
