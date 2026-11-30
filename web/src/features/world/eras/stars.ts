import type { EraInput } from '../schemas'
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
  nebula: ['#b07cff', '#ff8fd0', '#6fd8ff'],
  star: '#e9f7ff',
  comet: '#9ff0ff',
  orbs: ['#9fc6ff', '#d8a6ff', '#7fe0d0'],
  ring: '#e8f6ff',
}

/** 오리온자리의 허리띠 별을 지나 그 곁의 성운들까지 */
const SIGHTS: Sight[] = [
  {
    step: 3,
    name: '민타카',
    distance: '지구에서 약 1,200광년',
    items: [landmark('giant', screen(3.6, 12.2), 1.4, '#cfe3ff', { accent: '#9fc4ff' })],
  },
  {
    step: 8,
    name: '알니탁',
    distance: '지구에서 약 1,260광년',
    items: [landmark('giant', screen(4.2, -7.2), 1.6, '#d8e8ff', { accent: '#a8c8ff' })],
  },
  {
    step: 13,
    name: '오리온 대성운',
    distance: '지구에서 1,344광년',
    items: [
      landmark('cloud', screen(-2.8, -11), 4.6, '#ff7fb0', {
        accent: '#7fd0ff',
        strength: 0.7,
      }),
    ],
  },
  {
    step: 18,
    name: '불꽃 성운',
    distance: '지구에서 약 1,350광년',
    items: [
      landmark('cloud', screen(-3.9, -7.4), 3, '#ffa45a', {
        accent: '#ffd08a',
        strength: 0.6,
      }),
    ],
  },
  {
    step: 22,
    name: '말머리 성운',
    distance: '지구에서 1,375광년',
    items: [
      landmark('nebula', screen(1.6, -9.3), 7.5, '#ff5a7a', {
        accent: '#ffb08a',
        strength: 0.85,
      }),
    ],
  },
]

/**
 * 빛을 받아 별 사이를 건너는 빛돛 순항선. 매끈한 선체 양옆으로 빛나는 돛 네 장을 편다.
 * 오리온자리의 별과 성운 사이를 지나 마지막에 말머리 성운이 우주선 아래로 펼쳐진다.
 * 붉은 행성에서 단 꼬리 엔진까지의 뼈대로 시작해, 옆 모듈 두 줄과 팔, 바깥 엔진을 붙인다.
 */
export const stars: EraInput = {
  id: 'stars',
  name: '말머리 성운을 향해',
  tagline: '작은 빛을 따라 멀리 가요',
  departure: 'right',
  cruise: 2,
  palette: spacePalette({
    ground: '#2b2950',
    groundShade: '#312e57',
    water: '#8a78bf',
    plaza: '#a693d6',
    path: '#c9b4e6',
    bank: '#f3ecdf',
    // 따뜻한 크림색에서 차가운 강철빛과 하늘색 불빛으로 바뀌기 시작한다.
    wall: '#eef1f6',
    wallAccent: '#cfd6e2',
    trim: '#8fa3b8',
    roof: '#7d8799',
    glow: '#8fe9ff',
    marking: '#3f5d9a',
    trunk: '#7e9cc4',
  }),
  // 행성 없이 별만 촘촘한 하늘
  patches: starfield(17, 100, 0),
  base: [
    ...sky(SKY, 53),
    // 오리온자리 둘레에 옅게 번진 붉은 가스
    landmark('cloud', screen(0.5, 10.8), 9, '#ff7aa8', { accent: '#b98cff', strength: 0.22 }),
    // 매끈한 장갑 선체와 뱃머리, 꼬리 엔진
    p.bow([0, -6.6], 2, 1.4),
    p.hull([0, -5.6], [0, -1], 1.4),
    p.hull([0, -1], [0, 3], 1.4),
    p.engine([0, 3.8], 90, { size: 1.4, length: 1.6, main: true }),
  ],
  upgrades: withSky(
    [
      { name: '왼쪽 앞 돛 활대', items: [p.truss([-0.7, -2.6], [-1.7, -2.6])] },
      { name: '오른쪽 앞 돛 활대', items: [p.truss([0.7, -2.6], [1.7, -2.6])] },
      { name: '왼쪽 앞 빛돛', items: [p.sail([-2.9, -2.6], 2.4, 2)] },
      { name: '오른쪽 앞 빛돛', items: [p.sail([2.9, -2.6], 2.4, 2)] },
      { name: '왼쪽 뒤 돛 활대', items: [p.truss([-0.7, 1.2], [-1.7, 1.2])] },
      { name: '오른쪽 뒤 돛 활대', items: [p.truss([0.7, 1.2], [1.7, 1.2])] },
      { name: '왼쪽 뒤 빛돛', items: [p.sail([-2.9, 1.2], 2.4, 2)] },
      { name: '오른쪽 뒤 빛돛', items: [p.sail([2.9, 1.2], 2.4, 2)] },
      { name: '함교', items: [p.bridge([0, 0.6], hullTop(1.4), 1.1)] },
      { name: '빛 고리', items: [p.halo([0, -1], 2.8, 24)] },
      { name: '뱃머리 결정', items: [p.crystal([0, -8.2], 1.4, 0.6)] },
      { name: '왼쪽 엔진', items: [p.engine([-1, 3.9], 90, { size: 0.9, length: 1.2 })] },
      { name: '오른쪽 엔진', items: [p.engine([1, 3.9], 90, { size: 0.9, length: 1.2 })] },
      { name: '꼬리 날개', items: [p.fin([0, 2.4], hullTop(1.4))] },
      { name: '왼쪽 결정 날개', items: [p.crystal([-1.5, -0.4], 1.8, 0.5)] },
      { name: '오른쪽 결정 날개', items: [p.crystal([1.5, -0.4], 1.8, 0.5)] },
      { name: '관측 돔', items: [p.pod([0, -3.6], { size: 0.9, on: hullTop(1.4) })] },
      { name: '뒤 빛 고리', items: [p.halo([0, 2.2], 2.4, -20)] },
      { name: '왼쪽 착륙선', items: [p.capsule([-1.5, -4.6], 90, 1.2)] },
      { name: '오른쪽 착륙선', items: [p.capsule([1.5, -4.6], 90, 1.2)] },
      {
        name: '돛 끝 등불',
        items: [p.crystal([-4.3, -2.6], 0.8, 0.4), p.crystal([4.3, -2.6], 0.8, 0.4)],
      },
      { name: '앞 에너지 고리', items: [p.ring([0, -4.6], 2)] },
      { name: '말머리 성운으로', items: [p.halo([0, -1], 6.2, -10)] },
    ],
    skyRewards(SKY, 23, 53, { orbs: false }),
    SIGHTS,
  ),
  nature: { seed: 151, ...QUIET_NATURE },
}
