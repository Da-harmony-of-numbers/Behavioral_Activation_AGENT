import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'
import { cn } from '@/lib/utils'

const panelVariants = cva('relative rounded-panel', {
  variants: {
    tone: {
      paper:
        'surface-plain text-ink [--surface-depth:var(--color-parchment-edge)] [--surface-edge:var(--color-paper)] [--surface:var(--color-parchment)]',
      hud: 'surface-plain text-parchment [--surface-depth:var(--color-forest-deep)] [--surface-edge:var(--color-forest-soft)] [--surface:var(--color-forest)]',
      glass: 'surface-glass text-ink',
      torn: 'surface-torn text-ink [--surface-depth:var(--color-parchment-edge)] [--surface-edge:var(--color-paper)] [--surface:var(--color-parchment)]',
      inset:
        'surface-cut text-ink [--surface-depth:transparent] [--surface-lift:0px] [--surface:var(--color-parchment-deep)]',
    },
    padding: { none: '', compact: 'px-4 py-3', default: 'p-5' },
  },
  defaultVariants: { tone: 'paper', padding: 'default' },
})

/**
 * 게임 화면에서 쓰는 판.
 * glass는 세계 위의 작은 정보, paper는 탭 바처럼 고정된 판, torn은 찢은 종이 카드,
 * inset은 종이 안쪽 조각, hud는 어두운 배경이 꼭 필요할 때 쓴다.
 * torn은 가장자리가 잘리지 않게 overflow를 이 안의 다른 요소에 준다.
 */
export function Panel({
  className,
  tone,
  padding,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof panelVariants>) {
  return (
    <div
      data-slot="panel"
      className={cn(panelVariants({ tone, padding }), className)}
      {...props}
    />
  )
}
