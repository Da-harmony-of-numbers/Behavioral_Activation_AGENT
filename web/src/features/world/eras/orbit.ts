import { animal, type At, type EraInput, model, person } from '../schemas'

/**
 * 지구 위를 도는 정거장. 바닥은 별이 뜬 밤하늘이고, 왼쪽 아래로 푸른 지구가 내려다보인다.
 * 실천할 때마다 정거장 몸통(복도 모듈)이 한 칸씩 이어지고, 데크 위에 사람과 장비가 늘어난다.
 *   x축 방향: 태양 전지판 -6.2 │ 몸통 -4 │ 데크 -2.8~3.8 │ 화물선 4.8 │ 우주선 항로 7.1 │ 연구실 9.4
 *   z축 방향: 가로 몸통 -6.4 │ 데크 -4.6~4.2
 * 항로(bed)는 밤하늘과 같은 색이라 보이지 않고, 그 위로 우주선이 떠서 지나간다.
 */
const SPINE_X = -4
const UNIT = 1.6

/** 몸통 모듈. 세로 몸통은 z를 따라, 가로 몸통은 x를 따라 이어진다. */
const module = (at: At, kind: 'corridor' | 'corridor_window' | 'corridor_end', face = 0) => ({
  type: 'block' as const,
  set: 'station',
  models: [`space-kit/${kind}`],
  at,
  unit: UNIT,
  face,
})
const spine = (z: number, kind: 'corridor' | 'corridor_window' = 'corridor') =>
  module([SPINE_X, z], kind)
const wing = (x: number, kind: 'corridor' | 'corridor_window' = 'corridor') =>
  module([x, -6.4], kind, 90)

export const orbit: EraInput = {
  id: 'orbit',
  name: '궤도 정거장',
  tagline: '멀리서 보니 모두 이어져 있어요',
  palette: {
    ground: '#1d2142',
    groundShade: '#262b55',
    path: '#4a5288',
    plaza: '#c9cbe0',
    road: '#2a2f58',
    bed: '#1f2345',
    water: '#4f9fd8',
    bank: '#eef3ff',
    rail: '#8890b8',
    marking: '#e8ecff',
    // 밤하늘에 흩뿌린 작은 풀잎은 별빛처럼 보인다.
    foliage: ['#fff4c9', '#dfe8ff', '#ffe0f0', '#c9f1ff'],
    trunk: '#6b7099',
    rock: ['#8e8aa6', '#a7a3bd', '#77728f'],
    wall: '#eef0f8',
    wallAccent: '#c4cbe8',
    roof: '#55608a',
    trim: '#9aa3c8',
    glow: '#ffd77a',
    sun: '#fff6e8',
    sky: '#d4dbff',
    shade: '#4a4f7a',
    kit: { saturation: 0.9, tint: '#d6dcff', amount: 0.08 },
  },
  patches: [
    // 지구와 옅은 대기층
    { shape: 'disc', surface: 'path', at: [5, 17], radius: 11.6 },
    { shape: 'disc', surface: 'water', at: [5, 17], radius: 11 },
    {
      shape: 'ribbon',
      surface: 'bank',
      points: [
        [-2, 10],
        [2, 9.4],
        [6, 10.6],
      ],
      width: 0.9,
    },
    {
      shape: 'ribbon',
      surface: 'bank',
      points: [
        [3, 13],
        [7, 12.2],
        [10, 13.4],
      ],
      width: 0.7,
    },
    { shape: 'rect', surface: 'bed', at: [7.2, 0], size: [3.8, 90] },
    { shape: 'rect', surface: 'plaza', at: [0.5, -0.2], size: [6.6, 8.8] },
  ],
  base: [
    spine(0, 'corridor_window'),
    model('space-station-kit/container-tall', [2.4, -3.9], 0.9),
    model('space-kit/astronautA', [-0.8, 1.2], 0.95, 45),
    { type: 'lamp', at: [3.4, 3.8] },
    person(
      'female-c',
      [
        { at: [3.2, -3.6], wait: 0.5 },
        { at: [3.2, 3], wait: 1 },
      ],
      0.8,
    ),
  ],
  upgrades: [
    {
      name: '두 번째 모듈',
      items: [
        spine(-1.6),
        model('space-station-kit/container-wide', [1.4, -3.8], 0.8),
        person('male-e', [{ at: [1, -2.6], act: 'interact-right', face: 90 }]),
      ],
    },
    {
      name: '태양 전지판',
      items: [
        model('space-station-kit/structure-panel', [-6.2, -1.6], 1.5, 0, { lift: 0.9 }),
        model('space-station-kit/structure-panel', [-6.2, 0], 1.5, 0, { lift: 0.9 }),
        model('space-kit/machine_generator', [-1.8, 1.4], 0.8),
      ],
    },
    {
      name: '관제실',
      items: [
        model('space-station-kit/computer-system', [-1.8, -3.4], 1, 90),
        model('space-station-kit/display-wall-wide', [-1.8, -2], 0.7, 90),
        person('male-a', [{ at: [-1, -3], act: 'interact-left', face: 270 }]),
      ],
    },
    {
      name: '모듈 연장',
      items: [
        spine(1.6),
        spine(-3.2, 'corridor_window'),
        model('space-kit/barrels', [-2.2, 2.6], 0.7),
      ],
    },
    {
      name: '도킹 항로',
      items: [
        model('space-kit/platform_large', [1.6, -0.6], 2.4),
        {
          type: 'vehicle',
          models: ['space-kit/craft_speederB'],
          size: 1.9,
          lane: { axis: 'z', offset: 6.35, direction: 1 },
          start: -3,
          speed: 1.8,
          lift: 1.2,
        },
      ],
    },
    {
      name: '화물 보관',
      items: [
        model('space-station-kit/skip', [2.2, 1.6], 0.9),
        model('space-station-kit/container-wide', [1, 1.7], 0.8),
        model('space-station-kit/container-tall', [2.5, 2.8], 0.9),
      ],
    },
    {
      name: '홀로그램 지구본',
      items: [
        model('space-station-kit/table-display-planet', [-0.6, -1], 0.8),
        person('female-e', [{ at: [-1.4, -0.6], act: 'emote-yes', face: 90 }]),
        person('male-d', [{ at: [-0.6, -0.1], act: 'idle', face: 180 }]),
      ],
    },
    {
      name: '몸통 잇기',
      items: [
        spine(-4.8),
        spine(-6.4, 'corridor_window'),
        model('space-kit/satelliteDish', [SPINE_X, -4.8], 0.9, 45, {
          lift: UNIT,
          overlay: true,
        }),
      ],
    },
    {
      name: '통신 안테나',
      items: [
        model('space-kit/satelliteDish_detailed', [-6, -4.8], 1.4, 45),
        model('space-kit/machine_wirelessCable', [-6, -3.2], 0.9),
      ],
    },
    {
      name: '정원 모듈',
      items: [
        { type: 'dome', at: [0, 3.4], size: 2, garden: true },
        person('female-a', [{ at: [-1.6, 3.4], act: 'emote-yes', face: 90 }]),
      ],
    },
    {
      name: '오가는 수송선',
      items: [
        {
          type: 'vehicle',
          models: ['space-kit/craft_speederC'],
          size: 2,
          lane: { axis: 'z', offset: 8.05, direction: -1 },
          start: 2,
          speed: 2.2,
          lift: 1.4,
        },
        model('space-kit/craft_cargoA', [4.4, -3], 2, 0, { lift: 0.6 }),
      ],
    },
    {
      name: '가로 몸통',
      items: [wing(-2.4, 'corridor_window'), wing(-0.8), wing(0.8, 'corridor_window')],
    },
    {
      name: '연구실',
      items: [
        model('space-kit/structure_detailed', [10.6, 3.6], 1.6),
        model('space-kit/alien', [10, 5.6], 0.8, 225),
        model('space-station-kit/computer-system', [11.4, 5.4], 0.9),
      ],
    },
    {
      name: '우주 산책',
      items: [
        model('space-kit/astronautB', [-6, -6.8], 0.95, 45, { lift: 1 }),
        model('space-kit/astronautA', [-1.8, -8.4], 0.95, 135, { lift: 0.8 }),
      ],
    },
    {
      name: '빛나는 정거장',
      items: [
        { type: 'lamp', at: [-2.4, 4] },
        { type: 'lamp', at: [3.6, -4.4] },
        { type: 'lamp', at: [-2.4, -4.2] },
      ],
    },
    {
      name: '모듈 마감',
      items: [
        module([SPINE_X, 2.8], 'corridor_end'),
        module([SPINE_X, -7.6], 'corridor_end', 180),
        module([2, -6.4], 'corridor_end', 90),
      ],
    },
    {
      name: '달로 가는 셔틀',
      items: [
        model('space-kit/craft_racer', [1.6, -0.6], 1.6, 0, {
          lift: 0.12,
          overlay: true,
          launch: 'engine',
        }),
        person('male-b', [{ at: [0, -1.8], act: 'emote-yes', face: 45 }]),
        animal(
          'cat',
          0.5,
          [
            { at: [-0.2, 0.6], act: 'idle', wait: 4 },
            { at: [0.2, 1.4], act: 'gesture-positive', wait: 2 },
          ],
          0.5,
        ),
      ],
    },
  ],
  nature: { seed: 97, round: 0, pine: 0, rocks: 26, bushes: 0, tufts: 260 },
}
