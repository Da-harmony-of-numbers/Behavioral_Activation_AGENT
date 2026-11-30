import type { EraInput } from '../schemas'
import { hullTop, p, planet, QUIET_NATURE, SLOT, spacePalette, spine, starfield } from './ship'

/**
 * 붉은 행성 곁을 지나는 우주선. 왼쪽 위에 어두운 땅과 흰 극지방이 있는 붉은 행성이 걸려 있다.
 * 달에서 지은 뼈대(앞 모듈부터 꼬리 엔진까지)로 시작해, 옆으로 팔을 뻗고 큰 날개를 단다.
 */
export const mars: EraInput = {
  id: 'mars',
  name: '붉은 행성',
  tagline: '낯선 곳에서도 나답게',
  palette: spacePalette({
    ground: '#2f304f',
    groundShade: '#343555',
    water: '#b45f45',
    plaza: '#d2754f',
    path: '#a9553f',
    bank: '#f2e4d6',
  }),
  patches: [
    ...planet(
      10.5,
      [
        [6.4, 2.6, 2.2],
        [3.6, 6.8, 1.6],
        [8.6, 5, 1],
      ],
      [[9.4, -1.4, 1.2]],
    ),
    ...starfield(13, 60),
  ],
  // 앞뒤 트러스가 장갑 선체로 바뀐 뼈대
  base: spine('mixed'),
  upgrades: [
    { name: '왼쪽 거주 모듈', items: SLOT.pod1(-1, true) },
    { name: '오른쪽 거주 모듈', items: SLOT.pod1(1, true) },
    { name: '왼쪽 팔', items: SLOT.arm(-1) },
    { name: '오른쪽 팔', items: SLOT.arm(1) },
    { name: '왼쪽 팔 끝 모듈', items: SLOT.armPod(-1) },
    { name: '오른쪽 팔 끝 모듈', items: SLOT.armPod(1) },
    { name: '왼쪽 큰 날개', items: SLOT.armWing(-1) },
    { name: '오른쪽 큰 날개', items: SLOT.armWing(1) },
    { name: '왼쪽 화물', items: SLOT.cargo2(-1) },
    { name: '오른쪽 화물', items: SLOT.cargo2(1) },
    { name: '앞쪽 전지판', items: SLOT.bow() },
    { name: '왼쪽 방열판', items: SLOT.radiator1(-1) },
    { name: '오른쪽 방열판', items: SLOT.radiator1(1) },
    { name: '왼쪽 엔진', items: SLOT.engine(-1) },
    { name: '오른쪽 엔진', items: SLOT.engine(1) },
    { name: '안테나', items: SLOT.dishHub() },
    { name: '에너지 고리', items: [p.ring([0, 0.75], 2.2)] },
    { name: '관측 모듈', items: SLOT.topPod1() },
    { name: '오른쪽 착륙선', items: SLOT.capsule(1) },
    { name: '왼쪽 착륙선', items: SLOT.capsule(-1) },
    { name: '별 사이로', items: [p.fin([0, 4.1], hullTop(1.4), 1.3, 0.9)] },
  ],
  nature: { seed: 131, ...QUIET_NATURE },
}
