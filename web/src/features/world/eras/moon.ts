import type { EraInput } from '../schemas'
import { p, planet, QUIET_NATURE, SLOT, SPINE, spacePalette, starfield } from './ship'

/**
 * 달 곁을 지나는 우주선. 왼쪽 위에 크레이터가 있는 달이 걸려 있다.
 * 정거장의 큰 모듈과 캡슐을 앞에 단 작은 우주선에서 시작해, 옆 모듈·날개·화물·엔진을 붙여 간다.
 */
export const moon: EraInput = {
  id: 'moon',
  name: '달 궤도',
  tagline: '천천히, 한 걸음씩 나아가요',
  palette: spacePalette({
    ground: '#2a3452',
    groundShade: '#2f3958',
    water: '#a9a6b4',
    plaza: '#cdcad3',
    path: '#b2afbc',
  }),
  patches: [
    ...planet(10.5, [
      [6, 3.6, 1.8],
      [8.6, -0.6, 1.1],
      [3.4, 7.4, 1.4],
      [7.6, 6, 0.8],
      [9.6, 2.6, 0.6],
    ]),
    ...starfield(11, 60),
  ],
  base: [SPINE.capsule, SPINE.hub, SPINE.truss1, SPINE.pod1],
  upgrades: [
    { name: '왼쪽 모듈', items: SLOT.pod1(-1) },
    { name: '오른쪽 모듈', items: SLOT.pod1(1) },
    { name: '왼쪽 날개', items: SLOT.wing1(-1) },
    { name: '오른쪽 날개', items: SLOT.wing1(1) },
    { name: '가운데 트러스', items: [SPINE.truss2] },
    { name: '가운데 모듈', items: [SPINE.pod2] },
    { name: '왼쪽 화물', items: SLOT.cargo2(-1) },
    { name: '오른쪽 화물', items: SLOT.cargo2(1) },
    { name: '안테나', items: SLOT.dishHub() },
    { name: '왼쪽 방열판', items: SLOT.radiator2(-1) },
    { name: '오른쪽 방열판', items: SLOT.radiator2(1) },
    { name: '꼬리 트러스', items: [SPINE.truss3] },
    { name: '주 엔진', items: [SPINE.engine] },
    { name: '왼쪽 엔진', items: SLOT.engine(-1) },
    { name: '오른쪽 엔진', items: SLOT.engine(1) },
    { name: '앞쪽 전지판', items: SLOT.bow() },
    { name: '에너지 고리', items: [p.ring([0, 0.75], 2)] },
    { name: '착륙선', items: SLOT.capsule(1) },
    { name: '붉은 행성으로', items: SLOT.topPod1() },
  ],
  nature: { seed: 113, ...QUIET_NATURE },
}
