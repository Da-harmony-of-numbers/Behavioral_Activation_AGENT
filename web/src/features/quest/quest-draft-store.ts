import { create } from 'zustand'
import type { Energy } from '@/features/game/schemas'

const initial = { energy: 'regular' as Energy, scene: '', action: '' }

type QuestDraftStore = typeof initial & {
  update: (patch: Partial<typeof initial>) => void
  reset: () => void
}

/** 시트를 닫았다 열어도 쓰던 글을 유지한다. 개인적인 글이라 메모리에만 둔다. */
export const useQuestDraft = create<QuestDraftStore>()((set) => ({
  ...initial,
  update: (patch) => set(patch),
  reset: () => set(initial),
}))
