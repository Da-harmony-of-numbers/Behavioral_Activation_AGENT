import { motion, useIsPresent } from 'motion/react'
import { Dialog as SheetPrimitive } from 'radix-ui'
import type * as React from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { paperCard } from '@/lib/motion'
import { cn } from '@/lib/utils'

function Sheet(props: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" modal={false} {...props} />
}

type SheetContentProps = Pick<
  React.ComponentProps<typeof SheetPrimitive.Content>,
  'className' | 'children' | 'onCloseAutoFocus'
>

/**
 * 아래에서 올라오는 종이 패널. 뒤의 세계와 탭 바를 계속 쓸 수 있게 모달로 막지 않는다.
 * 포커스 이동과 Esc로 닫기는 Radix가, 나타나고 사라지는 움직임은 바깥의 AnimatePresence가 맡는다.
 */
function SheetContent({ className, children, ...props }: SheetContentProps) {
  const present = useIsPresent()
  return (
    <SheetPrimitive.Content
      asChild
      forceMount
      onInteractOutside={(event) => event.preventDefault()}
      {...props}
    >
      <motion.div
        data-slot="sheet-content"
        // 사라지는 중인 종이는 누르거나 포커스할 수 없다.
        inert={!present}
        variants={paperCard}
        initial="hidden"
        animate="shown"
        exit="gone"
        className={cn(
          'surface-torn relative flex flex-col rounded-panel text-ink outline-none [--surface-depth:var(--color-parchment-edge)] [--surface-edge:var(--color-paper)] [--surface:var(--color-parchment)]',
          className,
        )}
      >
        {children}
        <SheetPrimitive.Close data-slot="sheet-close" asChild>
          <Button variant="ghost" size="icon" className="absolute top-3 right-3">
            <Icon name="close" tone="muted" />
            <span className="sr-only">닫기</span>
          </Button>
        </SheetPrimitive.Close>
      </motion.div>
    </SheetPrimitive.Content>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn('flex flex-col gap-1 px-5 pt-5 pr-16 pb-3', className)}
      {...props}
    />
  )
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn('text-2xl text-ink', className)}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-base text-ink-soft', className)}
      {...props}
    />
  )
}

export { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle }
