import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { Panel } from '@/components/game/panel'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { gameQuery } from '@/features/game/game-query'
import { askForQuest } from '@/features/game/game.functions'
import type { Game } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'
import { localDay } from '@/lib/time'
import { useChat } from './chat-store'

/**
 * 캐릭터가 대화 중에 띄운 행동. 말로는 정해지지 않고, 저장을 눌러야 오늘의 행동 흐름이 시작된다.
 * 활동 제안을 쉬는 동안에는 보이지 않는다.
 */
export function ProposalCards({ game }: { game: Game }) {
  const proposals = useChat((s) => s.proposals)
  const dismiss = useChat((s) => s.dismiss)
  const ask = useCommand(useServerFn(askForQuest))
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { player, stage } = game
  const day = localDay(game.timezone)
  const reserved =
    (stage.kind === 'active' && stage.quest.day === day) ||
    (stage.kind === 'idle' && stage.reviewDay === day)
  const pendingPlan = !['active', 'idle'].includes(stage.kind)
  if (!proposals.length || game.support.hold) return null
  return (
    <div className="flex flex-col gap-3">
      {proposals.map((proposal) => (
        <Panel key={proposal.id} tone="inset" className="flex flex-col gap-3">
          <p className="flex items-center gap-2 text-sm text-moss-deep">
            <Icon name="spark" className="size-5" />내 캐릭터의 제안 · 약 {proposal.minutes}분
          </p>
          <p className="text-xl leading-snug">{proposal.title}</p>
          {(reserved || pendingPlan) && (
            <p className="text-base text-ink-soft">
              {reserved
                ? '오늘은 이미 정한 행동이 있어요.'
                : '먼저 오늘 화면에서 이어가던 계획을 확인해 주세요.'}
            </p>
          )}
          <div className="grid grid-cols-[1fr_auto] gap-3">
            {reserved || pendingPlan ? (
              <Button size="compact" variant="secondary" asChild>
                <Link to="/today">오늘의 계획 보기</Link>
              </Button>
            ) : (
              <Button
                size="compact"
                disabled={!player || ask.pending}
                onClick={async () => {
                  if (!player) return
                  const { area, value, preference, routine } = player
                  const saved = await ask.run({
                    area,
                    value,
                    preference,
                    routine,
                    day,
                    energy: 'regular',
                    mode: 'direct',
                    scene: '',
                    action: proposal.title,
                  })
                  if (!saved) return
                  if (
                    queryClient.getQueryData<Game>(gameQuery.queryKey)?.stage.kind ===
                    'proposal'
                  )
                    dismiss(proposal.id)
                  await navigate({ to: '/today' })
                }}
              >
                <Icon name="done" tone="paper" />
                오늘의 행동으로 저장
              </Button>
            )}
            <Button variant="ghost" size="compact" onClick={() => dismiss(proposal.id)}>
              닫기
            </Button>
          </div>
        </Panel>
      ))}
    </div>
  )
}
