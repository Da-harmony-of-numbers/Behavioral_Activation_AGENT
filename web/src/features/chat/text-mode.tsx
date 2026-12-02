import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { AnimatePresence, motion } from 'motion/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Panel } from '@/components/game/panel'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Textarea } from '@/components/ui/textarea'
import { gameQuery } from '@/features/game/game-query'
import type { ChatMessage, Game } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'
import { gentle } from '@/lib/motion'
import { localDay } from '@/lib/time'
import { sendChat } from './chat.functions'
import { useChat } from './chat-store'
import { ProposalCards } from './proposal-cards'
import { cn } from '@/lib/utils'

const FIRST_REPLIES = ['요즘 해 보고 싶은 일이 있어', '오늘 할 작은 일을 골라 줘']
const NEXT_REPLIES = ['같이 정해 줘', '내가 써 볼게']

/** 캐릭터의 답은 왼쪽에 얼굴과 함께, 내 말은 오른쪽에 둔다. 음성으로 나눈 말도 여기에 남는다. */
export function TextMode({ game, portrait }: { game: Game; portrait: ReactNode }) {
  const queryClient = useQueryClient()
  const draft = useChat((s) => s.draft)
  const setDraft = useChat((s) => s.setDraft)
  const setPending = useChat((s) => s.setPending)
  const send = useCommand(useServerFn(sendChat))
  const [said, setSaid] = useState<string | null>(null)
  const [unanswered, setUnanswered] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const { conversation } = game

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [conversation.length, said])

  async function submit(text: string) {
    const words = text.trim()
    if (!words || send.pending) return
    const before = conversation.length
    setSaid(words)
    setDraft('')
    setUnanswered(false)
    setPending(true)
    const ok = await send.run({ day: localDay(game.timezone), text: words })
    setPending(false)
    setSaid(null)
    const after = queryClient.getQueryData<Game | null>(gameQuery.queryKey)?.conversation.length
    // 상태 확인이 먼저 필요하면 답이 오지 않는다. 쓴 글은 그대로 돌려준다.
    if (!ok || after === before) {
      setDraft(words)
      setUnanswered(ok)
    }
  }

  const replies = conversation.length ? NEXT_REPLIES : FIRST_REPLIES
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 py-2">
        {!conversation.length && !said && (
          <CharacterSay
            portrait={portrait}
            text="요즘 해 보고 싶었던 일이 있어요? 작게 시작할 방법을 같이 찾아봐요."
          />
        )}
        <AnimatePresence initial={false}>
          {conversation.map((message) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={gentle}
            >
              <Message portrait={portrait} message={message} />
            </motion.div>
          ))}
          {said && (
            <motion.div
              key="said"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <UserSay text={said} />
            </motion.div>
          )}
          {said && (
            <motion.div key="thinking" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <Thinking portrait={portrait} />
            </motion.div>
          )}
        </AnimatePresence>
        {unanswered && (
          <Panel tone="inset" className="flex flex-col gap-3">
            <p className="text-lg leading-snug">
              대화를 이어가려면 오늘 화면에서 상태 확인을 먼저 마쳐 주세요. 쓴 글은 그대로 남겨
              둘게요.
            </p>
            <Button variant="secondary" size="compact" asChild>
              <Link to="/today">오늘로 가기</Link>
            </Button>
          </Panel>
        )}
        <ProposalCards game={game} />
        <div ref={end} />
      </div>
      <form
        className="flex flex-col gap-3 px-5 pt-3 pb-5"
        onSubmit={(event) => {
          event.preventDefault()
          void submit(draft)
        }}
      >
        {!said && (
          <div className="flex flex-wrap gap-2" aria-label="빠른 답">
            {replies.map((reply) => (
              <Button
                key={reply}
                type="button"
                variant="secondary"
                size="compact"
                onClick={() => void submit(reply)}
              >
                {reply}
              </Button>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <Textarea
            aria-label="내 캐릭터에게 보낼 말"
            placeholder="하고 싶은 말을 적어 주세요"
            maxLength={500}
            rows={1}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                void submit(draft)
              }
            }}
            className="min-h-13 flex-1 py-2.5"
          />
          <Button
            type="submit"
            size="icon"
            className="size-13"
            aria-label="보내기"
            disabled={!draft.trim() || send.pending}
          >
            <Icon name="send" tone="paper" />
          </Button>
        </div>
      </form>
    </>
  )
}

function Message({ message, portrait }: { message: ChatMessage; portrait: ReactNode }) {
  if (message.from === 'user') return <UserSay text={message.text} />
  return (
    <CharacterSay portrait={portrait} text={message.text} interrupted={message.interrupted} />
  )
}

export function CharacterFace({
  className,
  portrait,
}: {
  className?: string
  portrait: ReactNode
}) {
  return (
    <span
      className={cn(
        'relative block shrink-0 overflow-hidden rounded-full bg-parchment-deep',
        className,
      )}
    >
      {portrait}
    </span>
  )
}

function CharacterSay({
  text,
  interrupted = false,
  portrait,
}: {
  text: string
  interrupted?: boolean
  portrait: ReactNode
}) {
  return (
    <div className="flex items-end gap-2">
      <CharacterFace portrait={portrait} className="size-10" />
      <p className="relative max-w-[85%] rounded-control px-4 py-2.5 text-lg leading-snug surface-cut [--surface:var(--color-paper)]">
        {interrupted ? <span className="text-ink-soft">말하다 멈췄어요</span> : text}
      </p>
    </div>
  )
}

function UserSay({ text }: { text: string }) {
  return (
    <p className="relative ml-auto max-w-[85%] rounded-control px-4 py-2.5 text-lg leading-snug surface-cut [--surface:color-mix(in_oklab,var(--color-leaf)_30%,var(--color-paper))]">
      {text}
    </p>
  )
}

function Thinking({ portrait }: { portrait: ReactNode }) {
  return (
    <div className="flex items-end gap-2" aria-label="답을 쓰고 있어요">
      <CharacterFace portrait={portrait} className="size-10" />
      <span className="relative flex gap-1.5 rounded-control px-4 py-4 surface-cut [--surface:var(--color-paper)]">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="size-2 rounded-full bg-ink-soft"
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 0.8, repeat: Number.POSITIVE_INFINITY, delay: i * 0.14 }}
          />
        ))}
      </span>
    </div>
  )
}
