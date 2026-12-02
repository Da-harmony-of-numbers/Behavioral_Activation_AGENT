import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * 직접 그린 32×32 아이콘. main과 accent에만 모양을 넣으므로 색이 두 가지를 넘지 않는다.
 * 빛은 왼쪽 위에서 온다. 도형은 변을 맞대어 틈이 없게 그린다.
 */
const icons = {
  /** 떠 있는 땅 */
  world: { accent: 'M16 4 30 11 16 18 2 11Z', main: 'M2 11 16 18 30 11V17L16 29 2 17Z' },
  /** 오늘의 깃발 */
  today: { main: 'M6 2H11V26H15V30H2V26H6Z', accent: 'M11 4H29L24 11 29 18H11Z' },
  /** 새싹 */
  growth: {
    accent: 'M16 18 4 15 2 4 13 7Z',
    main: 'M16 18 19 8 30 3 28 14ZM14 17.5 16 18 18 17.5V24H25L29 30H3L7 24H14Z',
  },
  /** 펼친 책 */
  records: { accent: 'M2 6 16 10V28L2 24Z', main: 'M16 10 30 6V24L16 28Z' },
  /** 하트: 도움 */
  help: { accent: 'M16 29 2 15V8L8 3 16 9Z', main: 'M16 9 24 3 30 8V15L16 29Z' },
  close: {
    accent: 'M7 3 16 12 25 3 29 7 20 16H12L3 7Z',
    main: 'M12 16H20L29 25 25 29 16 20 7 29 3 25Z',
  },
  next: { accent: 'M2 11H16V3L30 16H2Z', main: 'M2 16H30L16 29V21H2Z' },
  back: { accent: 'M30 11H16V3L2 16H30Z', main: 'M30 16H2L16 29V21H30Z' },
  /** 완료 방패 */
  done: {
    main: 'M16 2 29 7V17L16 30 3 17V7ZM8 15 14 21 25 10 22 7 14 15 11 12Z',
    accent: 'M8 15 14 21 25 10 22 7 14 15 11 12Z',
  },
  /** 에이전트의 제안 */
  spark: { accent: 'M16 2V30L12 20 2 16 12 12Z', main: 'M16 2 20 12 30 16 20 20 16 30Z' },
  /** 입을 동그랗게 벌린 얼굴: 대화 */
  talk: {
    main: 'M10 3H22L29 10V22L22 29H10L3 22V10Z',
    accent: 'M9 11H14V15H9ZM18 11H23V15H18ZM13 19H19L18 24H14Z',
  },
  /** 마이크 */
  mic: {
    main: 'M13 2H19L21 4V17L19 19H13L11 17V4Z',
    accent: 'M6 13H10V16L13 19H19L22 16V13H26V17L20 23H18V26H23V30H9V26H14V23H12L6 17Z',
  },
  /** 종이비행기: 보내기 */
  send: { main: 'M2 15 30 3 14 19Z', accent: 'M14 19 30 3 20 29Z' },
  /** 직접 쓰기 */
  write: { main: 'M22 2 30 10 13 27 5 19Z', accent: 'M5 19 13 27 2 30Z' },
  /** 다음 시대로 가는 문 */
  gate: {
    main: 'M3 30V13L10 3H22L29 13V30H23V15L19 9H13L9 15V30Z',
    accent: 'M9 30V15L13 9H19L23 15V30Z',
  },
  /** 석기: 모닥불 */
  eraStone: {
    accent: 'M17 2 24 13 21 22H11L8 14 12 8 14 12Z',
    main: 'M11 22H21L30 26V30H2V26Z',
  },
  /** 농경: 이삭 */
  eraFarming: {
    accent: 'M16 2 21 8 16 14 11 8ZM16 14V23L6 17V9Z',
    main: 'M16 14 26 9V17L16 23ZM14 22 16 23 18 22V30H14Z',
  },
  /** 중세: 성탑 */
  eraMedieval: {
    accent: 'M5 4H11V9H14V4H16V30H8V15H5Z',
    main: 'M16 4H18V9H21V4H27V15H24V30H16Z',
  },
  /** 산업: 공장과 굴뚝 */
  eraIndustrial: { main: 'M2 30V18L12 11V18L22 11V30Z', accent: 'M22 3H28L30 30H22Z' },
  /** 현대: 집 */
  eraModern: {
    main: 'M5 15H27V30H20V20H12V30H5Z',
    accent: 'M16 3 30 15H2ZM12 20H20V30H12Z',
  },
  /** 정보: 노트북 */
  eraInformation: { accent: 'M5 4H27V20H5Z', main: 'M5 20H27L30 27H2Z' },
  /** 원자: 냉각탑과 수증기 */
  eraAtomic: {
    main: 'M9 10H23L21 18 24 30H8L11 18Z',
    accent: 'M9 10 12 4 16 7 20 3 23 10Z',
  },
  /** 우주: 로켓 */
  eraSpace: {
    accent: 'M16 2V23H10V11ZM22 15 28 24V28L22 23Z',
    main: 'M16 2 22 11V23H16ZM10 15V23L4 28V24ZM12 23H20L16 30Z',
  },
  /** 궤도 정거장: 몸체와 양쪽 태양 전지판 */
  eraOrbit: {
    accent: 'M2 9H10V23H2ZM22 9H30V23H22Z',
    main: 'M10 13H22V19H10ZM15 4H17V13H15Z',
  },
  /** 태양계 끝: 띠를 두른 바깥 행성 */
  eraSolar: {
    main: 'M11 3H21L29 11V14H3V11ZM3 18H29V21L21 29H11L3 21Z',
    accent: 'M3 14H29V18H3Z',
  },
  /** 별 사이 항해: 네 갈래로 빛나는 별 */
  eraStars: {
    main: 'M16 2V30L13 19 2 16 13 13Z',
    accent: 'M16 2 19 13 30 16 19 19 16 30Z',
  },
  /** 우주 끝을 향해: 위로 나아가는 우주선과 꼬리 불빛 */
  eraEdge: {
    main: 'M4 24 16 2 28 24 16 18Z',
    accent: 'M4 24 16 18 28 24 16 30Z',
  },
  /** 우리은하: 밝은 중심에서 두 갈래로 휘어 나가는 팔 */
  eraGalaxy: {
    main: 'M16 3 24 7 20 12 16 12 12 16 7 11ZM16 29 8 25 12 20 16 20 20 16 25 21Z',
    accent: 'M16 12 20 12 20 16 16 20 12 20 12 16Z',
  },
  /** 마을 사람들: 나란히 선 두 사람 */
  people: {
    main: 'M8 4H16V12H8ZM4 14H20V28H4Z',
    accent: 'M21 7H28V14H21ZM20 16H30V28H20Z',
  },
  /** 세상의 끝: 지평선 위로 솟은 빛의 결정 */
  eraEnd: {
    main: 'M2 22H30L26 28H6Z',
    accent: 'M16 4 22 22H10Z',
  },
} satisfies Record<string, { main: string; accent: string }>

export type IconName = keyof typeof icons
export const iconNames = Object.keys(icons) as IconName[]

const iconVariants = cva('size-6 shrink-0', {
  variants: {
    tone: {
      forest: '[--icon-accent:var(--color-leaf)] [--icon-main:var(--color-moss-deep)]',
      paper: '[--icon-accent:var(--color-parchment)] [--icon-main:var(--color-leaf)]',
      ember: '[--icon-accent:var(--color-glow)] [--icon-main:var(--color-clay)]',
      muted: '[--icon-accent:var(--color-parchment-edge)] [--icon-main:var(--color-ink-soft)]',
    },
  },
  defaultVariants: { tone: 'forest' },
})

type IconProps = Omit<React.ComponentProps<'svg'>, 'name' | 'children'> &
  VariantProps<typeof iconVariants> & { name: IconName }

/** 뜻은 옆의 글자나 버튼 이름으로 전달하므로 스크린 리더에서는 숨긴다. */
export function Icon({ name, tone, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      data-slot="icon"
      className={cn(iconVariants({ tone }), className)}
      {...props}
    >
      <path className="fill-(--icon-main)" fillRule="evenodd" d={icons[name].main} />
      <path className="fill-(--icon-accent)" d={icons[name].accent} />
    </svg>
  )
}
