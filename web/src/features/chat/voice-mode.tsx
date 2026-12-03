import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import type { Game } from '@/features/game/schemas'
import type { Era } from '@/features/world/schemas'
import { CharacterStage } from './character-stage'
import { useChat } from './chat-store'
import { ProposalCards } from './proposal-cards'
import { useVoiceCall } from './use-voice-call'
import type { Failure } from './voice-machine'

const FAILURE_TEXT: Record<Failure, string> = {
  permission: '마이크를 쓸 수 없어요. 브라우저에서 마이크를 허용하거나 문자로 이어가 주세요.',
  connection: '음성 연결이 끊겼어요. 다시 연결하거나 문자로 이어가 주세요.',
  unavailable: '지금은 음성 대화를 쓸 수 없어요. 문자로 이어가 주세요.',
  support: '지금은 활동 제안을 쉬고 있어요. 지원 안내를 먼저 확인해 주세요.',
}

type VoiceModeProps = { game: Game; era: Era; portrait: ReactNode; onText: () => void }

/** 같은 대화를 목소리로 이어간다. 시작을 누르기 전에는 마이크를 쓰지 않는다. */
export function VoiceMode({ game, era, portrait, onText }: VoiceModeProps) {
  const pending = useChat((s) => s.pending)
  const propose = useChat((s) => s.propose)
  const { state, level, start, stop, toggleMute } = useVoiceCall(propose)
  const { phase, failure, caption, preset, muted } = state

  if (phase === 'idle')
    return (
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 pt-2 pb-5">
        <p className="text-lg leading-snug">
          내 캐릭터와 목소리로 이야기해요. 시작을 누르면 마이크를 써도 되는지 물어봐요.
        </p>
        <p className="text-sm text-ink-soft">
          목소리는 저장하지 않아요. 나눈 말은 글로 바꿔 대화 기록에 남아요.
        </p>
        <Button block disabled={pending || game.support.hold} onClick={() => void start()}>
          <Icon name="mic" tone="paper" />
          음성 대화 시작
        </Button>
        {pending && <p className="text-sm text-ink-soft">문자 답을 기다리는 중이에요.</p>}
      </div>
    )

  if (phase === 'failed' && failure)
    return (
      <div className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-5">
        <p className="text-lg leading-snug" role="alert">
          {FAILURE_TEXT[failure]}
        </p>
        <Button block tilt={false} onClick={onText}>
          문자로 계속
        </Button>
        {(failure === 'permission' || failure === 'connection') && (
          <Button variant="secondary" block tilt={false} onClick={() => void start()}>
            다시 연결
          </Button>
        )}
      </div>
    )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 제안 카드와 긴 자막은 스크롤하고, 마이크와 통화 종료는 항상 보이게 둔다. */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pt-1 pb-3">
        <CharacterStage
          portrait={portrait}
          phase={phase}
          preset={preset}
          level={level}
          ground={era.palette.ground}
        />
        <p
          className="relative rounded-control px-4 py-3 text-center text-lg leading-snug surface-cut [--surface:var(--color-paper)]"
          aria-live="polite"
        >
          {caption
            ? `“${caption}”`
            : phase === 'connecting'
              ? '연결하고 있어요.'
              : '편하게 말씀하세요. 듣고 있어요.'}
        </p>
        <ProposalCards game={game} />
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-3 px-5 pt-2 pb-5">
        <Button
          variant="secondary"
          size="compact"
          tilt={false}
          aria-pressed={muted}
          disabled={phase === 'connecting'}
          onClick={toggleMute}
        >
          <Icon name="mic" tone={muted ? 'muted' : 'forest'} />
          {muted ? '마이크 켜기' : '마이크 끄기'}
        </Button>
        <Button
          variant="danger"
          size="compact"
          tilt={false}
          onClick={() => {
            stop()
            onText()
          }}
        >
          통화 종료
        </Button>
      </div>
    </div>
  )
}
