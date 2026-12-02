import type { At, EraInput } from '../schemas'
import {
  crystalTop,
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

/** 이 시대의 하늘빛: 새벽처럼 따뜻하고 옅은 빛 */
const SKY: SkyTheme = {
  nebula: ['#ffe6b0', '#ffb8e6', '#b8e6ff'],
  star: '#ffffff',
  comet: '#fff6d8',
  orbs: ['#fff0c8', '#e8d8ff', '#c8f0ff'],
  ring: '#ffffff',
}

/** 관측할 수 있는 우주를 지나 마지막에 닿는 곳 */
const SIGHTS: Sight[] = [
  {
    step: 26,
    name: '세상의 끝',
    distance: '지금까지 걸어온 모든 걸음 너머',
    items: [
      landmark('dawn', screen(0, 1), 20, '#fff3d0', { accent: '#ffc8f0', strength: 0.5 }),
    ],
  },
]

/**
 * 세상의 끝을 향하는 빛의 방주. 우주선은 더 이상 쇠붙이가 아니라 빛나는 결정과 빛의 고리로 이루어진다.
 * 결정 두 개로 된 용골과 빛 고리 하나로 시작해, 결정 날개·빛돛·빛 탑·고리를 겹겹이 더해 간다.
 *   용골은 z축을 따라 놓이고 앞(-z, 화면 오른쪽 위)을 향한다.
 */
const KEEL: At = [0, -2.6]
const STERN: At = [0, 1.8]
const HEART: At = [0, -0.2]

export const end: EraInput = {
  id: 'end',
  name: '세상의 끝',
  tagline: '여기까지 온 나에게, 고마워요',
  departure: 'right',
  cruise: 3.2,
  palette: spacePalette({
    ground: '#1f1b33',
    groundShade: '#241f3a',
    water: '#fff0c8',
    plaza: '#fff7e0',
    path: '#ffffff',
    bank: '#fffaf0',
    // 희고 투명한 결정과 금빛 빛줄기
    wall: '#f7f3ff',
    wallAccent: '#ddd4f7',
    trim: '#b8a9e8',
    roof: '#8e80c8',
    glow: '#ffe9a8',
    marking: '#9f8fe0',
    trunk: '#c9b8ff',
    sun: '#fff8ec',
    shade: '#b7aee0',
  }),
  patches: starfield(23, 80, 0),
  base: [
    ...sky(SKY, 61),
    // 하늘 전체에 옅게 번지는 새벽빛
    landmark('dawn', screen(0, 2), 18, '#ffd9a0', { accent: '#ffb8e6', strength: 0.28 }),
    p.crystal(KEEL, 4.4, 1.4),
    p.crystal(STERN, 3.6, 1.2),
    p.halo(HEART, 3, 18),
  ],
  upgrades: withSky(
    [
      { name: '왼쪽 결정 날개', items: [p.crystal([-1.7, -1.4], 2.6, 0.7)] },
      { name: '오른쪽 결정 날개', items: [p.crystal([1.7, -1.4], 2.6, 0.7)] },
      { name: '왼쪽 뒤 결정', items: [p.crystal([-1.4, 2.2], 2, 0.6)] },
      { name: '오른쪽 뒤 결정', items: [p.crystal([1.4, 2.2], 2, 0.6)] },
      { name: '빛 탑', items: [p.spire(KEEL, 2.2, crystalTop(1.4))] },
      { name: '왼쪽 빛돛', items: [p.sail([-3.6, -1.4], 2, 2.2)] },
      { name: '오른쪽 빛돛', items: [p.sail([3.6, -1.4], 2, 2.2)] },
      { name: '두 번째 빛 고리', items: [p.halo(HEART, 4.6, -14)] },
      { name: '왼쪽 떠도는 결정', items: [p.crystal([-2.6, 3.6], 1.2, 0.5, { on: 0.6 })] },
      { name: '오른쪽 떠도는 결정', items: [p.crystal([2.6, 3.6], 1.2, 0.5, { on: 0.6 })] },
      { name: '뱃머리 결정', items: [p.crystal([0, -6], 1.8, 0.8)] },
      { name: '왼쪽 결정 탑', items: [p.spire([-1.7, -1.4], 1.4, crystalTop(0.7), 0.7)] },
      { name: '오른쪽 결정 탑', items: [p.spire([1.7, -1.4], 1.4, crystalTop(0.7), 0.7)] },
      {
        name: '빛의 엔진',
        items: [p.engine([0, 4.4], 90, { size: 1.3, length: 1.4, main: true })],
      },
      { name: '별빛 바퀴', items: [p.wheel(STERN, 3.8, 8)] },
      { name: '앞 고리', items: [p.ring([0, -4], 1.9)] },
      { name: '뒤 고리', items: [p.ring([0, 3], 1.6)] },
      { name: '왼쪽 뒤 빛돛', items: [p.sail([-3.4, 2.2], 1.8, 1.8)] },
      { name: '오른쪽 뒤 빛돛', items: [p.sail([3.4, 2.2], 1.8, 1.8)] },
      { name: '왼쪽 별 결정', items: [p.crystal([-4.9, -1.4], 0.8, 0.4)] },
      { name: '오른쪽 별 결정', items: [p.crystal([4.9, -1.4], 0.8, 0.4)] },
      { name: '큰 빛 탑', items: [p.spire(STERN, 3.2, crystalTop(1.2))] },
      { name: '왼쪽 빛 구슬', items: [p.tank([-1.1, 4.6], 0.8)] },
      { name: '오른쪽 빛 구슬', items: [p.tank([1.1, 4.6], 0.8)] },
      { name: '왕관 고리', items: [p.halo(HEART, 7.2, 10)] },
      { name: '뱃머리 빛 탑', items: [p.spire([0, -6], 1.2, crystalTop(0.8), 0.6)] },
      { name: '세상의 끝', items: [p.halo(HEART, 9, -6)] },
    ],
    skyRewards(SKY, 27, 61, { orbs: false }),
    SIGHTS,
  ),
  nature: { seed: 191, ...QUIET_NATURE },
}
