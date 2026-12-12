import { Button } from '@/components/ui/button'
import type { DecisionName, StageOf } from '@/features/game/schemas'
import { useDecision } from './use-decision'

const CONDITIONS: { action: DecisionName; label: string }[] = [
  { action: 'first_step', label: '작은 행동 하나로 시작하기' },
  { action: 'minimum', label: '가장 작은 단계만 하기' },
  { action: 'shrink', label: '더 작게 하기' },
  { action: 'rest', label: '오늘은 쉬기' },
  { action: 'defer', label: '나중에 정하기' },
]

export function ConditionsStage({ stage }: { stage: StageOf<'conditions'> }) {
  const { answer, pending } = useDecision(stage)
  return (
    <>
      <p>{stage.guidance ?? '지금 조건으로는 계획을 정하기 어려워요.'}</p>
      <div className="flex flex-col gap-3">
        {CONDITIONS.filter(({ action }) => stage.actions.includes(action)).map(
          ({ action, label }) => (
            <Button
              key={action}
              variant="secondary"
              block
              disabled={pending}
              onClick={() => void answer(action)}
            >
              {label}
            </Button>
          ),
        )}
      </div>
    </>
  )
}
