import { useServerFn } from '@tanstack/react-start'
import type { z } from 'zod'
import { decide } from '@/features/game/game.functions'
import type { decisionInputSchema } from '@/features/game/schemas'
import { useCommand } from '@/features/game/use-command'

type Decision = z.input<typeof decisionInputSchema>
type Extra = Pick<Decision, 'draft' | 'topicId' | 'changes'>

/** 백엔드가 기다리는 지금의 질문에 답한다. */
export function useDecision(stage: Pick<Decision, 'threadId' | 'interruptId'>) {
  const { run, pending } = useCommand(useServerFn(decide))
  const { threadId, interruptId } = stage
  return {
    pending,
    answer: (action: Decision['action'], extra: Extra = {}) =>
      run({ threadId, interruptId, action, ...extra }),
  }
}
