import type * as React from 'react'
import { cardSlot } from '@/components/game/screen-frame'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

type GameSheetProps = {
  title: string
  description: string
  onClose: () => void
  children: React.ReactNode
}

/** HUD와 탭 바 사이에 여는 화면. ScreenFrame의 가운데 칸에서 AnimatePresence로 감싸 쓴다. */
export function GameSheet({ title, description, onClose, children }: GameSheetProps) {
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className={cardSlot}
        onCloseAutoFocus={(event) => {
          // 다음 종이가 이미 포커스를 받았다면 빼앗지 않고, 아니면 현재 탭으로 돌려준다.
          event.preventDefault()
          if (document.activeElement !== document.body) return
          document
            .querySelector<HTMLElement>('nav [aria-current="page"]')
            ?.focus({ preventScroll: true })
        }}
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div
          data-slot="card-scroll"
          className="stagger-in flex flex-col gap-4 overflow-y-auto overscroll-contain px-5 pt-1 pb-6"
        >
          {children}
        </div>
      </SheetContent>
    </Sheet>
  )
}
