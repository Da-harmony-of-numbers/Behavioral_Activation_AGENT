import { createFileRoute, redirect } from '@tanstack/react-router'
import { gameQuery } from '@/features/game/game-query'
import { StartScreen } from '@/features/onboarding/start-screen'

export const Route = createFileRoute('/_world/start')({
  loader: async ({ context }) => {
    const game = await context.queryClient.ensureQueryData(gameQuery)
    if (game?.player) throw redirect({ to: '/' })
    if (game?.support.hold) throw redirect({ to: '/support' })
  },
  component: StartScreen,
})
