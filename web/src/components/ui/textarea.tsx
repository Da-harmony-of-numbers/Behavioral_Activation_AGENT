import type * as React from 'react'
import { fieldStyles } from '@/components/ui/input'
import { cn } from '@/lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldStyles, 'field-sizing-content min-h-24 resize-none py-3', className)}
      {...props}
    />
  )
}

export { Textarea }
