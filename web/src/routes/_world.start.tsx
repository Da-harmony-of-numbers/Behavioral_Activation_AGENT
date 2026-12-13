import { useQuery } from '@tanstack/react-query'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { StepTitle } from '@/components/game/step-title'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { gameQuery } from '@/features/game/game-query'
import type { Game, Profile, Stage } from '@/features/game/schemas'
import { useTutorial } from '@/features/game/tutorial-store'
import { AREAS } from '@/features/onboarding/areas'
import { HelperVoice } from '@/features/onboarding/helper-voice'
import { IntroSplash } from '@/features/onboarding/intro-splash'
import { ProfileFlow } from '@/features/onboarding/profile-flow'
import { StartFrame } from '@/features/onboarding/start-frame'
import { TUTORIAL_SCRIPT } from '@/features/onboarding/tutorial-script'
import { QuestStage } from '@/features/quest/quest-stage'
import { stageKey } from '@/features/quest/quest-summary'
import { SupportCard } from '@/features/support/support-card'
import { useSupportFirst } from '@/features/support/use-support-first'
import { LookEditor } from '@/features/world/people/look-editor'
import { usePeople } from '@/features/world/people/people-store'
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
  area: null,
  value: '',
  preference: '',
  actionCandidate: '',
}

function StartPage() {
  const { data: game } = useQuery(gameQuery)
  const navigate = Route.useNavigate()
  const done = game?.onboarding === 'done'
  const introDone = useTutorial((state) => state.introDone)
  const finishIntro = useTutorial((state) => state.finishIntro)
  useSupportFirst(game?.support)
  // 첫 계획을 승인하면 세계 홈을 연다.
  useEffect(() => {
    if (done) void navigate({ to: '/', replace: true })
  }, [done, navigate])

  if (done) return null
  const first =
    game?.onboarding === 'area' ? 'area' : game?.onboarding === 'value' ? 'resume' : 'basics'
  if (game?.support.hold) return <StartFrame notice={<SupportCard />} />

  const needsIntro = first === 'basics' && game?.onboarding !== 'first_plan'
  const showIntro = needsIntro && !introDone

  return (
    <>
      <AnimatePresence>
        {showIntro && <IntroSplash key="intro-splash" onDone={finishIntro} />}
      </AnimatePresence>
      {!showIntro && (
        <motion.div
          key="tutorial-entry"
          initial={needsIntro ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
        >
          <StartFrame>
            {game?.onboarding === 'first_plan' ? (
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
        </motion.div>
      )}
    </>
  )
}

/** 첫 목표부터 첫 계획 승인까지. 진행 중이던 단계가 있으면 그 단계부터 보여준다. */
function FirstGoal({ game }: { game: Game }) {
  const { stage, player } = game
  const name = game.profile.name
  // 첫 사람이 되면 첫 행동을 정하기 전에 내 캐릭터를 먼저 꾸민다.
  const dressed = usePeople((state) => state.avatar.ready)
  const dressing = !dressed
  const scene = dressing ? TUTORIAL_SCRIPT.dress(name) : TUTORIAL_SCRIPT.firstPlan(name)
  const setStage = useTutorial((state) => state.setStage)
  useEffect(() => setStage(scene.stage), [scene.stage, setStage])
  return (
    <AnimatePresence mode="wait" initial={false} custom={1}>
      <motion.section
        key={dressing ? 'dress' : stageKey(stage)}
        custom={1}
        variants={stepSlide}
        initial="hidden"
        animate="shown"
        exit="gone"
        className="flex flex-col gap-4"
      >
        <HelperVoice key={scene.id} scene={scene}>
          {dressing ? (
            <DressUp />
          ) : (
            <>
              <StepTitle>{titleOf(stage)}</StepTitle>
              <QuestStage
                game={game}
                sceneQuestion={player ? AREAS[player.area].scene : ''}
                editable={false}
              />
            </>
          )}
        </HelperVoice>
      </motion.section>
    </AnimatePresence>
  )
}

/** 처음으로 내 캐릭터를 꾸민다. 얼굴은 앞으로 만날 마을 사람들도 함께 쓴다. */
function DressUp() {
  const avatar = usePeople((state) => state.avatar)
  const setFace = usePeople((state) => state.setFace)
  const setStyle = usePeople((state) => state.setStyle)
  const finish = usePeople((state) => state.finishAvatar)
  return (
    <>
      <StepTitle note="모두 나중에 다시 바꿀 수 있어요.">내 모습 꾸미기</StepTitle>
      <LookEditor look={avatar} onFace={setFace} onStyle={setStyle} />
      <Button block onClick={finish}>
        이 모습으로 할게요
        <Icon name="next" tone="paper" />
      </Button>
    </>
  )
}

function titleOf({ kind }: Stage) {
  if (kind === 'proposal' || kind === 'topics') return '첫 행동을 확인해 주세요'
  if (kind === 'approval') return '첫 계획을 확인해 주세요'
  return '첫 목표 정하기'
}
