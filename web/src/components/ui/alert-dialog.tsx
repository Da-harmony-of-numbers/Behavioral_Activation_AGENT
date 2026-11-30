import { AlertDialog as AlertDialogPrimitive } from 'radix-ui'
import type * as React from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

function AlertDialog(props: React.ComponentProps<typeof AlertDialogPrimitive.Root>) {
  return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />
}

function AlertDialogTrigger(props: React.ComponentProps<typeof AlertDialogPrimitive.Trigger>) {
  return <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props} />
}

function AlertDialogContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Content>) {
  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Overlay
        data-slot="alert-dialog-overlay"
        className="fixed inset-0 z-50 bg-forest/55 motion-safe:duration-300 motion-safe:data-open:animate-in motion-safe:data-open:fade-in-0 motion-safe:data-closed:animate-out motion-safe:data-closed:fade-out-0"
      />
      <AlertDialogPrimitive.Content
        data-slot="alert-dialog-content"
        className={cn(
          'fixed top-1/2 left-1/2 z-50 surface-torn w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-panel text-ink outline-none [--surface-depth:var(--color-parchment-edge)] [--surface-edge:var(--color-paper)] [--surface:var(--color-parchment)] motion-safe:data-open:animate-in motion-safe:data-open:fade-in-0 motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1.3,0.36,1)] motion-safe:data-open:slide-in-from-bottom-6 motion-safe:data-open:zoom-in-95 motion-safe:data-closed:animate-out motion-safe:data-closed:fade-out-0 motion-safe:data-closed:zoom-out-95',
          className,
        )}
        {...props}
      >
        {/* 찢어진 가장자리가 잘리지 않게 안쪽에서 스크롤한다. */}
        <div className="grid max-h-[84dvh] gap-5 overflow-y-auto p-6">{children}</div>
      </AlertDialogPrimitive.Content>
    </AlertDialogPrimitive.Portal>
  )
}

function AlertDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      className={cn('text-xl', className)}
      {...props}
    />
  )
}

function AlertDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn('text-base text-ink-soft', className)}
      {...props}
    />
  )
}

type ActionProps = Pick<
  React.ComponentProps<typeof Button>,
  'variant' | 'size' | 'block' | 'tilt'
>

function AlertDialogAction({
  variant,
  size,
  block = true,
  tilt,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Action> & ActionProps) {
  return (
    <Button variant={variant} size={size} block={block} tilt={tilt} asChild>
      <AlertDialogPrimitive.Action data-slot="alert-dialog-action" {...props} />
    </Button>
  )
}

function AlertDialogCancel({
  variant = 'secondary',
  size,
  block = true,
  tilt,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Cancel> & ActionProps) {
  return (
    <Button variant={variant} size={size} block={block} tilt={tilt} asChild>
      <AlertDialogPrimitive.Cancel data-slot="alert-dialog-cancel" {...props} />
    </Button>
  )
}

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
}
