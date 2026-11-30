import { z } from 'zod'
import { create } from 'zustand'
import type { Form } from './profile-form'

export const pageSchema = z.enum(['basics', 'area', 'value', 'action', 'preference'])
export type Page = z.infer<typeof pageSchema>

const initial = {
  /** 저장한 정보에서 달라진 값만 둔다. */
  changes: {} as Partial<Form>,
  /** null이면 서버가 알려준 단계의 첫 화면을 보여준다. */
  page: null as Page | null,
  direction: 1 as 1 | -1,
}

type ProfileFormStore = typeof initial & {
  update: (patch: Partial<Form>) => void
  go: (page: Page | null, direction?: 1 | -1) => void
  reset: () => void
}

/**
 * 뒤로 가거나 도움 화면에 다녀와도 쓰던 내용을 유지한다.
 * 개인적인 글이라 메모리에만 두고 브라우저 저장소나 주소에는 남기지 않는다.
 */
export const useProfileForm = create<ProfileFormStore>()((set) => ({
  ...initial,
  update: (patch) => set((state) => ({ changes: { ...state.changes, ...patch } })),
  go: (page, direction = 1) => set({ page, direction }),
  reset: () => set(initial),
}))
