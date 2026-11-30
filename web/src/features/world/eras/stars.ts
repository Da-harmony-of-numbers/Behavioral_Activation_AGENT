import type { EraInput } from '../schemas'
import { hullTop, p, planet, QUIET_NATURE, SLOT, spacePalette, spine, starfield } from './ship'

/**
 * 별과 별 사이를 건너는 우주선. 왼쪽 위에 줄무늬 진 보랏빛 행성이 걸려 있고 별이 더 촘촘하다.
 * 붉은 행성에서 단 꼬리 엔진까지의 뼈대로 시작해, 옆 모듈 두 줄과 팔, 바깥 엔진을 붙인다.
 */
export const stars: EraInput = {
  id: 'stars',
  name: '별 사이 항해',
  tagline: '작은 빛을 따라 멀리 가요',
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
  patches: [
    ...planet(10.5, [
      [5.6, 6, 1.1],
      [7.8, 2.6, 1.2],
      [9.4, -1.6, 0.8],
      [3.2, 8.4, 0.7],
    ]),
    ...starfield(17, 100),
  ],
  // 뱃머리와 장갑 선체로 갈아입은 뼈대
  base: [...spine('hull'), ...SLOT.engine(-1), ...SLOT.engine(1)],
  upgrades: [
    { name: '왼쪽 모듈', items: SLOT.pod1(-1) },
    { name: '오른쪽 모듈', items: SLOT.pod1(1) },
    { name: '왼쪽 날개', items: SLOT.wing1(-1) },
    { name: '오른쪽 날개', items: SLOT.wing1(1) },
    { name: '왼쪽 뒤 모듈', items: SLOT.pod2(-1) },
    { name: '오른쪽 뒤 모듈', items: SLOT.pod2(1) },
    { name: '왼쪽 방열판', items: SLOT.radiator2(-1, 2.95) },
    { name: '오른쪽 방열판', items: SLOT.radiator2(1, 2.95) },
    { name: '왼쪽 팔', items: SLOT.arm(-1) },
    { name: '오른쪽 팔', items: SLOT.arm(1) },
    { name: '왼쪽 팔 끝 모듈', items: SLOT.armPod(-1, true) },
    { name: '오른쪽 팔 끝 모듈', items: SLOT.armPod(1, true) },
    { name: '왼쪽 팔 날개', items: [p.fin([-3.35, 0.75], 1.26, 1.2, 0.8)] },
    { name: '오른쪽 팔 날개', items: [p.fin([3.35, 0.75], 1.26, 1.2, 0.8)] },
    { name: '왼쪽 바깥 엔진', items: SLOT.outerEngine(-1) },
    { name: '오른쪽 바깥 엔진', items: SLOT.outerEngine(1) },
    { name: '앞 포탑', items: [p.turret([0, -3], hullTop(1.4))] },
    { name: '안테나', items: SLOT.dishHub() },
    { name: '앞 관측 모듈', items: SLOT.topPod1() },
    { name: '함교', items: [p.bridge([0, 2.6], 1.5 * 0.72, 1.1)] },
    { name: '오른쪽 착륙선', items: SLOT.capsule(1) },
    { name: '왼쪽 착륙선', items: SLOT.capsule(-1) },
    { name: '에너지 고리', items: [p.ring([0, 0.75], 2.2)] },
  ],
  nature: { seed: 151, ...QUIET_NATURE },
}
