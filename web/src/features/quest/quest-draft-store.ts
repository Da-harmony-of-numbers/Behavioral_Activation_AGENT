import { create } from 'zustand'
import type { Energy } from '@/features/game/schemas'

const initial = {
  energy: 'regular' as Energy,
  scene: '',
  /** 아직 쓰지 않았으면 null. 이때는 미리 적어 둔 행동 후보를 보여준다. */
  action: null as string | null,
}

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
