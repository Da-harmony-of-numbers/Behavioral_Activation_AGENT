import { animal, type EraInput, model, monument, person, tree } from '../schemas'

/**
 * 두 흙길(x = 2.6, z = 2.6)이 네 구역을 나눈다.
 *   위: 마을 (집 · 마당과 우물 · 풍차 · 곳간)   오른쪽: 밀밭
 *   왼쪽: 채소밭                              아래: 가축우리
 * 물길은 마을 뒤쪽 x = -9.6을 따라 곧게 흐른다.
 * 밭은 처음부터 갈려 있고, 실천할 때마다 그 위에서 작물이 자란다.
 */
export const farming: EraInput = {
  id: 'farming',
  name: '농경 시대',
  tagline: '돌본 만큼 천천히 자라요',
  palette: {
    ground: '#a5b564',
    groundShade: '#b8c074',
    path: '#cbb592',
    plaza: '#d6c5a6',
    road: '#bfa581',
    bed: '#a88a69',
    water: '#78b9b6',
    bank: '#c8b98f',
    rail: '#8d8a84',
    marking: '#f0e4c6',
    foliage: ['#83a745', '#9aba52', '#6f9744', '#b1c45c'],
    trunk: '#80604a',
    rock: ['#b9b0a0', '#cdc4b2', '#a39b8e'],
    wall: '#eddcbb',
    wallAccent: '#cfa07c',
    roof: '#d3b67f',
    trim: '#a07d5c',
    glow: '#ffcf62',
    sun: '#ffebcb',
    sky: '#fff3da',
    shade: '#968f62',
    kit: { saturation: 0.68, tint: '#dcc39a', amount: 0.18 },
  },
  patches: [
    { shape: 'rect', surface: 'bank', at: [-9.6, 0], size: [2.3, 90] },
    { shape: 'rect', surface: 'water', at: [-9.6, 0], size: [1.4, 90] },
    { shape: 'rect', surface: 'path', at: [19, 2.6], size: [54, 1.2] },
    { shape: 'rect', surface: 'path', at: [2.6, 0], size: [1.2, 90] },
    { shape: 'rect', surface: 'plaza', at: [-0.7, -0.7], size: [5.4, 5.4] },
  ],
  base: [
    {
      type: 'house',
      at: [-5.6, -1.3],
      size: [2.4, 2.8],
      front: 'x',
      roof: 'thatch',
      extras: ['chimney'],
    },
    { type: 'hay', at: [-5.4, 1.6], size: 1.2 },
    model('survival-kit/box-large', [-3.6, 1], 0.7, 90),
    { type: 'field', at: [-0.2, 5.4], size: [3.6, 3.2] },
    { type: 'field', at: [5.4, -0.2], size: [3.2, 3.8] },
    { type: 'field', at: [5.4, -4.6], size: [3.2, 4] },
    model('survival-kit/signpost', [3.6, 1.95], 0.8, 45),
    model('survival-kit/tree-log', [0.4, -3.8], 1.4, 90),
    tree([-7.2, 3.6], 2.6),
    tree([3.9, -8.2], 2.5),
    tree([10.4, 4.4], 2.4),
    person(
      'female-d',
      [
        { at: [-3, 1.7], wait: 2, face: 90 },
        { at: [2.6, 1.7], wait: 0 },
        { at: [2.6, 6.4], wait: 1.5 },
      ],
      0.8,
    ),
    animal(
      'dog',
      0.6,
      [
        { at: [-3, -1.6], act: 'idle', wait: 3 },
        { at: [-2.3, 0.4], act: 'gesture-positive', wait: 2 },
      ],
      0.8,
    ),
  ],
  upgrades: [
    {
      name: '첫 채소밭',
      items: [
        { type: 'crops', at: [-0.2, 5.4], size: [3.6, 3.2], crop: 'greens' },
        model('survival-kit/bucket', [1.9, 4.2], 0.4),
        person('male-c', [{ at: [-0.4, 3.5], act: 'interact-right', face: 0 }]),
      ],
    },
    {
      name: '마을 우물',
      items: [
        { type: 'well', at: [-0.7, -0.7], size: 1.5 },
        person('female-a', [{ at: [0.6, -0.4], act: 'emote-yes', face: 250 }]),
        person('male-d', [
          { at: [-0.9, 0.7], act: 'interact-left', wait: 4, face: 180 },
          { at: [1.4, 0.7], act: 'idle', wait: 2, face: 45 },
        ]),
      ],
    },
    {
      name: '황금빛 밀밭',
      items: [
        { type: 'crops', at: [5.4, -0.2], size: [3.2, 3.8], crop: 'wheat' },
        { type: 'crops', at: [5.4, -4.6], size: [3.2, 4], crop: 'wheat' },
        person('female-f', [{ at: [3.5, -0.8], act: 'interact-right', face: 90 }]),
        monument('scarecrow', [3.3, -2.4], 1, 90),
      ],
    },
    {
      name: '가축우리',
      items: [
        { type: 'fence', at: [5.8, 3.7], length: 4.32, axis: 'x' },
        { type: 'fence', at: [5.8, 7.9], length: 4.32, axis: 'x' },
        { type: 'fence', at: [3.7, 5.8], length: 4.32, axis: 'z' },
        { type: 'fence', at: [7.9, 5.8], length: 4.32, axis: 'z' },
        { type: 'hay', at: [4.6, 4.6], size: 0.9 },
        animal('cow', 1.1, [{ at: [6.3, 4.8], act: 'eat', face: 60 }]),
        animal('pig', 0.75, [
          { at: [4.6, 6.9], act: 'eat', wait: 4 },
          { at: [5.7, 6.3], act: 'idle', wait: 2 },
        ]),
        animal(
          'chick',
          0.42,
          [
            { at: [6.6, 7.1], act: 'eat', wait: 2 },
            { at: [7.2, 6.1], act: 'idle', wait: 1 },
          ],
          0.5,
        ),
        animal('chick', 0.36, [{ at: [6.1, 7.3], act: 'eat', face: 100 }]),
      ],
    },
    {
      name: '풍차와 곳간',
      items: [
        { type: 'windmill', at: [-1.2, -5.8], size: 4.8 },
        {
          type: 'house',
          at: [-6.3, -5.9],
          size: [2.6, 2.4],
          front: 'x',
          roof: 'thatch',
          accent: true,
        },
        model('fantasy-town-kit/cart', [-2.7, -2.7], 1.5, 90),
        monument('silo', [-6.3, -8.7], 1.3),
      ],
    },
    {
      name: '지구라트',
      items: [monument('ziggurat', [-3.2, -10.6], 2.6)],
    },
  ],
  nature: { seed: 23, round: 150, pine: 40, rocks: 34, bushes: 130, tufts: 240 },
}
