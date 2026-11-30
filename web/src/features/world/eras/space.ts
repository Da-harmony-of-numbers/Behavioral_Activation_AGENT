import { animal, type EraInput, model, person, tree } from '../schemas'

/**
 * 연보라빛 땅 위의 첫 기지. 모노레일은 앞쪽 x = 4.4를 따라 달린다.
 *   x축 방향: 로켓 -7.8 │ 유리 격납고 -5.2 │ 광장 -3.8~2.6 │ 인도 2.9 │ 모노레일 4.4 │ 격납고·착륙장 7.6~8.6
 *   z축 방향: 안테나 -8.8 │ 연구 돔 -5.6 │ 광장 │ 오솔길 3.2 │ 정원 돔 5
 * 로켓은 가장 뒤쪽에 세워 기지 전체를 가리지 않게 한다.
 */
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
      name: '탐사 로버',
      items: [
        model('space-kit/rover', [0.8, 1.9], 0.8, 30),
        model('space-kit/rover', [-1.8, 1.4], 0.7, 120),
      ],
    },
    {
      name: '별빛 가로등',
      items: [
        { type: 'lamp', at: [1.6, -0.8] },
        { type: 'lamp', at: [-3.2, -3.6] },
      ],
    },
    {
      name: '정원 돔',
      items: [{ type: 'dome', at: [-2.6, 5], size: 2.8, garden: true }],
    },
    {
      name: '우주인 친구',
      items: [model('space-kit/astronautB', [-0.6, 2.2], 0.95, 45)],
    },
    {
      name: '모노레일',
      items: [
        {
          type: 'vehicle',
          models: [
            'space-kit/monorail_trainFront',
            'space-kit/monorail_trainPassenger',
            'space-kit/monorail_trainEnd',
          ],
          size: 1.6,
          lane: { axis: 'z', offset: 4.4, direction: 1 },
          start: -2,
          speed: 1.6,
          lift: 0.05,
        },
      ],
    },
    {
      name: '기지 발전기',
      items: [model('space-kit/machine_generatorLarge', [-5.6, 1.6], 1.4)],
    },
    {
      name: '광장의 이웃',
      items: [
        person('female-e', [{ at: [-2.4, 0.2], act: 'emote-yes', face: 90 }]),
        person('male-d', [{ at: [-1.6, 0.2], act: 'idle', face: 270 }]),
      ],
    },
    {
      name: '큰 안테나',
      items: [model('space-kit/satelliteDish_large', [-4.6, -8.8], 1.8, 45)],
    },
    {
      name: '보급 상자',
      items: [model('space-kit/barrels', [-4.4, 1.9], 0.8)],
    },
    {
      name: '격납고',
      items: [model('space-kit/hangar_largeB', [7.6, 0.4], 3)],
    },
    {
      name: '기지 고양이',
      items: [
        animal(
          'cat',
          0.5,
          [
            { at: [-0.6, -1.6], act: 'idle', wait: 4 },
            { at: [0.2, -1], act: 'gesture-positive', wait: 2 },
          ],
          0.5,
        ),
      ],
    },
    {
      name: '착륙장',
      items: [model('space-kit/platform_large', [8.6, 3.6], 2.8)],
    },
    {
      name: '수정 바위',
      items: [model('space-kit/rock_crystalsLargeA', [-9.4, -2.6], 1.4)],
    },
    {
      name: '우주선 귀환',
      items: [
        model('space-kit/craft_speederA', [8.6, 3.6], 2.2, 0, { lift: 0.14, overlay: true }),
      ],
    },
    {
      name: '발사대 로켓',
      items: [
        {
          type: 'stack',
          models: [
            'space-kit/rocket_baseA',
            'space-kit/rocket_finsA',
            'space-kit/rocket_fuelA',
            'space-kit/rocket_sidesA',
            'space-kit/rocket_topA',
          ],
          at: [-7.8, -6.4],
          size: 6.5,
        },
        {
          type: 'house',
          at: [9.4, 7.6],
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
