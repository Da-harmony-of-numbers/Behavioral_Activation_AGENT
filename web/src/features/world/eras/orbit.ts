import type { At, EraInput } from '../schemas'
import {
  p,
  planet,
  ORB_SPOTS,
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
  nebula: ['#7f8cff', '#d58cff', '#5fd4ff'],
  star: '#fff4d6',
  comet: '#bfe9ff',
  orbs: ['#e9c48f', '#a8c7ff', '#f2a7c3'],
  ring: '#f6e7c8',
}

/**
 * 지구 궤도의 정거장. 왼쪽 위로 초록 대륙이 보이는 지구가 걸려 있고, 가운데 큰 모듈에서 시작해
 * 실천할 때마다 트러스·전지판·모듈·화물·방열판이 붙는다. 다 지으면 엔진을 달고 달로 떠난다.
 *   트러스는 z축(화면 오른쪽 위 ↔ 왼쪽 아래)을 따라 x = 1에 있고 양 끝에 전지판이 달린다.
 *   트러스 왼쪽(화면 왼쪽 위)에 모듈과 화물이 두 줄로, 오른쪽에 모듈 두 개와 캡슐이 있다.
 */
/** 지구에서 가까운 것부터 차례로 보인다. */
const SIGHTS: Sight[] = [
  {
    step: 1,
    name: '오로라',
    distance: '지상 100~400 km',
    items: [
      { type: 'glow', at: screen(-2.4, 9.6), size: 6, color: '#5dffb0', strength: 0.55 },
      { type: 'glow', at: screen(-4.2, 7.2), size: 4.5, color: '#7fe0ff', strength: 0.45 },
      { type: 'glow', at: screen(-0.6, 11.6), size: 4, color: '#c99bff', strength: 0.35 },
    ],
  },
  {
    step: 6,
    name: '정지궤도 위성들',
    distance: '지구에서 3만 6천 km',
    items: [
      {
        type: 'sparkles',
        at: screen(3.4, 11.6),
        radius: 1.6,
        count: 12,
        color: '#ffe08a',
        size: 0.38,
        seed: 3,
      },
    ],
  },
  {
    step: 16,
    name: '달',
    distance: '지구에서 38만 km',
    items: [world(ORB_SPOTS[4]!, 1.4, '#d9d6df')],
  },
]

const o = ([x, z]: At): At => [x - 0.25, z + 0.25]
const HUB = o([-0.8, 0])
const roof = 1.5 * 0.72

export const orbit: EraInput = {
  id: 'orbit',
  name: '궤도 정거장',
  tagline: '여기서부터 새로운 여정이에요',
  palette: spacePalette({}),
  departure: 'right',
  cruise: 0.7,
  patches: [
    ...planet(
      10.5,
      [
        [6, 4, 2.6],
        [8.4, 0.2, 1.7],
        [3, 7.6, 2],
        [9.4, 3.4, 0.9],
      ],
      [
        [5.4, 6.6, 0.6],
        [9.2, 1.8, 0.45],
      ],
    ),
    ...starfield(7, 55),
  ],
  base: [
    ...sky(SKY, 41),
    p.hub(HUB),
    p.tube(o([-0.8, -0.95]), o([-0.8, -1.55])),
    p.pod(o([-0.8, -2.3]), { hatch: true }),
  ],
  upgrades: withSky(
    [
      {
        name: '트러스',
        items: [p.tube(o([0.15, 0]), o([0.75, 0])), p.truss(o([1, -5.1]), o([1, 5.1]))],
      },
      { name: '첫 태양전지판', items: [p.solar(o([1, -5.85]), 3.4)] },
      {
        name: '두 번째 모듈',
        items: [p.tube(o([-0.8, 0.95]), o([-0.8, 1.55])), p.pod(o([-0.8, 2.3]))],
      },
      { name: '두 번째 태양전지판', items: [p.solar(o([1, 5.85]), 3.4)] },
      {
        name: '서쪽 모듈',
        items: [p.tube(o([-1.75, 0]), o([-2.25, 0])), p.pod(o([-3, 0]))],
      },
      {
        name: '화물 모듈',
        items: [p.tube(o([-3, -0.75]), o([-3, -1.4])), p.cargo(o([-3, -1.95]), 1.1, 90)],
      },
      {
        name: '동쪽 모듈',
        items: [
          p.tube(o([1.25, -1.6]), o([2.35, -1.6])),
          p.pod(o([3.1, -1.6]), { hatch: true }),
        ],
      },
      { name: '도킹한 캡슐', items: [p.capsule(o([3.1, -3.1]), 90)] },
      {
        name: '북쪽 모듈',
        items: [p.tube(o([-3, -2.5]), o([-3, -3.15])), p.pod(o([-3, -3.9]))],
      },
      {
        name: '방열판',
        items: [p.tube(o([-3, -4.65]), o([-3, -5.15])), p.radiator(o([-3, -5.75]), 2.4)],
      },
      {
        name: '두 번째 화물',
        items: [p.tube(o([-3, 0.75]), o([-3, 1.4])), p.cargo(o([-3, 1.95]), 1.1, 90)],
      },
      {
        name: '남쪽 모듈',
        items: [p.tube(o([-3, 2.5]), o([-3, 3.15])), p.pod(o([-3, 3.9]))],
      },
      {
        name: '동쪽 두 번째 모듈',
        items: [p.tube(o([1.25, 1.6]), o([2.35, 1.6])), p.pod(o([3.1, 1.6]))],
      },
      {
        name: '두 번째 방열판',
        items: [p.tube(o([3.1, 2.35]), o([3.1, 2.85])), p.radiator(o([3.1, 3.45]), 2.4)],
      },
      { name: '통신 안테나', items: [p.dish(o([3.1, -1.6]), roof + 0.18)] },
      { name: '두 번째 안테나', items: [p.dish(o([-0.8, 2.3]), roof)] },
      {
        name: '태양계 끝을 향해',
        items: [p.engine(o([-4.55, 0]), 0, { size: 1.3, main: true })],
      },
    ],
    skyRewards(SKY, 17, 41, { orbs: false }),
    SIGHTS,
  ),
  nature: { seed: 97, ...QUIET_NATURE },
}
