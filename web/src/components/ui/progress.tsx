import { Progress as ProgressPrimitive } from 'radix-ui'
import type * as React from 'react'
import { cn } from '@/lib/utils'

function Progress({
  className,
  value = 0,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root>) {
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-ink/15', className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className="size-full origin-left scale-x-(--progress) rounded-full bg-moss motion-safe:transition-transform motion-safe:duration-1000 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ '--progress': (value ?? 0) / 100 } as React.CSSProperties}
      />
    </ProgressPrimitive.Root>
  )
}

export { Progress }
