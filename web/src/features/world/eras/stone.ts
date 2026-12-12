import { animal, type EraInput, model, monument, person, tree } from '../schemas'

/**
 * 모닥불(0, 0)을 둘러싼 야영지. 움집은 뒤와 옆에 두고 입구가 보이게 돌린다.
 * 뒤쪽 강가에 고기잡이 터, 앞쪽에 작업장을 두고 오솔길로 잇는다.
 */
export const stone: EraInput = {
  id: 'stone',
  name: '석기 시대',
  tagline: '작은 불씨에서 시작해요',
  palette: {
    ground: '#9bb06a',
    groundShade: '#afba78',
    path: '#d3c199',
    plaza: '#dccba4',
    road: '#c2ad80',
    bed: '#b5a27c',
    water: '#74b9b4',
    bank: '#d9cb9f',
    rail: '#8d8a84',
    marking: '#efe6cc',
    foliage: ['#86a94c', '#9aba58', '#739a4d', '#aec163'],
    trunk: '#7c5c43',
    rock: ['#b3ada0', '#c4bdad', '#9d9a93'],
    wall: '#ead4ab',
    wallAccent: '#b98a60',
    roof: '#dfc190',
    trim: '#8d6d4e',
    glow: '#ffc65c',
    sun: '#ffeccb',
    sky: '#fff5e0',
    shade: '#8f9468',
    kit: { saturation: 0.66, tint: '#d8c49c', amount: 0.2 },
  },
  patches: [
    {
      shape: 'ribbon',
      surface: 'bank',
      width: 4.2,
      points: [
        [-26, 3],
        [-15, -2],
        [-9, -4.6],
        [-5.2, -8],
        [0.4, -8.6],
        [6, -11],
        [16, -15],
      ],
    },
    {
      shape: 'ribbon',
      surface: 'water',
      width: 2.9,
      points: [
        [-26, 3],
        [-15, -2],
        [-9, -4.6],
        [-5.2, -8],
        [0.4, -8.6],
        [6, -11],
        [16, -15],
      ],
    },
    {
      shape: 'ribbon',
      surface: 'path',
      width: 0.9,
      points: [
        [0, 0],
        [-2.3, -2.4],
        [-4.8, -4.4],
      ],
    },
    {
      shape: 'ribbon',
      surface: 'path',
      width: 0.9,
      points: [
        [0, 0],
        [2.8, 2.6],
        [5.4, 4.6],
      ],
    },
    { shape: 'disc', surface: 'path', at: [0, 0], radius: 3.1 },
    { shape: 'disc', surface: 'path', at: [5.6, 5], radius: 2.2 },
  ],
  base: [
    { type: 'hut', at: [-4.6, -0.2], size: 2.5, face: 80 },
    model('survival-kit/tree-log', [2, -0.5], 1.5, 0),
    model('survival-kit/resource-stone-large', [-1.8, 1.9], 0.8),
    animal('deer', 1.05, [
      { at: [3.6, 10.2], act: 'eat', wait: 5 },
      { at: [5.2, 10.9], act: 'idle', wait: 2 },
    ]),
    animal('deer', 0.85, [{ at: [2.6, 8.8], act: 'eat', face: 70 }]),
    tree([-5.8, 3], 2.7),
    tree([8.6, 1.6], 2.6),
    tree([-8, 1.2], 2.5, 'pine'),
  ],
  upgrades: [
    {
      name: '모닥불',
      items: [
        model('survival-kit/campfire-pit', [0, 0], 1.3),
        { type: 'fire', at: [0, 0], size: 0.95, overlay: true },
        model('survival-kit/bedroll', [-0.4, 2.3], 1.2, 90),
        person('male-b', [{ at: [-1.5, -0.3], act: 'interact-right', face: 80 }]),
        person('female-c', [
          { at: [0.3, -1.4], act: 'emote-yes', wait: 3, face: 0 },
          { at: [-1.6, -1.6], act: 'idle', wait: 2, face: 45 },
        ]),
      ],
    },
    {
      name: '움집 마을',
      items: [
        { type: 'hut', at: [-0.4, -4.4], size: 2.8, face: 5 },
        { type: 'hut', at: [4.4, -3.4], size: 2.4, face: 20 },
        { type: 'hut', at: [-2.6, 4.8], size: 2.3, face: 85 },
        model('survival-kit/resource-wood', [2.2, -2.8], 0.8, 30),
        // 마을을 지키는 토템 기둥
        monument('totem', [1, 3.6], 0.5, 90),
        animal(
          'dog',
          0.62,
          [
            { at: [1.4, 1.6], act: 'idle', wait: 2 },
            { at: [2.5, 0.7], act: 'gesture-positive', wait: 1.5 },
            { at: [0.6, 2.3], act: 'idle', wait: 3 },
          ],
          0.8,
        ),
      ],
    },
    {
      name: '사냥과 고기잡이 터',
      items: [
        model('survival-kit/campfire-fishing-stand', [-5.8, -3.6], 1.1, 45),
        model('survival-kit/fish-large', [-4.2, -4.6], 0.7, 60),
        person('female-b', [{ at: [-5.1, -4.9], act: 'interact-right', face: 225 }]),
        model('survival-kit/structure-canvas', [4.8, 5.2], 1.7, 0),
        model('survival-kit/workbench', [6.9, 4.4], 1, 30),
        model('survival-kit/workbench-grind', [6, 6.7], 0.9, 60),
        person('male-f', [
          { at: [6, 3.7], act: 'interact-left', wait: 5, face: 60 },
          { at: [3.9, 3.5], act: 'idle', wait: 0.5 },
          { at: [1.7, 1], act: 'idle', wait: 2.5, face: 225 },
        ]),
      ],
    },
    {
      name: '고인돌과 선돌',
      items: [
        monument('dolmen', [1.2, 6.4], 1.5, 20),
        monument('stonecircle', [8.4, 7.6], 2.4),
      ],
    },
  ],
  nature: { seed: 11, round: 150, pine: 95, rocks: 80, bushes: 130, tufts: 260 },
}
