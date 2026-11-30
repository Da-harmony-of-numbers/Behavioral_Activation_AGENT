import { create } from 'zustand'

type SupportStore = {
  /** 이번 방문에서 지원 화면을 보여준 지원 회차. 새 회차가 시작되면 다시 보여준다. */
  shownEpoch: number | null
  markShown: (epoch: number) => void
}

export const useSupportStore = create<SupportStore>()((set) => ({
  shownEpoch: null,
  markShown: (epoch) => set({ shownEpoch: epoch }),
}))
