import type { Transition, Variants } from 'motion/react'

/**
 * 화면 전체가 함께 쓰는 움직임. 컴포넌트마다 시간을 따로 정하지 않는다.
 * 종이 윤곽을 다시 그리지 않도록 위치·회전·크기 비율·투명도만 움직인다.
 */
export const spring: Transition = { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 }
export const gentle: Transition = { type: 'spring', stiffness: 230, damping: 26 }

/** 종이 카드를 한 장씩 내려놓고 치우는 움직임 */
export const paperCard: Variants = {
  hidden: { opacity: 0, y: 56, rotate: -1.4, scale: 0.96 },
  shown: { opacity: 1, y: 0, rotate: 0, scale: 1, transition: gentle },
  gone: {
    opacity: 0,
    y: 40,
    rotate: 1.2,
    scale: 0.97,
    transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
  },
}

/** 단계를 앞뒤로 넘기는 움직임. 1은 다음, -1은 이전이다. */
export const stepSlide: Variants = {
  hidden: (direction: number) => ({ opacity: 0, x: direction * 36 }),
  shown: { opacity: 1, x: 0, transition: gentle },
  gone: (direction: number) => ({
    opacity: 0,
    x: direction * -28,
    transition: { duration: 0.14 },
  }),
}
