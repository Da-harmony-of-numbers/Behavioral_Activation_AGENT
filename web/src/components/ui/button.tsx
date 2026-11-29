import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import type * as React from 'react'
import { cn } from '@/lib/utils'

const key = 'surface-cut pressable'

const buttonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-2 rounded-control outline-none select-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-3 focus-visible:ring-offset-parchment disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-6",
  {
    variants: {
      variant: {
        primary: cn(
          key,
          'text-parchment [--surface-depth:var(--color-moss-deep)] [--surface:var(--color-moss)] hover:not-disabled:[--surface:var(--color-moss-hover)]',
        ),
        secondary: cn(
          key,
          'text-ink [--surface-depth:var(--color-parchment-edge)] [--surface:var(--color-parchment-deep)] hover:not-disabled:[--surface:var(--color-parchment-hover)]',
        ),
        danger: cn(
          key,
          'text-parchment [--surface-depth:var(--color-clay-deep)] [--surface:var(--color-clay)] hover:not-disabled:[--surface:var(--color-clay-hover)]',
        ),
        ghost:
          'text-ink-soft underline-offset-4 hover:not-disabled:text-ink hover:not-disabled:underline',
        hud: 'text-parchment underline-offset-4 hover:not-disabled:underline focus-visible:ring-glow focus-visible:ring-offset-forest',
      },
      size: {
        default: 'min-h-13 px-5 py-2 text-xl leading-tight',
        compact: 'min-h-11 px-4 py-1.5 text-lg leading-tight',
        icon: 'size-11',
      },
      block: { true: 'w-full', false: '' },
      /** 나란한 버튼이 서로 다른 쪽으로 기운다. 지원·안전 화면에서는 false로 둔다. */
      tilt: { true: '', false: '' },
    },
    compoundVariants: [
      // 넓은 버튼은 조금만 돌려도 크게 기울어 보인다.
      { tilt: true, block: true, class: 'odd:-rotate-[0.3deg] even:rotate-[0.3deg]' },
      { tilt: true, block: false, class: 'odd:-rotate-[0.8deg] even:rotate-[0.7deg]' },
    ],
    defaultVariants: { variant: 'primary', size: 'default', block: false, tilt: true },
  },
)

function Button({
  className,
  variant = 'primary',
  size = 'default',
  block,
  tilt,
  asChild = false,
  type,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button'
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      type={asChild ? type : (type ?? 'button')}
      className={cn(buttonVariants({ variant, size, block, tilt }), className)}
      {...props}
    />
  )
}

export { Button, buttonVariants }
