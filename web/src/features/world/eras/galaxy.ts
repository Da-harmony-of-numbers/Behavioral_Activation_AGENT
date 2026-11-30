import type { At, EraInput } from '../schemas'
import {
  hullTop,
  landmark,
  p,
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
} from './ship'

/** 이 시대의 하늘빛: 은하수의 보랏빛과 금빛 */
const SKY: SkyTheme = {
  nebula: ['#b08cff', '#ffc98a', '#8fb8ff'],
  star: '#fff6e0',
  comet: '#e8d8ff',
  orbs: ['#e7a27c', '#b9a4d8', '#f0c98f'],
  ring: '#ffe3c7',
}

/** 태양계를 벗어나 우리은하 안의 가까운 별부터 차례로 지난다. */
const SIGHTS: Sight[] = [
  {
    step: 1,
    name: '알파 센타우리',
    distance: '지구에서 4.4광년',
    items: [landmark('binary', screen(3.4, -10.4), 3, '#ffe39a', { accent: '#ffb070' })],
  },
  {
    step: 4,
    name: '시리우스',
    distance: '지구에서 8.6광년',
    items: [landmark('giant', screen(-4.4, -11.6), 1.6, '#dbeeff', { accent: '#a8d4ff' })],
  },
  {
    step: 7,
    name: '베가',
    distance: '지구에서 25광년',
    items: [landmark('giant', screen(4.6, -7.4), 1.2, '#cfe0ff', { accent: '#9fc0ff' })],
  },
  {
    step: 10,
    name: '북극성',
    distance: '지구에서 약 430광년',
    items: [landmark('giant', screen(-4.6, -7.2), 1.3, '#fff2c8', { accent: '#ffd98a' })],
  },
  {
    step: 13,
    name: '플레이아데스 성단',
    distance: '지구에서 444광년',
    items: [landmark('cluster', screen(-1.2, -11.4), 3.4, '#bfe0ff', { accent: '#6f9cff' })],
  },
  {
    step: 16,
    name: '베텔게우스',
    distance: '지구에서 약 550광년',
    items: [landmark('giant', screen(1.6, -12.8), 1.8, '#ff7a4a', { accent: '#c8402a' })],
  },
]

/**
 * 우리은하 안을 건너는 이주선. 위쪽 하늘을 가로질러 은하수가 길게 흐른다.
 * 가운데에서 천천히 도는 거주 고리가 중력을 만들고, 뒤쪽에는 원자력 엔진과 큰 방열판이 있다.
 */
const CORE: At = [0, -1.6]

export const galaxy: EraInput = {
  id: 'galaxy',
  name: '우리은하',
  tagline: '낯선 곳에서도 나답게',
  departure: 'right',
  cruise: 1.4,
  palette: spacePalette({
    ground: '#231f40',
    groundShade: '#282445',
  }),
  patches: starfield(13, 90, 0),
  // 앞 캡슐과 조종 모듈, 긴 트러스, 원자력 엔진으로 된 뼈대
  base: [
    ...sky(SKY, 47),
    // 하늘을 가로지르는 은하수: 옆에서 본 우리은하의 원반
    landmark('galaxy', screen(-0.5, 11.2), 13, '#b9a8ff', {
      accent: '#ffe3b0',
      tilt: 0.9,
      strength: 1,
    }),
    p.capsule([0, -6.4], 90),
    p.pod([0, -5], { hatch: true }),
    p.truss([0, -4.2], [0, 4.2]),
    p.engine([0, 5], 90, { size: 1.7, length: 1.6, main: true }),
  ],
  upgrades: withSky(
    [
      { name: '중심 거주 모듈', items: [p.pod(CORE, { size: 1.6, hatch: true })] },
      { name: '회전 거주 고리', items: [p.wheel(CORE, 5, 10)] },
      { name: '왼쪽 연료 탱크', items: [p.tank([-0.85, 1.3], 1.2)] },
      { name: '오른쪽 연료 탱크', items: [p.tank([0.85, 1.3], 1.2)] },
      { name: '왼쪽 뒤 탱크', items: [p.tank([-0.85, 2.6], 1.2)] },
      { name: '오른쪽 뒤 탱크', items: [p.tank([0.85, 2.6], 1.2)] },
      { name: '원자로 차폐벽', items: [p.hull([0, 3.4], [0, 4.2], 1.8)] },
      { name: '왼쪽 방열판', items: [p.radiator([-2.6, 3.1], 3.2, 1.1)] },
      { name: '오른쪽 방열판', items: [p.radiator([2.6, 3.1], 3.2, 1.1, 180)] },
      { name: '왼쪽 큰 방열판', items: [p.radiator([-2.6, 4.5], 3.2, 1.1)] },
      { name: '오른쪽 큰 방열판', items: [p.radiator([2.6, 4.5], 3.2, 1.1, 180)] },
      { name: '왼쪽 화물칸', items: [p.cargo([-1.35, -5], 1.2, 90)] },
      { name: '오른쪽 화물칸', items: [p.cargo([1.35, -5], 1.2, 90)] },
      { name: '통신 안테나', items: [p.dish([0, -5], podTop(1.5, true))] },
      { name: '관측 모듈', items: [p.pod(CORE, { size: 1, on: podTop(1.6, true) })] },
      { name: '왼쪽 보조 엔진', items: [p.engine([-1.2, 5.1], 90, { size: 1, length: 1.2 })] },
      { name: '오른쪽 보조 엔진', items: [p.engine([1.2, 5.1], 90, { size: 1, length: 1.2 })] },
      { name: '앞 에너지 고리', items: [p.ring([0, -3.6], 2)] },
      { name: '가운데 에너지 고리', items: [p.ring([0, 0], 1.8)] },
      { name: '꼬리 날개', items: [p.fin([0, 3.8], hullTop(1.8))] },
      { name: '오리온자리로', items: [p.halo(CORE, 6.4, -8)] },
    ],
    skyRewards(SKY, 21, 47, { orbs: false }),
    SIGHTS,
  ),
  nature: { seed: 131, ...QUIET_NATURE },
}
