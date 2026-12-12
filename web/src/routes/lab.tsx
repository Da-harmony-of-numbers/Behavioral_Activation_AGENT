import { createFileRoute, notFound } from '@tanstack/react-router'
import { z } from 'zod'
import { EraLab } from '@/features/world/era-lab'
import { eraIdSchema } from '@/features/world/schemas'

const searchSchema = z.object({
  era: eraIdSchema.default('stone').catch('stone'),
  /** 비워 두면 전부 지어진 모습을 보여준다. */
  step: z.coerce.number().int().min(0).optional().catch(undefined),
  /** 조작판을 숨기고 장면만 본다. */
  bare: z.boolean().default(false).catch(false),
})

/** 개발할 때만 여는 시대 미리보기. 저장된 진행도와 관계없다. */
export const Route = createFileRoute('/lab')({
  validateSearch: searchSchema,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: LabPage,
})

function LabPage() {
  const { era, step, bare } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <EraLab
      eraId={era}
      step={step}
      bare={bare}
      onChange={(next) => void navigate({ search: (prev) => ({ ...prev, ...next }) })}
    />
  )
}
