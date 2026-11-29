import type * as React from 'react'
import { cn } from '@/lib/utils'

const fieldStyles =
  'w-full min-w-0 rounded-control border-2 border-input bg-white/60 px-4 text-base text-ink shadow-well outline-none transition-colors placeholder:text-ink-soft/80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-destructive aria-invalid:ring-destructive/25'

function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return <input data-slot="input" className={cn(fieldStyles, 'h-12', className)} {...props} />
}

export { fieldStyles, Input }
