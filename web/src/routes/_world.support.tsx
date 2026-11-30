import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { DevReset } from '@/features/game/dev-reset'
import { gameQuery } from '@/features/game/game-query'
import { SupportScreen } from '@/features/support/support-screen'

export const Route = createFileRoute('/_world/support')({
  // 백엔드에 연결하지 못해도 연락처가 보여야 하므로 오류를 던지지 않는다.
  loader: ({ context }) => context.queryClient.ensureQueryData(gameQuery).catch(() => null),
  component: SupportPage,
})

function SupportPage() {
  const { data: game } = useQuery(gameQuery)
  return (
    <SupportScreen support={game?.support ?? null}>
      <DevReset variant="hud" />
    </SupportScreen>
  )
}
