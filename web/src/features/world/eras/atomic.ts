import { animal, type EraInput, model, person, tree } from '../schemas'

/**
 * 강가의 연구 마을. 강은 뒤쪽 x = -9.6을 따라 흐르고, 차도는 앞쪽 x = 7.2를 따라 달린다.
 *   x축 방향: 강 -9.6 │ 냉각탑 -6.9 │ 연구소 -4.4 │ 광장 -2.6~2.6 │ 인도 4.6 │ 차도 7.2 │ 마을 10.2
 *   z축 방향: 연구소 돔·공장 -8.6 │ 냉각탑 │ 광장 │ 오솔길 3.4 │ 정원 6.4
 * 냉각탑처럼 높은 것은 강가 뒤쪽에 두어 광장을 가리지 않게 한다.
 */
export const atomic: EraInput = {
  id: 'atomic',
  name: '원자 시대',
  tagline: '작은 힘이 모여 환하게 빛나요',
  palette: {
    ground: '#a7bb7c',
    groundShade: '#b3c588',
    path: '#d6cdbd',
    plaza: '#e0d7c8',
    road: '#a19c94',
    bed: '#bdb3a4',
    water: '#7cc0c0',
    bank: '#d6ceb2',
    rail: '#7a776f',
    marking: '#f4eedf',
    foliage: ['#90b452', '#a3c35e', '#7ea24a', '#b6cf6c'],
    trunk: '#86664f',
    rock: ['#c0b9ae', '#cec7bb'],
    wall: '#f1ece2',
    wallAccent: '#b4d4bf',
    roof: '#6f7f74',
    trim: '#b39d7c',
    glow: '#ffe27a',
    sun: '#fff2d6',
    sky: '#f6f4ea',
    shade: '#939487',
    kit: { saturation: 0.8, tint: '#e8e2d0', amount: 0.1 },
  },
  patches: [
    { shape: 'rect', surface: 'bank', at: [-9.6, 0], size: [2.3, 90] },
    { shape: 'rect', surface: 'water', at: [-9.6, 0], size: [1.4, 90] },
    { shape: 'rect', surface: 'path', at: [-1.8, 3.4], size: [12.8, 1.3] },
    { shape: 'rect', surface: 'path', at: [4.6, 0], size: [1.3, 90] },
    { shape: 'rect', surface: 'road', at: [7.2, 0], size: [2.6, 90], marking: true },
    { shape: 'rect', surface: 'plaza', at: [0, 0], size: [5.2, 5.2] },
  ],
  base: [
    model('city-kit-industrial/building-a', [-4.4, -1.2], 2.4, 90),
    {
      type: 'house',
      at: [-0.8, -4.8],
      size: [2.4, 2.2],
      front: 'z',
      floors: 2,
      roof: 'flat',
      extras: ['planters'],
    },
    { type: 'lamp', at: [2.2, 2.2] },
    { type: 'lamp', at: [2.2, -2.2] },
    tree([-2.6, 6.4], 2.3),
    tree([2.2, 6.6], 2),
    person(
      'male-b',
      [
        { at: [4.6, -6], wait: 0.5 },
        { at: [4.6, 8], wait: 1 },
      ],
      0.85,
    ),
  ],
  upgrades: [
    {
      name: '발전기',
      items: [
        model('space-kit/machine_generatorLarge', [0.8, -0.9], 1.5, 90),
        person('male-f', [{ at: [0.8, 0.6], act: 'interact-left', face: 180 }]),
      ],
    },
    {
      name: '첫 냉각탑',
      items: [model('city-kit-industrial/chimney-large', [-6.9, -1.2], 3)],
    },
    {
      name: '광장의 이웃',
      items: [
        person('female-e', [{ at: [-1.6, 1.4], act: 'emote-yes', face: 90 }]),
        person('male-a', [{ at: [-0.9, 1.4], act: 'idle', face: 270 }]),
      ],
    },
    {
      name: '연구소 돔',
      items: [
        { type: 'dome', at: [-4.6, -8.6], size: 3.2, garden: false },
        person('female-b', [{ at: [-3.2, -3.4], act: 'emote-yes', face: 225 }]),
      ],
    },
    {
      name: '저장 탱크',
      items: [model('city-kit-industrial/detail-tank', [-4, 2], 1.4)],
    },
    {
      name: '산책하는 강아지',
      items: [
        animal(
          'dog',
          0.6,
          [
            { at: [1.2, 1.6], act: 'idle', wait: 3 },
            { at: [1.6, 2.4], act: 'gesture-positive', wait: 2 },
          ],
          0.8,
        ),
      ],
    },
    {
      name: '두 번째 냉각탑',
      items: [model('city-kit-industrial/chimney-large', [-6.9, -3.6], 3)],
    },
    {
      name: '짐 실은 트럭',
      items: [
        {
          type: 'vehicle',
          models: ['car-kit/truck'],
          size: 1.9,
          lane: { axis: 'z', offset: 6.55, direction: 1 },
          start: 1,
          speed: 2,
          lift: 0.05,
        },
      ],
    },
    {
      name: '과학자의 집',
      items: [
        {
          type: 'house',
          at: [10.2, 3.4],
          size: [2.2, 2.4],
          front: 'x',
          floors: 2,
          accent: true,
          extras: ['chimney'],
        },
      ],
    },
    {
      name: '큰 공장',
      items: [model('city-kit-industrial/building-l', [-1, -8.6], 2.6)],
    },
    {
      name: '출근하는 승합차',
      items: [
        {
          type: 'vehicle',
          models: ['car-kit/van'],
          size: 1.7,
          lane: { axis: 'z', offset: 7.85, direction: -1 },
          start: 0,
          speed: 2.4,
          lift: 0.05,
        },
        model('city-kit-industrial/detail-tank', [-1.2, 4.6], 1.4),
      ],
    },
    {
      name: '정원 있는 집',
      items: [
        {
          type: 'house',
          at: [10.2, 7.4],
          size: [2.2, 2.2],
          front: 'x',
          floors: 1,
          extras: ['planters'],
        },
      ],
    },
    {
      name: '환한 밤거리',
      items: [
        { type: 'lamp', at: [5.6, 1] },
        { type: 'lamp', at: [5.6, -5] },
        { type: 'lamp', at: [5.6, 7] },
        {
          type: 'house',
          at: [2.4, 9.6],
          size: [2.2, 2.2],
          front: 'x',
          floors: 2,
          roof: 'flat',
          accent: true,
          extras: ['solar'],
        },
      ],
    },
  ],
  nature: { seed: 61, round: 130, pine: 40, rocks: 20, bushes: 100, tufts: 170 },
}
