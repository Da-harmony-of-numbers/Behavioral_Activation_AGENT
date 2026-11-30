import type { At, EraInput } from '../schemas'
import { p, planet, QUIET_NATURE, spacePalette, starfield } from './ship'

/**
 * 지구 궤도의 정거장. 왼쪽 위로 초록 대륙이 보이는 지구가 걸려 있고, 가운데 큰 모듈에서 시작해
 * 실천할 때마다 트러스·전지판·모듈·화물·방열판이 붙는다. 다 지으면 엔진을 달고 달로 떠난다.
 *   트러스는 z축(화면 오른쪽 위 ↔ 왼쪽 아래)을 따라 x = 1에 있고 양 끝에 전지판이 달린다.
 *   트러스 왼쪽(화면 왼쪽 위)에 모듈과 화물이 두 줄로, 오른쪽에 모듈 두 개와 캡슐이 있다.
 */
const o = ([x, z]: At): At => [x - 0.25, z + 0.25]
const HUB = o([-0.8, 0])
const roof = 1.5 * 0.72

export const orbit: EraInput = {
  id: 'orbit',
  name: '궤도 정거장',
  tagline: '여기서부터 새로운 여정이에요',
  palette: spacePalette({}),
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
    p.hub(HUB),
    p.tube(o([-0.8, -0.95]), o([-0.8, -1.55])),
    p.pod(o([-0.8, -2.3]), { hatch: true }),
  ],
  upgrades: [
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
      items: [p.tube(o([1.25, -1.6]), o([2.35, -1.6])), p.pod(o([3.1, -1.6]), { hatch: true })],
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
      name: '달을 향해',
      items: [p.engine(o([-4.55, 0]), 0, { size: 1.3, main: true })],
    },
  ],
  nature: { seed: 97, ...QUIET_NATURE },
}
