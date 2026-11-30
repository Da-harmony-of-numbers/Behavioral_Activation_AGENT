import { animal, type EraInput, model, person, tree } from '../schemas'

/**
 * 현대의 거리를 그대로 이어받는다.
 * x축 방향 (화면에서 왼쪽 위 → 오른쪽 아래)
 *   뒷골목 -7.2 │ 빌딩 -4.8 │ 광장 -3.4~2.6 │ 인도 │ 선로 4.1 │ 차도 6.3 │ 인도 │ 건너편 9.9
 * z축 방향 (화면에서 오른쪽 위 → 왼쪽 아래)
 *   높은 빌딩 -9.4 │ 골목 -7 │ 카페 -4.6 │ 광장 -3.2~2.4 │ 정원 │ 집 6.6
 * 높은 빌딩은 앞의 것을 가리지 않게 뒤쪽에만 세운다.
 */
export const information: EraInput = {
  id: 'information',
  name: '정보 시대',
  tagline: '멀리 있어도 마음이 닿아요',
  palette: {
    ground: '#9fb87e',
    groundShade: '#abc28a',
    path: '#cfc8c4',
    plaza: '#dad4cf',
    road: '#9e9aa6',
    bed: '#bdb5b0',
    water: '#7fbcc4',
    bank: '#d3cdb6',
    rail: '#727480',
    marking: '#f2efe8',
    foliage: ['#8db650', '#a1c65c', '#7ca64a', '#b0cf6a'],
    trunk: '#86664f',
    rock: ['#bab5b0', '#c9c3bc'],
    wall: '#eceef2',
    wallAccent: '#a9c4d8',
    roof: '#5a6886',
    trim: '#8aa2bb',
    glow: '#a6e6ff',
    sun: '#fff0d8',
    sky: '#f2f4f6',
    shade: '#8f949c',
    kit: { saturation: 0.85, tint: '#e4e2dc', amount: 0.08 },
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
    model('city-kit-commercial/building-skyscraper-a', [-4.8, -1.9], 3.4),
    {
      type: 'house',
      at: [-1.9, -4.6],
      size: [2.2, 2.1],
      front: 'z',
      floors: 2,
      roof: 'flat',
      extras: ['antenna'],
    },
    { type: 'lamp', at: [2.3, 2] },
    { type: 'lamp', at: [2.3, -2.2] },
    tree([-2.4, 4], 2.2),
    tree([1.2, 3.8], 1.9),
    person(
      'female-c',
      [
        { at: [2.9, -6], wait: 0.5 },
        { at: [2.9, 8], wait: 1 },
      ],
      0.9,
    ),
  ],
  upgrades: [
    {
      name: '노트북 카페',
      items: [
        model('city-kit-commercial/building-c', [1.2, -4.6], 2.2),
        model('city-kit-commercial/detail-parasol-a', [0.4, -2.2], 1),
        model('city-kit-commercial/detail-parasol-b', [1.6, -1.3], 1),
        person('male-e', [{ at: [1.4, -2.5], act: 'interact-right', face: 250 }]),
      ],
    },
    {
      name: '광장 와이파이',
      items: [
        model('space-kit/machine_wireless', [-0.9, 0.3], 1.1, 45),
        person('female-e', [{ at: [-2.9, 1.5], act: 'emote-yes', face: 90 }]),
        person('male-a', [{ at: [-2.2, 1.5], act: 'interact-left', face: 270 }]),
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
      name: '위성 안테나',
      items: [model('space-kit/satelliteDish_large', [-4.8, 1.4], 1.7, 45)],
    },
    {
      name: '도시 전철',
      items: [
        {
          type: 'vehicle',
          models: ['train-kit/train-electric-city-b', 'train-kit/train-electric-city-a'],
          size: 2.6,
          lane: { axis: 'z', offset: 4.1, direction: 1 },
          start: -2,
          speed: 1.6,
          lift: 0.14,
        },
      ],
    },
    {
      name: '유리 빌딩',
      items: [model('city-kit-commercial/building-skyscraper-b', [-4.7, -9.4], 5)],
    },
    {
      name: '데이터 센터',
      items: [model('city-kit-industrial/building-q', [9.9, 3.8], 2.6, 90)],
    },
    {
      name: '배달 차',
      items: [
        {
          type: 'vehicle',
          models: ['car-kit/delivery'],
          size: 1.9,
          lane: { axis: 'z', offset: 5.65, direction: 1 },
          start: 1,
          speed: 2.2,
          lift: 0.05,
        },
        {
          type: 'vehicle',
          models: ['car-kit/sedan'],
          size: 1.7,
          lane: { axis: 'z', offset: 6.95, direction: -1 },
          start: 0,
          speed: 2.6,
          lift: 0.05,
        },
      ],
    },
    {
      name: '스마트 하우스',
      items: [
        {
          type: 'house',
          at: [0.8, 6.6],
          size: [2.4, 2.2],
          front: 'x',
          floors: 2,
          roof: 'flat',
          accent: true,
          extras: ['solar', 'planters'],
        },
      ],
    },
    {
      name: '길 건너 사무실',
      items: [model('city-kit-commercial/building-k', [9.9, 7.8], 2.4, 90)],
    },
    {
      name: '하늘 높은 빌딩',
      items: [model('city-kit-commercial/building-skyscraper-d', [-9.7, -9.5], 6)],
    },
    {
      name: '밤의 사무실 거리',
      items: [
        model('city-kit-commercial/building-m', [-1.5, -9.4], 3.6),
        { type: 'lamp', at: [8, 1] },
        { type: 'lamp', at: [8, 9.6] },
      ],
    },
  ],
  nature: { seed: 11, round: 140, pine: 30, rocks: 10, bushes: 90, tufts: 140 },
}
