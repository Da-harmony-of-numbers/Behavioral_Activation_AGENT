import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, redirect, useLocation, useRouter } from '@tanstack/react-router'
import { AnimatePresence } from 'motion/react'
import { useEffect } from 'react'
import { z } from 'zod'
import { toast } from 'sonner'
import { GameSheet } from '@/components/game/game-sheet'
import { Panel } from '@/components/game/panel'
import { ScreenFrame } from '@/components/game/screen-frame'
import { TabBar } from '@/components/game/tab-bar'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { useChat } from '@/features/chat/chat-store'
import { TalkSheet } from '@/features/chat/talk-sheet'
import { DevReset } from '@/features/game/dev-reset'
import { gameQuery } from '@/features/game/game-query'
import type { Game } from '@/features/game/schemas'
import { GrowthPanel } from '@/features/growth/growth-panel'
import { AREAS } from '@/features/onboarding/areas'
import { ProfileFlow } from '@/features/onboarding/profile-flow'
import { QuestBar } from '@/features/quest/quest-bar'
import { QuestStage } from '@/features/quest/quest-stage'
import { stageKey } from '@/features/quest/quest-summary'
import { RecordsList } from '@/features/records/records-list'
import { SupportCard } from '@/features/support/support-card'
import { useSupportFirst } from '@/features/support/use-support-first'
import { useEraView } from '@/features/world/dev-era'
import { DevEraControls } from '@/features/world/dev-era-controls'
import { EraBadge } from '@/features/world/era-badge'
import { useMissionCompanions } from '@/features/world/people/companions'
import { PeopleList, PersonCard } from '@/features/world/people/person-card'
import { PlayerPortrait } from '@/features/world/people/portrait'
import { hasVessel } from '@/features/world/progress'
import { playLaunch, useWorldStore } from '@/features/world/world-store'

export const Route = createFileRoute('/_world/_game')({
  loader: async ({ context }) => {
    const game = await context.queryClient.ensureQueryData(gameQuery)
    if (game?.onboarding !== 'done') throw redirect({ to: '/start' })
  },
  component: GamePage,
  errorComponent: GameError,
})

function GamePage() {
  const { data: game } = useSuspenseQuery(gameQuery)
  const navigate = Route.useNavigate()
  const started = game?.onboarding === 'done'
  // 세션이 만료되면 다시 조회한 값이 비므로 시작 화면으로 보낸다.
  useEffect(() => {
    if (!started) void navigate({ to: '/start' })
  }, [started, navigate])
  return game && started ? <GameScreen game={game} /> : null
}

/**
 * 시트를 자식 라우트가 아니라 여기서 그려서, 닫을 때와 다른 시트로 바꿀 때도
 * 사라지는 움직임을 보여준다. 자식 라우트는 주소만 담당한다.
 */
function GameScreen({ game }: { game: Game }) {
  const navigate = Route.useNavigate()
  const path = useLocation({ select: (location) => location.pathname })
  const { world, stage, support, player } = game
  const { era, unlocked } = useEraView(world)
  const close = () => void navigate({ to: '/' })
  const back = useChat((s) => s.back)
  const setBack = useChat((s) => s.setBack)
  // 대화를 닫으면 보던 탭으로 돌아간다.
  useEffect(() => setBack(path), [path, setBack])
  const who = useLocation({
    select: (location) => peopleSearch.safeParse(location.search).data?.who,
  })

  useSupportFirst(support)
  // 진행 중인 미션에 함께할 동료를 에이전트에게 부탁한다.
  useMissionCompanions(game)
  // 세계에서 사람을 누르면 그 사람의 카드를 연다. 카드가 열려 있는 동안 발밑에 고리를 그린다.
  const selected = useWorldStore((state) => state.selected)
  useEffect(() => {
    if (!selected) return
    useWorldStore.getState().select(null)
    if (selected === 'player') void navigate({ to: '/talk' })
    else void navigate({ to: '/people', search: { who: selected } })
  }, [selected, navigate])
  const focused = path === '/talk' ? 'player' : path === '/people' ? (who ?? null) : null
  useEffect(() => useWorldStore.getState().focus(focused), [focused])

  return (
    <ScreenFrame
      top={
        <div className="flex items-center justify-between gap-3">
          <EraBadge world={world} />
          <Link
            to="/people"
            className="surface-glass flex min-h-11 items-center gap-1.5 rounded-full px-4 text-lg text-ink outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            <Icon name="people" />
            사람들
          </Link>
        </div>
      }
      bottom={<TabBar />}
    >
      <AnimatePresence initial={false}>
        {path === '/talk' ? (
          <TalkSheet
            key="talk"
            portrait={<PlayerPortrait />}
            game={game}
            era={era}
            onClose={() => void navigate({ to: back })}
          />
        ) : path === '/today' ? (
          // 단계가 바뀌면 새 종이로 바꾼다.
          <GameSheet
            key={`today-${support.hold ? 'hold' : stageKey(stage)}`}
            title="오늘의 실천"
            description={player?.value ?? '오늘 해볼 행동을 정해요.'}
            onClose={close}
          >
            {support.hold ? (
              <Resting />
            ) : (
              <QuestStage
                game={game}
                sceneQuestion={player ? AREAS[player.area].scene : ''}
                editable
              />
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
              beforeDepart={async () => {
                // 시트를 닫아 세계가 보이게 한 뒤, 우주선이 있으면 날려 보내고 떠난다.
                await navigate({ to: '/' })
                await playLaunch(hasVessel(era, unlocked))
              }}
              afterDepart={() => useWorldStore.getState().setLaunching(false)}
            />
            <Button variant="secondary" block asChild>
              <Link to="/profile">
                <Icon name="write" />내 정보 고치기
              </Link>
            </Button>
            <DevReset />
            <DevEraControls
              current={world.number}
              onLaunch={
                hasVessel(era, unlocked)
                  ? async () => {
                      await navigate({ to: '/' })
                      await playLaunch(true)
                      useWorldStore.getState().setLaunching(false)
                    }
                  : undefined
              }
            />
          </GameSheet>
        ) : path === '/profile' ? (
          <GameSheet
            key="profile"
            title="내 정보"
            description="저장하면 다음 제안부터 반영해요."
            onClose={close}
          >
            {support.hold ? (
              <Resting />
            ) : (
              <>
                <ProfileFlow
                  profile={game.profile}
                  timezone={game.timezone}
                  first="basics"
                  mode="edit"
                  onSaved={() => {
                    toast.success('내 정보를 저장했어요.')
                    close()
                  }}
                />
                <CrisisLine />
              </>
            )}
          </GameSheet>
        ) : path === '/people' ? (
          <GameSheet
            key={`people-${who ?? 'list'}`}
            title={who ? '가까이 보기' : '마을 사람들'}
            description={
              who
                ? '눌러서 꾸미고, 함께하는 미션을 확인해요.'
                : '내 캐릭터와 미션을 함께하는 동료예요.'
            }
            onClose={close}
          >
            {who ? (
              <PersonCard game={game} who={who} onClose={close} />
            ) : (
              <PeopleList
                onPick={(next) => void navigate({ to: '/people', search: { who: next } })}
              />
            )}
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

/** 사람 카드 주소의 search */
const peopleSearch = z.object({ who: z.string().max(80).optional() })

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

/** 내 정보 맨 아래에 작게 두는 위기 연락처 */
function CrisisLine() {
  return (
    <p className="text-base text-ink-soft">
      마음이 많이 힘들 땐 자살예방상담전화{' '}
      <a href="tel:109" className="underline underline-offset-4">
        109
      </a>
      에 언제든 전화할 수 있어요.
    </p>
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
      </Panel>
    </main>
  )
}
