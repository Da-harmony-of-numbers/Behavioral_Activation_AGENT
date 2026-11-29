import { animal, type EraInput, model, person, tree } from '../schemas'

/**
 * x축 방향 (화면에서 왼쪽 위 → 오른쪽 아래)
 *   뒷골목 -7.2 │ 집 -4.8 │ 광장 -3.4~2.6 │ 인도 │ 선로 4.1 │ 차도 6.3 │ 인도 │ 건너편 9.9
 * z축 방향 (화면에서 오른쪽 위 → 왼쪽 아래)
 *   뒷집 -9.2 │ 골목 -7 │ 가게 -4.6 │ 광장 -3.2~2.4 │ 정원 │ 집 6.4
 */
export const modern: EraInput = {
  id: 'modern',
  name: '현대',
  tagline: '서로의 불빛이 이어져요',
  palette: {
    ground: '#a3b977',
    groundShade: '#afc182',
    path: '#d3c4bb',
    plaza: '#dccfc5',
    road: '#a39ba3',
    bed: '#c3b4ab',
    water: '#82bdbb',
    bank: '#d8cdb0',
    rail: '#77727b',
    marking: '#f2ebdf',
    foliage: ['#93b94b', '#a6c957', '#82a947', '#b3d066'],
    trunk: '#8a6853',
    rock: ['#bdb5ad', '#cbc2b7'],
    wall: '#f3e0c6',
    wallAccent: '#e6a98a',
    roof: '#66708a',
    trim: '#c98f6d',
    glow: '#ffd25f',
    sun: '#ffe6c4',
    sky: '#fff1e4',
    shade: '#9a8d93',
    kit: { saturation: 0.82, tint: '#f0d9c2', amount: 0.1 },
  },
  patches: [
    { shape: 'rect', surface: 'path', at: [-7.2, 0], size: [1.4, 90] },
    { shape: 'rect', surface: 'path', at: [-21.2, -7], size: [47.6, 1.4] },
    { shape: 'rect', surface: 'path', at: [12.1, 0], size: [1.1, 90] },
    { shape: 'rect', surface: 'path', at: [5.4, 0], size: [5.6, 90] },
    { shape: 'rect', surface: 'bed', at: [4.1, 0], size: [1.8, 90] },
    { shape: 'rect', surface: 'road', at: [6.3, 0], size: [2.6, 90], marking: true },
    { shape: 'rail', axis: 'z', offset: 4.1 },
    { shape: 'rect', surface: 'plaza', at: [-0.4, -0.4], size: [6, 5.6] },
  ],
  base: [
    { type: 'house', at: [-4.8, -1.9], size: [2.1, 2.4], front: 'x', floors: 2, accent: true },
    { type: 'house', at: [-1.9, -4.6], size: [2.2, 2.1], front: 'z', floors: 2 },
    { type: 'lamp', at: [2.3, 2] },
    { type: 'lamp', at: [2.3, -2.2] },
    tree([-2.4, 4], 2.2),
    tree([1.2, 3.8], 1.9),
    person(
      'female-d',
      [
        { at: [2.9, -6], wait: 0.5 },
        { at: [2.9, 8], wait: 1 },
      ],
      0.9,
    ),
  ],
  upgrades: [
    {
      name: '골목 카페',
      items: [
        {
          type: 'house',
          at: [1.2, -4.6],
          size: [2.4, 2.1],
          front: 'z',
          floors: 2,
          roof: 'flat',
          accent: true,
          extras: ['awning', 'planters'],
        },
        model('city-kit-commercial/detail-parasol-a', [0.4, -2.2], 1),
        model('city-kit-commercial/detail-parasol-b', [1.6, -1.3], 1),
        person('male-e', [{ at: [1.4, -2.5], act: 'emote-yes', face: 250 }]),
      ],
    },
    {
      name: '광장의 이웃',
      items: [
        model('fantasy-town-kit/fountain-round-detail', [-0.9, 0.3], 1.6),
        person('female-e', [{ at: [-2.9, 1.5], act: 'emote-yes', face: 90 }]),
        person('male-a', [{ at: [-2.2, 1.5], act: 'idle', face: 270 }]),
        person('female-f', [
          { at: [-2.9, -2.3], wait: 2 },
          { at: [-2.5, 0.6], wait: 0 },
          { at: [-2.5, 0.9], wait: 1.5, face: 45 },
        ]),
        animal(
          'cat',
          0.5,
          [
            { at: [0.6, 0.6], act: 'idle', wait: 4 },
            { at: [1.6, 1.6], act: 'gesture-positive', wait: 2 },
          ],
          0.5,
        ),
      ],
    },
    {
      name: '창가의 꽃집',
      items: [
        {
          type: 'house',
          at: [-4.8, 1.2],
          size: [2.1, 2.4],
          front: 'x',
          floors: 2,
          extras: ['planters', 'chimney'],
        },
      ],
    },
    {
      name: '노면전차',
      items: [
        {
          type: 'vehicle',
          models: ['train-kit/train-tram-modern'],
          size: 2.9,
          lane: { axis: 'z', offset: 4.1, direction: 1 },
          start: -2,
          speed: 1.5,
          lift: 0.14,
        },
      ],
    },
    {
      name: '햇빛 지붕',
      items: [
        {
          type: 'house',
          at: [0.8, 6.6],
          size: [2.4, 2.2],
          front: 'x',
          floors: 2,
          accent: true,
          extras: ['solar', 'planters'],
        },
      ],
    },
    {
      name: '동네 연구소',
      items: [
        {
          type: 'house',
          at: [9.9, 3.8],
          size: [2.6, 3],
          front: 'x',
          floors: 2,
          roof: 'flat',
          extras: ['solar', 'planters'],
        },
      ],
    },
    {
      name: '통신탑',
      items: [
        {
          type: 'house',
          at: [-4.7, -9.2],
          size: [2.2, 2.2],
          front: 'z',
          floors: 3,
          roof: 'flat',
          extras: ['antenna'],
        },
      ],
    },
    {
      name: '길 건너 집',
      items: [
        {
          type: 'house',
          at: [9.9, 7.6],
          size: [2.3, 2.4],
          front: 'x',
          floors: 1,
          accent: true,
          extras: ['chimney'],
        },
      ],
    },
    {
      name: '달리는 차들',
      items: [
        {
          type: 'vehicle',
          models: ['car-kit/van'],
          size: 1.7,
          lane: { axis: 'z', offset: 5.65, direction: 1 },
          start: 1,
          speed: 2.2,
          lift: 0.05,
        },
        {
          type: 'vehicle',
          models: ['car-kit/taxi'],
          size: 1.6,
          lane: { axis: 'z', offset: 6.95, direction: -1 },
          start: 0,
          speed: 2.6,
          lift: 0.05,
        },
      ],
    },
    {
      name: '뒷골목 집들',
      items: [
        { type: 'house', at: [-9.6, -4.4], size: [2.1, 2.4], front: 'x', floors: 2 },
        {
          type: 'house',
          at: [-9.6, -1.3],
          size: [2.1, 2.3],
          front: 'x',
          floors: 1,
          accent: true,
        },
      ],
    },
    {
      name: '도시의 불빛',
      items: [
        {
          type: 'house',
          at: [-9.7, -9.5],
          size: [2.4, 2.4],
          front: 'x',
          floors: 4,
          roof: 'flat',
          accent: true,
        },
        {
          type: 'house',
          at: [-1.5, -9.2],
          size: [2.4, 2.2],
          front: 'z',
          floors: 3,
          roof: 'flat',
          extras: ['planters'],
        },
        { type: 'lamp', at: [8, 1] },
        { type: 'lamp', at: [8, 9.6] },
      ],
    },
  ],
  nature: { seed: 5, round: 150, pine: 34, rocks: 12, bushes: 90, tufts: 150 },
}
