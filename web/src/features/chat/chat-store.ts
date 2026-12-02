import { create } from 'zustand'
import type { Proposal } from './schemas'

/** 대화를 닫으면 돌아갈 탭. 대화 탭 자신은 넣지 않는다. */
export const BACK_PATHS = ['/', '/today', '/growth', '/records', '/profile', '/people'] as const
export type BackPath = (typeof BACK_PATHS)[number]

type ChatStore = {
  /** 쓰다 만 글. 음성 연결이 실패해도 지우지 않는다. 기기에는 저장하지 않는다. */
  draft: string
  /** 문자 답을 기다리는 중. 그동안은 음성을 시작하지 않아 한 쪽만 답한다. */
  pending: boolean
  back: BackPath
  /** 음성 대화에서 캐릭터가 띄운 행동 제안. 저장하기 전까지는 화면에만 있다. */
  proposals: (Proposal & { id: string })[]
  setDraft: (draft: string) => void
  setPending: (pending: boolean) => void
  setBack: (path: string) => void
  propose: (proposal: Proposal) => void
  dismiss: (id: string) => void
}

let count = 0

export const useChat = create<ChatStore>()((set) => ({
  draft: '',
  pending: false,
  back: '/',
  proposals: [],
  setDraft: (draft) => set({ draft }),
  setPending: (pending) => set({ pending }),
  setBack: (path) =>
    set((s) =>
      (BACK_PATHS as readonly string[]).includes(path) ? { back: path as BackPath } : s,
    ),
  propose: (proposal) =>
    set((s) => ({
      proposals: [...s.proposals, { ...proposal, id: `proposal-${++count}` }].slice(-3),
    })),
  dismiss: (id) => set((s) => ({ proposals: s.proposals.filter((p) => p.id !== id) })),
}))
