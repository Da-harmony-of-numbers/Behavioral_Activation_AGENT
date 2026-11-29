import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import type * as React from 'react'
import { cn } from '@/lib/utils'

type CheckGroupProps = Omit<
  Extract<React.ComponentProps<typeof ToggleGroupPrimitive.Root>, { type: 'multiple' }>,
  'type'
>

/** 여러 개를 선택한다. 버튼을 항상 띄워서 하나씩 따로 고를 수 있음을 보여준다. */
function CheckGroup({ className, ...props }: CheckGroupProps) {
  return (
    <ToggleGroupPrimitive.Root
      type="multiple"
      data-slot="check-group"
      className={cn('flex w-full flex-wrap gap-2.5', className)}
      {...props}
    />
  )
}

function CheckItem({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="check-item"
      className={cn(
        'surface-cut pressable relative min-h-11 rounded-control px-4 py-1.5 text-lg leading-tight text-ink outline-none [--surface-depth:var(--color-parchment-edge)] [--surface:var(--color-paper)] hover:[--surface:var(--color-parchment-deep)] focus-visible:ring-3 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55 data-[state=on]:text-parchment data-[state=on]:[--surface-depth:var(--color-moss-deep)] data-[state=on]:[--surface:var(--color-moss)] odd:-rotate-[0.8deg] even:rotate-[0.7deg]',
        className,
      )}
      {...props}
    />
  )
}

export { CheckGroup, CheckItem }
