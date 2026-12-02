import type { At, EraInput } from '../schemas'
import {
  ORB_SPOTS,
  p,
  landmark,
  podTop,
  QUIET_NATURE,
  screen,
  type Sight,
  spacePalette,
  starfield,
  sky,
  skyRewards,
  type SkyTheme,
  withSky,
  world,
} from './ship'

/** 이 시대의 하늘빛 */
const SKY: SkyTheme = {
  nebula: ['#7fa8ff', '#9fe0ff', '#b9a6ff'],
  star: '#f4f1ff',
  comet: '#d6e6ff',
  orbs: ['#cfc8e8', '#9fc0ff', '#e6b8d8'],
  ring: '#eee8ff',
}

/** 달을 지나 화성과 바깥 행성을 거쳐 태양계를 감싼 얼음 구름까지 */
const SIGHTS: Sight[] = [
  {
    step: 1,
    name: '화성',
    distance: '지구에서 약 7,800만 km',
    items: [world(ORB_SPOTS[5]!, 1, '#d8704c')],
  },
  {
    step: 3,
    name: '소행성대',
    distance: '지구에서 약 3억 km',
    items: [
      landmark('belt', screen(0, -8.6), 9, '#9c8f86', {
        accent: '#d9c3a6',
        tilt: 0.55,
        strength: 0.9,
      }),
    ],
  },
  {
    step: 5,
    name: '목성',
    distance: '지구에서 약 6억 3천만 km',
    items: [world(ORB_SPOTS[0]!, 1.6, '#e8c9a0', { bands: '#b9805a' })],
  },
  {
    step: 7,
    name: '토성',
    distance: '지구에서 약 12억 8천만 km',
    items: [world(ORB_SPOTS[2]!, 1.2, '#f0d9a6', { bands: '#cfa96e', ring: '#e8d4a8' })],
  },
  {
    step: 9,
    name: '천왕성',
    distance: '지구에서 약 27억 km',
    items: [world(ORB_SPOTS[1]!, 0.9, '#a9e4e8', { ring: '#d6f4f2' })],
  },
  {
    step: 11,
    name: '해왕성',
    distance: '지구에서 약 43억 km',
    items: [world(ORB_SPOTS[4]!, 0.9, '#4c6fe0', { bands: '#3b55b8' })],
  },
  {
    step: 13,
    name: '명왕성',
    distance: '지구에서 약 57억 km',
    items: [world(ORB_SPOTS[3]!, 0.5, '#e3cdb4')],
  },
  {
    step: 15,
    name: '태양권 끝',
    distance: '지구에서 약 180억 km',
    items: [
      landmark('cloud', screen(0.5, 10.6), 7, '#7fb8ff', {
        accent: '#ffd6a0',
        strength: 0.45,
      }),
    ],
  },
  {
    step: 18,
    name: '오르트 구름',
    distance: '지구에서 약 1광년',
    items: [
      landmark('cloud', screen(-2.4, -10.8), 6, '#9fd8ff', {
        accent: '#e0f4ff',
        strength: 0.4,
      }),
    ],
  },
]

/**
 * 태양계 끝으로 가는 먼 길의 예인선. 왼쪽 위의 태양은 점점 작은 별이 되어 간다.
 * 금빛 단열재를 두른 둥근 연료 탱크와 네 개의 다리, 화물 팔을 단 땅딸막한 배다.
 */
const HUB: At = [0, -2.4]
export const solar: EraInput = {
  id: 'solar',
  name: '태양계 끝',
  tagline: '천천히, 한 걸음씩 나아가요',
  departure: 'right',
  cruise: 1,
  palette: spacePalette({
    ground: '#222b4a',
    groundShade: '#27304f',
    // 금빛 단열재와 은빛 몸체
    trunk: '#e0b04a',
    trim: '#b8a27a',
    wall: '#eeeae4',
  }),
  // 행성 없이 별만 있는 하늘
  patches: starfield(11, 70, 0),
  // 앞에 캡슐, 큰 조종 모듈, 트러스, 꼬리 엔진만 있는 작은 예인선
  base: [
    ...sky(SKY, 43),
    // 멀어지는 태양
    landmark('giant', screen(-4.2, 9.6), 2.2, '#ffe7a0', { accent: '#ffc65a' }),
    p.capsule([0, -4.1], 90),
    p.pod(HUB, { size: 1.7, hatch: true }),
    p.truss([0, -1.5], [0, 2.4]),
    p.engine([0, 3.2], 90, { size: 1.5, main: true }),
  ],
  upgrades: withSky(
    [
      { name: '왼쪽 연료 탱크', items: [p.tank([-1.15, -0.2], 1.3)] },
      { name: '오른쪽 연료 탱크', items: [p.tank([1.15, -0.2], 1.3)] },
      { name: '왼쪽 앞 착륙 다리', items: [p.leg([-0.95, -3.35], 1.3, 135)] },
      { name: '오른쪽 앞 착륙 다리', items: [p.leg([0.95, -3.35], 1.3, 45)] },
      { name: '왼쪽 뒤 탱크', items: [p.tank([-1.15, 1.3], 1.1)] },
      { name: '오른쪽 뒤 탱크', items: [p.tank([1.15, 1.3], 1.1)] },
      { name: '왼쪽 뒤 착륙 다리', items: [p.leg([-1.6, 2.6], 1.3, 225)] },
      { name: '오른쪽 뒤 착륙 다리', items: [p.leg([1.6, 2.6], 1.3, 315)] },
      { name: '관측 돔', items: [p.pod(HUB, { size: 1, on: podTop(1.7, true) })] },
      {
        name: '왼쪽 화물 팔',
        items: [p.truss([-0.3, 0.55], [-2.4, 0.55]), p.cargo([-2.95, 0.55], 1.1, 90)],
      },
      {
        name: '오른쪽 화물 팔',
        items: [p.truss([0.3, 0.55], [2.4, 0.55]), p.cargo([2.95, 0.55], 1.1, 90)],
      },
      {
        name: '왼쪽 전지판',
        items: [p.tube([-0.9, -2.4], [-2.2, -2.4]), p.solar([-3.4, -2.4], 2.4, 1.2)],
      },
      {
        name: '오른쪽 전지판',
        items: [p.tube([0.9, -2.4], [2.2, -2.4]), p.solar([3.4, -2.4], 2.4, 1.2)],
      },
      { name: '통신 안테나', items: [p.dish([-2.95, 0.55], 0.95)] },
      {
        name: '왼쪽 보조 엔진',
        items: [p.engine([-1.15, 2.9], 90, { size: 0.9, length: 1.1 })],
      },
      {
        name: '오른쪽 보조 엔진',
        items: [p.engine([1.15, 2.9], 90, { size: 0.9, length: 1.1 })],
      },
      { name: '금빛 단열 고리', items: [p.ring([0, 0.55], 2.2)] },
      { name: '왼쪽 착륙선', items: [p.capsule([-1.9, -4], 90, 1.2)] },
      { name: '우리은하로', items: [p.capsule([1.9, -4], 90, 1.2)] },
    ],
    skyRewards(SKY, 19, 43, { orbs: false }),
    SIGHTS,
  ),
  nature: { seed: 113, ...QUIET_NATURE },
}
