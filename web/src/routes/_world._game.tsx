import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, redirect, useLocation, useRouter } from '@tanstack/react-router'
import { AnimatePresence } from 'motion/react'
import { useEffect } from 'react'
import { GameSheet } from '@/components/game/game-sheet'
import { Panel } from '@/components/game/panel'
import { ScreenFrame } from '@/components/game/screen-frame'
import { TabBar } from '@/components/game/tab-bar'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { DevReset } from '@/features/game/dev-reset'
import { gameQuery } from '@/features/game/game-query'
import type { Game } from '@/features/game/schemas'
import { GrowthPanel } from '@/features/growth/growth-panel'
import { AREAS } from '@/features/onboarding/areas'
import { QuestBar } from '@/features/quest/quest-bar'
import { QuestStage } from '@/features/quest/quest-stage'
import { RecordsList } from '@/features/records/records-list'
import { HelpButton } from '@/features/support/help-button'
import { SupportCard } from '@/features/support/support-card'
import { useSupportStore } from '@/features/support/support-store'
import { EraBadge } from '@/features/world/era-badge'
import { eraProgress } from '@/features/world/progress'

export const Route = createFileRoute('/_world/_game')({
  loader: async ({ context }) => {
    const game = await context.queryClient.ensureQueryData(gameQuery)
    if (!game?.player) throw redirect({ to: game?.support.hold ? '/support' : '/start' })
  },
  component: GamePage,
  errorComponent: GameError,
})

function GamePage() {
  const { data: game } = useSuspenseQuery(gameQuery)
  const navigate = Route.useNavigate()
  const player = game?.player
  // 세션이 만료되면 다시 조회한 값이 비므로 시작 화면으로 보낸다.
  useEffect(() => {
    if (!player) void navigate({ to: '/start' })
  }, [player, navigate])
  return game && player ? <GameScreen game={{ ...game, player }} /> : null
}

type PlayedGame = Game & { player: NonNullable<Game['player']> }

/**
 * 시트를 자식 라우트가 아니라 여기서 그려서, 닫을 때와 다른 시트로 바꿀 때도
 * 사라지는 움직임을 보여준다. 자식 라우트는 주소만 담당한다.
 */
function GameScreen({ game }: { game: PlayedGame }) {
  const navigate = Route.useNavigate()
  const path = useLocation({ select: (location) => location.pathname })
  const { world, stage, support } = game
  const { era, unlocked } = eraProgress(world)
  const close = () => void navigate({ to: '/' })

  // 지원 모드가 새로 시작되면 지원 화면부터 보여준다. 닫은 뒤에는 카드로 계속 안내한다.
  const shownEpoch = useSupportStore((state) => state.shownEpoch)
  useEffect(() => {
    if (support.hold && shownEpoch !== support.epoch) void navigate({ to: '/support' })
  }, [support.hold, support.epoch, shownEpoch, navigate])

  return (
    <ScreenFrame
      top={
        <div className="flex items-center justify-between gap-3">
          <EraBadge world={world} />
          <HelpButton />
        </div>
      }
      bottom={<TabBar />}
    >
      <AnimatePresence initial={false}>
        {path === '/today' ? (
          // 단계가 바뀌면 새 종이로 바꾼다.
          <GameSheet
            key={`today-${support.hold ? 'hold' : stageKey(stage)}`}
            title="오늘의 실천"
            description={game.player.value}
            onClose={close}
          >
            {support.hold ? (
              <Resting />
            ) : (
              <QuestStage game={game} sceneQuestion={AREAS[game.player.area].scene} />
            )}
          </GameSheet>
        ) : path === '/growth' ? (
          <GameSheet
            key="growth"
            title={`${era.name}의 성장`}
            description={
              world.journeyDay > 0
                ? `여정을 시작한 지 ${world.journeyDay}일째예요. 쉬어도 세계는 그대로 있어요.`
                : '쉬어도 지금까지 만든 세계는 그대로 있어요.'
            }
            onClose={close}
          >
            <GrowthPanel
              world={support.hold ? { ...world, departureReady: false } : world}
              built={era.upgrades.slice(0, unlocked).map((upgrade) => upgrade.name)}
            />
            <DevReset />
          </GameSheet>
        ) : path === '/records' ? (
          <GameSheet
            key="records"
            title="실천 기록"
            description="최근에 한 행동부터 보여줘요."
            onClose={close}
          >
            <RecordsList records={game.records} today={game.today} />
          </GameSheet>
        ) : support.hold ? (
          <SupportCard key="support" />
        ) : (
          <QuestBar key="quest" stage={stage} />
        )}
      </AnimatePresence>
    </ScreenFrame>
  )
}

function stageKey(stage: Game['stage']) {
  if ('interruptId' in stage) return `${stage.kind}-${stage.interruptId}`
  if (stage.kind === 'active') return `active-${stage.quest.planId}-${stage.quest.stepId}`
  return stage.kind
}

function Resting() {
  return (
    <>
      <p className="text-lg">
        지금은 활동 제안을 쉬고 있어요. 세계와 기록은 계속 볼 수 있어요.
      </p>
      <Button variant="secondary" block tilt={false} asChild>
        <Link to="/support">
          <Icon name="help" tone="ember" />
          도움 보기
        </Link>
      </Button>
    </>
  )
}

function GameError() {
  const router = useRouter()
  return (
    <main className="fixed inset-0 grid place-content-center p-4">
      <Panel tone="torn" className="stagger-in flex max-w-sm flex-col gap-4">
        <h1 className="text-2xl">세계를 불러오지 못했어요</h1>
        <p className="text-lg">
          저장된 기록은 사라지지 않아요. 서버 연결을 확인하고 다시 시도해 주세요.
        </p>
        <Button block onClick={() => void router.invalidate()}>
          다시 시도하기
        </Button>
        <Button variant="secondary" block tilt={false} asChild>
          <Link to="/support">
            <Icon name="help" tone="ember" />
            도움이 필요해요
          </Link>
        </Button>
      </Panel>
    </main>
  )
}
