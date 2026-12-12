import { create } from 'zustand'

type WorldStore = {
  /** 이번 방문에서 화면에 마지막으로 보여준 세계. 새로 생긴 건물만 연출하는 데 쓴다. */
  shown: { era: string; unlocked: number } | null
  sceneFailed: boolean
  /** 우주선이 날아오르는 중인가. 다음 시대로 떠날 때와 개발자 모드에서만 켠다. */
  launching: boolean
  /** 방금 눌러서 고른 사람의 열쇠. 게임 화면이 받아서 그 사람의 카드를 열고 비운다. */
  selected: string | null
  /** 카드가 열려 있는 사람. 세계에서 발밑에 고리를 그린다. */
  focused: string | null
  markShown: (era: string, unlocked: number) => void
  markSceneFailed: () => void
  setLaunching: (launching: boolean) => void
  select: (key: string | null) => void
  focus: (key: string | null) => void
}

/** 화면 연출 상태만 둔다. 실제 진행도는 loader의 Game.world를 쓴다. */
export const useWorldStore = create<WorldStore>()((set) => ({
  shown: null,
  sceneFailed: false,
  launching: false,
  selected: null,
  focused: null,
  markShown: (era, unlocked) => set({ shown: { era, unlocked } }),
  markSceneFailed: () => set({ sceneFailed: true }),
  setLaunching: (launching) => set({ launching }),
  select: (selected) => set({ selected }),
  focus: (focused) => set({ focused }),
}))

/** 발사 연출에 걸리는 시간(ms). 이 시간이 지난 뒤에 다음 시대로 넘어간다. */
export const LAUNCH_MS = 4200

/** 우주선이 있으면 날려 보내고 끝날 때까지 기다린다. 움직임 줄이기를 켰으면 바로 넘어간다. */
export async function playLaunch(hasVessel: boolean) {
  if (!hasVessel || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  useWorldStore.getState().setLaunching(true)
  await new Promise((resolve) => setTimeout(resolve, LAUNCH_MS))
}
