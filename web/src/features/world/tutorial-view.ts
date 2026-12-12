import type { TutorialStage } from '@/features/game/tutorial-store'
import { eras } from './eras'
import { TUTORIAL_ERAS } from './eras/tutorial'

/**
 * 처음 시작하는 과정에서 세계에 보여줄 장면. 진화 단계마다 장면이 바뀌고,
 * 마지막 단계(첫 행동 정하기)에서는 아직 비어 있는 석기 시대 마을을 보여준다.
 */
export function tutorialView(stage: TutorialStage) {
  if (stage === 'stone') return { era: eras[0]!, unlocked: 0 }
  return { era: TUTORIAL_ERAS[stage], unlocked: 1 }
}
