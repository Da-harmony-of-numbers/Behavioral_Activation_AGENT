import { createFileRoute, notFound } from '@tanstack/react-router'
import { UiKit } from '@/features/lab/ui-kit'

/** 개발할 때만 여는 UI 부품 미리보기 */
export const Route = createFileRoute('/lab_/ui')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: UiKit,
})
