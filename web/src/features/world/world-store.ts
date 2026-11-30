import { create } from 'zustand'

type WorldStore = {
  /** 이번 방문에서 화면에 마지막으로 보여준 세계. 새로 생긴 건물만 연출하는 데 쓴다. */
  shown: { era: string; unlocked: number } | null
  sceneFailed: boolean
  markShown: (era: string, unlocked: number) => void
  markSceneFailed: () => void
}

/** 화면 연출 상태만 둔다. 실제 진행도는 loader의 Game.world를 쓴다. */
export const useWorldStore = create<WorldStore>()((set) => ({
  shown: null,
  sceneFailed: false,
  markShown: (era, unlocked) => set({ shown: { era, unlocked } }),
  markSceneFailed: () => set({ sceneFailed: true }),
}))
