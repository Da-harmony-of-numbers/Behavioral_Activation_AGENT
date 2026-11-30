import { useQuery } from '@tanstack/react-query'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { StepTitle } from '@/components/game/step-title'
import { gameQuery } from '@/features/game/game-query'
import type { Game, Profile, Stage } from '@/features/game/schemas'
import { AREAS } from '@/features/onboarding/areas'
import { ProfileFlow } from '@/features/onboarding/profile-flow'
import { StartFrame } from '@/features/onboarding/start-frame'
import { ReadinessIntro } from '@/features/quest/check-stages'
import { QuestStage } from '@/features/quest/quest-stage'
import { stageKey } from '@/features/quest/quest-summary'
import { HelpButton } from '@/features/support/help-button'
import { SupportCard } from '@/features/support/support-card'
import { useSupportFirst } from '@/features/support/use-support-first'
import { stepSlide } from '@/lib/motion'

/** 첫 계획을 승인하기 전까지의 모든 단계. 보여줄 단계는 서버가 정한다. */
export const Route = createFileRoute('/_world/start')({
  loader: async ({ context }) => {
    const game = await context.queryClient.ensureQueryData(gameQuery)
    if (game?.onboarding === 'done') throw redirect({ to: '/' })
  },
  component: StartPage,
})

const newcomer: Profile = {
  name: '',
  routine: '',
  area: null,
  value: '',
  preference: '',
  actionCandidate: '',
}

function StartPage() {
  const { data: game } = useQuery(gameQuery)
  const navigate = Route.useNavigate()
  const done = game?.onboarding === 'done'
  useSupportFirst(game?.support)
  // 첫 계획을 승인하면 세계 홈을 연다.
  useEffect(() => {
    if (done) void navigate({ to: '/', replace: true })
  }, [done, navigate])

  if (done) return null
  const first =
    game?.onboarding === 'area' ? 'area' : game?.onboarding === 'value' ? 'resume' : 'basics'
  if (game?.support.hold) return <StartFrame help={<HelpButton />} notice={<SupportCard />} />
  return (
    <StartFrame help={<HelpButton />}>
      {game?.onboarding === 'readiness' || game?.onboarding === 'first_plan' ? (
        <FirstGoal game={game} />
      ) : (
        <ProfileFlow
          profile={game?.profile ?? newcomer}
          timezone={game?.timezone ?? 'Asia/Seoul'}
          first={first}
          mode="start"
        />
      )}
    </StartFrame>
  )
}

/** 상태 확인부터 첫 계획 승인까지. 진행 중이던 단계가 있으면 그 단계부터 보여준다. */
function FirstGoal({ game }: { game: Game }) {
  const { stage, player } = game
  const intro = game.onboarding === 'readiness' && stage.kind === 'idle'
  return (
    <AnimatePresence mode="wait" initial={false} custom={1}>
      <motion.section
        key={intro ? 'intro' : stageKey(stage)}
        custom={1}
        variants={stepSlide}
        initial="hidden"
        animate="shown"
        exit="gone"
        className="flex flex-col gap-4"
      >
        <StepTitle>{intro ? '지금 상태를 먼저 확인할게요' : titleOf(stage)}</StepTitle>
        {intro ? (
          <ReadinessIntro timezone={game.timezone} />
        ) : (
          <QuestStage
            game={game}
            sceneQuestion={player ? AREAS[player.area].scene : ''}
            editable={false}
          />
        )}
      </motion.section>
    </AnimatePresence>
  )
}

function titleOf({ kind }: Stage) {
  if (kind === 'screening' || kind === 'safety') return '지금 상태를 확인할게요'
  if (kind === 'proposal' || kind === 'topics') return '첫 행동을 확인해 주세요'
  if (kind === 'approval') return '첫 계획을 확인해 주세요'
  return '첫 목표 정하기'
}
