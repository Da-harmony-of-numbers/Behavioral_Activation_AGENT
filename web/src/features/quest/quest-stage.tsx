import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { gameQuery } from '@/features/game/game-query'
import type { Game } from '@/features/game/schemas'
import { ConditionsStage, SafetyStage, ScreeningStage } from './check-stages'
import { IdleStage } from './idle-stage'
import { MissedReviewStage } from './missed-stages'
import {
  ActiveStage,
  ApprovalStage,
  ProposalStage,
  ReviewStage,
  TopicsStage,
} from './plan-stages'

type QuestStageProps = { game: Game; sceneQuestion: string; editable: boolean }

/** 단계마다 화면 하나를 연결한다. 질문이 바뀌면 key로 이전 입력을 비운다. */
export function QuestStage({ game, sceneQuestion, editable }: QuestStageProps) {
  const queryClient = useQueryClient()
  const { stage, today, timezone, player } = game
  const clock = { today, timezone }
  switch (stage.kind) {
    case 'idle':
      return (
        <IdleStage
          stage={stage}
          player={player}
          timezone={timezone}
          sceneQuestion={sceneQuestion}
          editable={editable}
        />
      )
    case 'running':
      return (
        <>
          <p>행동을 고르고 있어요. 조금만 기다려 주세요.</p>
          <Button
            variant="secondary"
            block
            onClick={() => void queryClient.invalidateQueries({ queryKey: gameQuery.queryKey })}
          >
            다시 확인하기
          </Button>
        </>
      )
    case 'active':
      return <ActiveStage key={stage.quest.planId} stage={stage} {...clock} />
    case 'screening':
      return <ScreeningStage key={stage.interruptId} stage={stage} />
    case 'safety':
      return <SafetyStage key={stage.interruptId} stage={stage} />
    case 'conditions':
      return <ConditionsStage key={stage.interruptId} stage={stage} />
    case 'topics':
      return <TopicsStage key={stage.interruptId} stage={stage} />
    case 'proposal':
      return <ProposalStage key={stage.interruptId} stage={stage} />
    case 'approval':
      return <ApprovalStage key={stage.interruptId} stage={stage} {...clock} />
    case 'review':
      if (stage.missed)
        return (
          <MissedReviewStage
            key={stage.interruptId}
            stage={stage}
            missed={stage.missed}
            {...clock}
          />
        )
      return <ReviewStage key={stage.interruptId} stage={stage} {...clock} />
  }
}
