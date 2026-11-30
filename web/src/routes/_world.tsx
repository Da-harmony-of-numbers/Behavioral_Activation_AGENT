import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Outlet, useLocation } from '@tanstack/react-router'
import { gameQuery } from '@/features/game/game-query'
import { useEraView } from '@/features/world/dev-era'
import { SightCaption } from '@/features/world/sight-caption'
import { WorldView } from '@/features/world/world-view'

/**
 * 시작·게임·지원 화면이 함께 쓰는 배경. 세계를 여기서 한 번만 그려서
 * 화면을 옮겨도 3D를 다시 만들지 않는다.
 */
export const Route = createFileRoute('/_world')({ component: WorldLayout })

const beginning = { number: 1, completed: 0, required: null }

function WorldLayout() {
  const { data: game } = useQuery(gameQuery)
  const covered = useLocation({ select: (location) => location.pathname === '/support' })
  const started = game?.onboarding === 'done'
  const { era, unlocked } = useEraView(started ? game.world : beginning)
  return (
    <>
      <WorldView era={era} unlocked={unlocked} paused={covered} />
      {/* 시대가 바뀌면 제목을 한 번 보여준다. */}
      {started && !covered && (
        <div
          key={era.id}
          role="status"
          className="pointer-events-none fixed inset-x-0 top-1/3 text-center text-parchment opacity-0 text-shadow-lg motion-safe:animate-era-title"
        >
          <p className="text-5xl">{era.name}</p>
          <p className="mt-2 text-xl">{era.tagline}</p>
        </div>
      )}
      {/* 단계가 늘어 하늘에 새 천체가 보이면 이름과 거리를 알려 준다. */}
      {started && !covered && <SightCaption era={era} unlocked={unlocked} />}
      <Outlet />
    </>
  )
}
