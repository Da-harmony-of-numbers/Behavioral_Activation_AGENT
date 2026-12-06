import type { IconName } from '@/components/ui/icon'
import type { Stage } from '@/features/game/schemas'

/** 단계가 바뀌었는지 구분한다. 값이 바뀌면 새 종이로 바꾼다. */
export function stageKey(stage: Stage) {
  if ('interruptId' in stage) return `${stage.kind}-${stage.interruptId}`
  if (stage.kind === 'active') return `active-${stage.quest.planId}-${stage.quest.stepId}`
  return stage.kind
}

/** 세계 화면의 미션 바에 보여줄 한 줄. 완료 전에는 보상을 말하지 않는다. */
export function questSummary(stage: Stage): { icon: IconName; text: string; cta: string } {
  switch (stage.kind) {
    case 'active':
      return {
        icon: 'today',
        text: `${stage.quest.title} · ${stage.quest.minutes}분`,
        cta: '보기',
      }
    case 'approval':
      return { icon: 'spark', text: '제안한 행동을 확인해 주세요', cta: '확인' }
    case 'proposal':
    case 'topics':
      return { icon: 'spark', text: '해볼 만한 행동을 찾았어요', cta: '확인' }
    case 'review':
      if (stage.missed) return { icon: 'write', text: '조력자가 답했어요', cta: '보기' }
      return { icon: 'growth', text: '다음 실천을 정해 볼까요?', cta: '정하기' }
    case 'running':
      return { icon: 'spark', text: '행동을 고르고 있어요', cta: '보기' }
    case 'screening':
    case 'safety':
      return { icon: 'help', text: '시작하기 전에 지금 상태를 확인할게요', cta: '확인' }
    case 'conditions':
      return { icon: 'today', text: '몇 가지를 더 확인해 주세요', cta: '확인' }
    case 'idle':
      if (stage.reviewDay)
        return { icon: 'done', text: '정한 행동을 마쳤어요', cta: '다음 정하기' }
      return stage.hasHabit
        ? { icon: 'today', text: '지난 행동을 이어가 볼까요?', cta: '보기' }
        : { icon: 'spark', text: '오늘은 무엇을 해볼까요?', cta: '시작' }
  }
}
