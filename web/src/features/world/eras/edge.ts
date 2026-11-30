import type { At, EraInput } from '../schemas'
import {
  hullTop,
  landmark,
  p,
  QUIET_NATURE,
  screen,
  type Sight,
  spacePalette,
  starfield,
  sky,
  skyRewards,
  type SkyTheme,
  withSky,
} from './ship'

/** 이 시대의 하늘빛 */
const SKY: SkyTheme = {
  nebula: ['#ffcf7a', '#ff9fd0', '#8fe8ff'],
  star: '#fff6dc',
  comet: '#fff0b8',
  orbs: ['#ffe0a0', '#a7e9ff', '#ffb8d8'],
  ring: '#fff3d0',
}

/**
 * 우주의 끝을 향하는 마지막 항해. 왼쪽 위에 막 떠나온 우리은하가 보이고, 우주선은 거대한 전함이 된다.
 * 장갑 선체(용골)와 뱃머리, 주 추진기로 시작해 양옆 장갑·윗갑판·함교·포탑·날개·에너지 고리를 단다.
 *   선체는 z축을 따라 길게 놓이고 뱃머리는 앞(-z, 화면 오른쪽 위)을 향한다.
 *   용골 z: 뱃머리 -8.2~-6 │ 앞 -6~-2.6 │ 가운데 -2.6~0.8 │ 뒤 0.8~4.2 │ 추진기 4.2~5.8
 */
const KEEL = 2.2
const SIDE = 1.4
const DECK = 1.4
const keel = (from: number, to: number) => p.hull([0, from], [0, to], KEEL)
const armor = (s: -1 | 1, from: number, to: number) =>
  p.hull([s * 1.8, from], [s * 1.8, to], SIDE)
const deck = (from: number, to: number) => p.hull([0, from], [0, to], DECK, KEEL)
const onKeel = hullTop(KEEL)
const onDeck = hullTop(DECK, KEEL)
const onArmor = hullTop(SIDE)
const BRIDGE: At = [0, 2.7]

/** 우리은하를 벗어나 이웃 은하와 은하단, 우주의 거대 구조를 지나 관측할 수 있는 끝까지 */
const SIGHTS: Sight[] = [
  {
    step: 1,
    name: '우리은하 가장자리',
    distance: '지구에서 약 5만 광년',
    items: [
      {
        type: 'sparkles',
        at: screen(-1.6, 9.4),
        radius: 2.4,
        count: 40,
        color: '#ffe6b0',
        size: 0.3,
        seed: 61,
      },
    ],
  },
  {
    step: 4,
    name: '대마젤란은하',
    distance: '지구에서 16만 광년',
    items: [
      landmark('galaxy', screen(0.6, 13), 2.4, '#cfd8ff', { accent: '#fff0d0', tilt: 0.3 }),
    ],
  },
  {
    step: 8,
    name: '안드로메다은하',
    distance: '지구에서 250만 광년',
    items: [
      landmark('galaxy', screen(2.8, -10), 5.2, '#c7b3ff', { accent: '#ffe0b0', tilt: 0.7 }),
    ],
  },
  {
    step: 11,
    name: '삼각형자리 은하',
    distance: '지구에서 273만 광년',
    items: [
      landmark('galaxy', screen(-4, -11.6), 2.4, '#a8e0ff', { accent: '#ffffff', tilt: 0.2 }),
    ],
  },
  {
    step: 14,
    name: '처녀자리 은하단',
    distance: '지구에서 5,400만 광년',
    items: [
      landmark('galaxy', screen(3, 12.4), 1.4, '#ffd0a8', { accent: '#ffffff', tilt: 0.5 }),
      landmark('galaxy', screen(4.4, 11.6), 1.1, '#b8c8ff', { accent: '#ffffff', tilt: 0.2 }),
      landmark('galaxy', screen(3.9, 13.3), 0.9, '#ffc0e0', { accent: '#ffffff', tilt: 0.6 }),
    ],
  },
  {
    step: 18,
    name: '라니아케아 초은하단',
    distance: '지구에서 약 2억 5천만 광년',
    items: [
      landmark('web', screen(0, -9), 10, '#8fb8ff', { accent: '#ffe6b0', strength: 0.5 }),
    ],
  },
  {
    step: 21,
    name: '슬론 장성',
    distance: '지구에서 약 10억 광년',
    items: [
      landmark('web', screen(2, 10.6), 8, '#ffb8e0', { accent: '#fff0c0', strength: 0.4 }),
    ],
  },
  {
    step: 24,
    name: '관측할 수 있는 우주의 끝',
    distance: '지구에서 약 465억 광년',
    items: [
      landmark('dawn', screen(0, 1), 17, '#ff9f6b', { accent: '#ffd98a', strength: 0.42 }),
    ],
  },
]

export const edge: EraInput = {
  id: 'edge',
  name: '우주 끝을 향해',
  tagline: '지금까지의 모든 걸음이 여기까지 왔어요',
  departure: 'right',
  cruise: 2.6,
  palette: spacePalette({
    ground: '#23213c',
    groundShade: '#282642',
    water: '#f2c46e',
    plaza: '#ffe3a1',
    path: '#fff3d1',
    bank: '#fbf3df',
    // 짙은 강철빛 선체와 하늘색 불빛
    wall: '#dfe4ec',
    wallAccent: '#b3bccb',
    trim: '#5f6c82',
    roof: '#525d72',
    glow: '#7fe8ff',
    marking: '#2f4f8f',
    trunk: '#c98a5a',
  }),
  patches: starfield(19, 70, 0),
  base: [
    ...sky(SKY, 59),
    // 바깥에서 돌아본 우리은하
    landmark('galaxy', screen(-3.4, 12), 8, '#9fb6ff', {
      accent: '#ffe3a8',
      tilt: 0.5,
      strength: 0.9,
    }),
    p.bow([0, -7.1], 2.2, KEEL),
    keel(-6, -2.6),
    keel(-2.6, 0.8),
    keel(0.8, 4.2),
    p.engine([0, 5], 90, { size: 1.8, length: 1.6, main: true }),
  ],
  upgrades: withSky(
    [
      { name: '왼쪽 앞 장갑', items: [armor(-1, -4.4, -0.6)] },
      { name: '오른쪽 앞 장갑', items: [armor(1, -4.4, -0.6)] },
      { name: '왼쪽 뒤 장갑', items: [armor(-1, -0.4, 3.8)] },
      { name: '오른쪽 뒤 장갑', items: [armor(1, -0.4, 3.8)] },
      { name: '윗갑판', items: [deck(-2.4, 0.6)] },
      { name: '뒷갑판', items: [deck(0.9, 3.4)] },
      { name: '함교', items: [p.bridge(BRIDGE, onDeck, 1.3)] },
      {
        name: '왼쪽 보조 추진기',
        items: [p.engine([-1.8, 4.5], 90, { size: 1.2, length: 1.4 })],
      },
      {
        name: '오른쪽 보조 추진기',
        items: [p.engine([1.8, 4.5], 90, { size: 1.2, length: 1.4 })],
      },
      { name: '앞 포탑', items: [p.turret([0, -4.7], onKeel)] },
      { name: '두 번째 포탑', items: [p.turret([0, -3.4], onKeel)] },
      { name: '에너지 고리', items: [p.ring([0, -1], 3.2)] },
      { name: '왼쪽 꼬리 날개', items: [p.fin([-1.8, 2.6], onArmor)] },
      { name: '오른쪽 꼬리 날개', items: [p.fin([1.8, 2.6], onArmor)] },
      { name: '왼쪽 날개', items: [p.bow([-3.2, 2], 1.6, 1.4, 180)] },
      { name: '오른쪽 날개', items: [p.bow([3.2, 2], 1.6, 1.4, 0)] },
      { name: '갑판 포탑', items: [p.turret([0, -1.6], onDeck)] },
      { name: '왼쪽 측면 포탑', items: [p.turret([-1.8, -2.5], onArmor, 90, 0.65)] },
      { name: '오른쪽 측면 포탑', items: [p.turret([1.8, -2.5], onArmor, 90, 0.65)] },
      { name: '두 번째 고리', items: [p.ring([0, 2], 3.2)] },
      // 함교 꼭대기 안테나 옆
      { name: '통신 탑', items: [p.dish([0.35, 2.7], onDeck + 1.3 * 1.1)] },
      { name: '왼쪽 함재기', items: [p.capsule([-2.9, -3.2], 90, 1.2)] },
      { name: '오른쪽 함재기', items: [p.capsule([2.9, -3.2], 90, 1.2)] },
      { name: '탐지 안테나', items: [p.dish([1.8, 1.4], onArmor)] },
      { name: '우주 끝을 향해', items: [p.ring([0, -6.6], 2.8)] },
    ],
    skyRewards(SKY, 25, 59, { orbs: false }),
    SIGHTS,
  ),
  nature: { seed: 173, ...QUIET_NATURE },
}
