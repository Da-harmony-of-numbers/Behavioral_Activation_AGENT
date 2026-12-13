import { create } from 'zustand'

/**
 * 처음 시작하는 과정(튜토리얼)에서 플레이어가 거치는 진화 단계.
 * 입력 단계마다 한 번씩 진화해 석기 시대에 닿는다. 세계(world)와 시작 화면(onboarding)이 함께 쓴다.
 */
export const TUTORIAL_STAGES = [
  'protist',
  'fish',
  'amphibian',
  'reptile',
  'mammal',
  'ape',
  'human',
  'stone',
] as const
export type TutorialStage = (typeof TUTORIAL_STAGES)[number]

type TutorialStore = {
  /** 지금 세계에 보여줄 진화 단계 */
  stage: TutorialStage
  /** 이번 방문에서 이미 들은 조력자의 이야기. 다시 돌아오면 마지막 말만 보여준다. */
  heard: string[]
  /** 초기 시작 시 흰 배경 로고 인트로를 마쳤는지 여부 */
  introDone: boolean
  setStage: (stage: TutorialStage) => void
  hear: (key: string) => void
  finishIntro: () => void
}

/** 화면 연출 상태만 둔다. 어느 단계까지 했는지는 서버의 onboarding_step을 따른다. */
export const useTutorial = create<TutorialStore>()((set) => ({
  stage: 'protist',
  heard: [],
  introDone: false,
  setStage: (stage) => set({ stage }),
  hear: (key) =>
    set((state) => (state.heard.includes(key) ? state : { heard: [...state.heard, key] })),
  finishIntro: () => set({ introDone: true }),
}))
