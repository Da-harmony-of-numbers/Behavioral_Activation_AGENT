import { Link } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { cardSlot } from '@/components/game/screen-frame'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import type { Game } from '@/features/game/schemas'
import type { Era } from '@/features/world/schemas'
import { cn } from '@/lib/utils'
import { useChat } from './chat-store'
import { type ChatMode, chatModeSchema } from './schemas'
import { CharacterFace, TextMode } from './text-mode'
import { VoiceMode } from './voice-mode'

type TalkSheetProps = { game: Game; era: Era; portrait: ReactNode; onClose: () => void }

/**
 * 하단 가운데 '대화'로 여는 내 캐릭터와의 대화. 문자와 음성이 같은 대화 기록을 쓴다.
 * 세계와 탭 바를 보면서 대화할 수 있게 모달로 막지 않는다.
 */
export function TalkSheet({ game, era, portrait, onClose }: TalkSheetProps) {
  const [mode, setMode] = useState<ChatMode>('text')
  const pending = useChat((s) => s.pending)
  const hold = game.support.hold
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className={cn(cardSlot, 'h-[min(46rem,calc(100%-2rem))]')}
        onCloseAutoFocus={(event) => {
          // 닫으면 대화 버튼으로 포커스를 돌려준다.
          event.preventDefault()
          document
            .querySelector<HTMLElement>('nav a[href="/talk"]')
            ?.focus({ preventScroll: true })
        }}
      >
        <header className="flex items-center gap-3 px-5 pt-5 pr-16 pb-3">
          <CharacterFace
            portrait={portrait}
            className="size-14 shadow-[0_0_0_2px_var(--color-paper)]"
          />
          <div className="min-w-0">
            <SheetTitle className="text-2xl leading-tight">내 캐릭터</SheetTitle>
            <SheetDescription className="text-sm text-ink-soft">
              오늘 해 보고 싶은 일을 이야기해요.
            </SheetDescription>
          </div>
        </header>
        <div className="px-5 pb-3">
          <RadioGroup
            orientation="horizontal"
            aria-label="대화 방식"
            value={mode}
            onValueChange={(value) => setMode(chatModeSchema.parse(value))}
          >
            <RadioItem value="text">문자</RadioItem>
            <RadioItem value="voice" disabled={pending || hold}>
              음성
            </RadioItem>
          </RadioGroup>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          {hold ? (
            <Resting />
          ) : mode === 'text' ? (
            <TextMode portrait={portrait} game={game} />
          ) : (
            <VoiceMode
              portrait={portrait}
              game={game}
              era={era}
              onText={() => setMode('text')}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** 활동 제안을 쉬는 동안에는 대화로도 행동을 제안하지 않는다. */
function Resting() {
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-5">
      <p className="text-lg leading-snug">
        지금은 활동 제안을 쉬고 있어요. 혼자 견디지 않아도 돼요. 자살예방상담전화 109는 24시간
        받아요.
      </p>
      <Button variant="secondary" block tilt={false} asChild>
        <Link to="/support">
          <Icon name="help" tone="ember" />
          도움 보기
        </Link>
      </Button>
    </div>
  )
}
