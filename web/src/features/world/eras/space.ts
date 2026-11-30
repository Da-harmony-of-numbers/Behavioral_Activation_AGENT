import { animal, type At, type EraInput, model, person, tree } from '../schemas'

/**
 * 연보라빛 땅 위의 발사 기지. 실천할 때마다 발사대에서 우주선이 한 단씩 올라가고,
 * 다 지으면 다음 시대로 떠날 때 우주선이 날아오른다.
 *   x축 방향: 조립탑 -8.6 │ 발사대 -6.4 │ 유리 격납고 -5.2 │ 광장 -3.8~2.6 │ 인도 2.9 │ 모노레일 4.4 │ 숙소·착륙장 7.4~8.6
 *   z축 방향: 관제 안테나 -9.8 │ 발사대 -5.6 │ 광장 │ 오솔길 3.2 │ 정원 돔 5
 * 우주선과 조립탑은 가장 뒤쪽에 세워 기지 전체를 가리지 않게 한다.
 */
const PAD: At = [-6.4, -5.6]
/** 우주선 조각을 키우는 비율. 조각마다 이 비율을 곱해야 폭과 높이가 맞는다. */
const SCALE = 1.4
/** 아래부터 쌓는 우주선 조각과 원본 높이·가장 긴 변 */
const VESSEL = {
  engine: { model: 'space-kit/rocket_baseA', height: 1.6, longest: 1.8 },
  fins: { model: 'space-kit/rocket_finsA', height: 0.7, longest: 1.2 },
  fuel: { model: 'space-kit/rocket_fuelA', height: 0.5, longest: 1 },
  boosters: { model: 'space-kit/rocket_sidesA', height: 1, longest: 1 },
  nose: { model: 'space-kit/rocket_topA', height: 0.8, longest: 1 },
}
const ORDER = ['engine', 'fins', 'fuel', 'boosters', 'nose'] as const
const vessel = (part: (typeof ORDER)[number]) => {
  const below = ORDER.slice(0, ORDER.indexOf(part)).reduce((y, p) => y + VESSEL[p].height, 0)
  const { model: id, longest } = VESSEL[part]
  return model(id, PAD, longest * SCALE, 0, {
    lift: below * SCALE,
    // 아래 조각 위에 얹으므로 서로 겹치는 것은 괜찮다.
    overlay: part !== 'engine',
    launch: part === 'engine' ? 'engine' : 'body',
  })
}

/** 우주선 옆에서 한 층씩 올라가는 조립탑 */
const GANTRY: At = [-8.6, -3.6]
const TIER = 1.4
const gantry = (floor: number) =>
  floor === 0
    ? {
        type: 'block' as const,
        set: 'gantry',
        models: ['space-kit/structure'],
        at: GANTRY,
        unit: TIER,
      }
    : model('space-kit/structure', GANTRY, TIER, 0, { lift: floor * TIER, overlay: true })

export const space: EraInput = {
  id: 'space',
  name: '우주 시대',
  tagline: '함께라서 더 멀리 가요',
  palette: {
    ground: '#b7b0c4',
    groundShade: '#c2bbcd',
    path: '#d9d2dc',
    plaza: '#e2dce4',
    road: '#9b95a8',
    bed: '#a9a2b6',
    water: '#86b8c9',
    bank: '#cfc6d3',
    rail: '#6f6a7c',
    marking: '#f3eef5',
    foliage: ['#7fb3a2', '#93c2ae', '#6c9f92', '#a7cdb7'],
    trunk: '#7c6a80',
    rock: ['#c4bccb', '#d2cbd6', '#aaa3b4'],
    wall: '#eef0f4',
    wallAccent: '#b9c6dd',
    roof: '#5f6a8a',
    trim: '#9aa6c0',
    glow: '#9fe3ff',
    sun: '#f3eaff',
    sky: '#f4f0fb',
    shade: '#8e88a3',
    kit: { saturation: 0.85, tint: '#dcd6ea', amount: 0.12 },
  },
  patches: [
    { shape: 'rect', surface: 'path', at: [-4.1, 3.2], size: [15.8, 1.2] },
    { shape: 'rect', surface: 'path', at: [2.9, 0], size: [1, 90] },
    { shape: 'rect', surface: 'bed', at: [4.4, 0], size: [1.2, 90] },
    { shape: 'disc', surface: 'plaza', at: [-0.6, -0.6], radius: 3.2 },
    { shape: 'disc', surface: 'bank', at: PAD, radius: 2.4 },
  ],
  base: [
    model('space-kit/hangar_roundGlass', [-5.2, -1.6], 3.4),
    { type: 'dome', at: [-1.2, -5.6], size: 2.8, garden: false },
    model('space-kit/satelliteDish', [1.4, -2.6], 1.1, 45),
    model('space-kit/astronautA', [0.4, 0.6], 0.95, 45),
    tree([-7.6, 2.4], 2, 'pine'),
    person(
      'female-c',
      [
        { at: [2.9, -6], wait: 0.5 },
        { at: [2.9, 8], wait: 1 },
      ],
      0.85,
    ),
  ],
  upgrades: [
    {
      name: '발사대 기초',
      items: [
        model('space-kit/platform_large', PAD, 3.2, 0, { overlay: true }),
        gantry(0),
        model('space-kit/astronautB', [-4.2, -4], 0.95, 225),
        model('space-kit/barrels', [-3.4, -6.4], 0.8),
      ],
    },
    {
      name: '엔진 조립',
      items: [
        vessel('engine'),
        model('space-kit/machine_generatorLarge', [-5.6, 1.6], 1.4),
        person('male-f', [{ at: [-4.6, -5.6], act: 'interact-left', face: 270 }]),
      ],
    },
    {
      name: '시험 로켓과 로버',
      items: [
        {
          type: 'stack',
          models: [
            'space-kit/rocket_baseB',
            'space-kit/rocket_finsB',
            'space-kit/rocket_fuelB',
            'space-kit/rocket_sidesB',
            'space-kit/rocket_topB',
          ],
          at: [-3.4, -8.6],
          size: 3.2,
        },
        model('space-kit/rover', [0.8, 1.9], 0.8, 30),
        model('space-kit/rover', [-1.8, 1.4], 0.7, 120),
        model('space-kit/rock_crystalsLargeB', [-0.8, -8.6], 1.4),
      ],
    },
    {
      name: '조립탑 올리기',
      items: [gantry(1), gantry(2), { type: 'lamp', at: [-7.4, -2] }],
    },
    {
      name: '꼬리 날개',
      items: [
        vessel('fins'),
        person('male-c', [{ at: [-7.6, -4], act: 'interact-right', face: 180 }]),
      ],
    },
    {
      name: '연료 공급',
      items: [
        vessel('fuel'),
        model('space-kit/machine_barrelLarge', [-9.8, -5], 1),
        model('space-kit/machine_barrelLarge', [-10, -6.4], 1),
        person('female-b', [{ at: [-8.9, -5.6], act: 'interact-left', face: 270 }]),
      ],
    },
    {
      name: '정원 돔',
      items: [
        { type: 'dome', at: [-2.6, 5], size: 2.8, garden: true },
        person('female-e', [{ at: [-2.4, 0.2], act: 'emote-yes', face: 90 }]),
        person('male-d', [{ at: [-1.6, 0.2], act: 'idle', face: 270 }]),
      ],
    },
    {
      name: '관제 안테나',
      items: [
        model('space-kit/satelliteDish_large', [-6, -9.8], 1.8, 45),
        gantry(3),
        model('space-kit/machine_wireless', [-0.6, 2.2], 0.9, 45),
      ],
    },
    {
      name: '모노레일',
      items: [
        {
          type: 'vehicle',
          models: [
            'space-kit/monorail_trainFront',
            'space-kit/monorail_trainCargo',
            'space-kit/monorail_trainEnd',
          ],
          size: 1.6,
          lane: { axis: 'z', offset: 4.4, direction: 1 },
          start: -2,
          speed: 1.6,
          lift: 0.05,
        },
        { type: 'lamp', at: [1.6, -0.8] },
      ],
    },
    {
      name: '부스터',
      items: [vessel('boosters'), { type: 'lamp', at: [-3.2, -3.6] }],
    },
    {
      name: '승무원 숙소',
      items: [
        {
          type: 'block',
          set: 'quarters',
          models: ['space-kit/corridor_window'],
          at: [7.4, 1.2],
          unit: 1.4,
          face: 90,
        },
        {
          type: 'block',
          set: 'quarters',
          models: ['space-kit/corridor_window'],
          at: [7.4, 2.6],
          unit: 1.4,
          face: 90,
        },
        person('male-b', [{ at: [6, 4], act: 'idle', face: 270 }]),
      ],
    },
    {
      name: '보급선 도착',
      items: [
        model('space-kit/platform_large', [8.6, 5.4], 2.8),
        model('space-kit/craft_cargoB', [8.6, 5.4], 2.2, 0, { lift: 0.14, overlay: true }),
      ],
    },
    {
      name: '우주선 머리',
      items: [
        vessel('nose'),
        person('female-a', [{ at: [-3, -2.8], act: 'emote-yes', face: 225 }]),
      ],
    },
    {
      name: '승무원 집합',
      items: [
        model('space-kit/alien', [-1, -1.6], 0.8, 45),
        animal(
          'cat',
          0.5,
          [
            { at: [0.2, -1], act: 'idle', wait: 4 },
            { at: [0.8, -0.2], act: 'gesture-positive', wait: 2 },
          ],
          0.5,
        ),
        person('male-a', [{ at: [-2.4, -2.4], act: 'emote-yes', face: 225 }]),
      ],
    },
    {
      name: '발사 준비 완료',
      items: [
        { type: 'lamp', at: [-4.2, -7.6] },
        { type: 'lamp', at: [-8.8, -10] },
        {
          type: 'house',
          at: [9.6, 8.6],
          size: [2.2, 2.4],
          front: 'x',
          floors: 2,
          roof: 'flat',
          accent: true,
          extras: ['antenna', 'planters'],
        },
      ],
    },
  ],
  nature: { seed: 83, round: 50, pine: 40, rocks: 70, bushes: 50, tufts: 90 },
}
