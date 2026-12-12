import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

/** 마을 사람. who가 있으면 그 사람의 카드를, 없으면 목록을 보여준다. 시트는 _world._game.tsx에서 그린다. */
export const Route = createFileRoute('/_world/_game/people')({
  validateSearch: z.object({ who: z.string().max(80).optional() }),
  component: () => null,
})
