import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { DEFAULT_FACE, DEFAULT_STYLE, type Face, type Style } from './looks'

/** 미션과 함께하는 마을 사람. 에이전트가 미션을 보고 만들고, 사용자가 꾸미거나 보낼 수 있다. */
export type Companion = {
  /**
   * 함께하는 미션을 알아보는 열쇠(미션 제목의 해시). 매일 하는 미션은 날마다 계획이 새로 생기므로
   * 계획 대신 제목으로 알아본다. 사용자가 쓴 글은 기기에 남기지 않으므로 제목은 두지 않는다.
   */
  id: string
  /** 이 미션으로 만난 계획들. 실천한 날을 셀 때 쓴다. */
  planIds: string[]
  name: string
  role: string
  greeting: string
  style: Style
}

type PeopleStore = {
  avatar: { face: Face; style: Style; ready: boolean }
  companions: Companion[]
  /** 사용자가 보낸 미션 동료의 열쇠와 그 동료가 만난 계획. 같은 미션으로 다시 만들지 않는다. */
  dismissed: string[]
  /** 시대마다 원래 있던 사람을 꾸민 모습. 열쇠는 그 사람의 자리다. */
  dressed: Record<string, Style>
  /** 동료가 오늘 건넨 한마디. 하루에 한 번만 에이전트에게 묻는다. */
  quotes: Record<string, { day: string; text: string }>
  setFace: (face: Partial<Face>) => void
  setStyle: (style: Partial<Style>) => void
  finishAvatar: () => void
  addCompanion: (companion: Companion) => void
  updateCompanion: (id: string, patch: Partial<Pick<Companion, 'name' | 'style'>>) => void
  linkPlan: (id: string, planId: string) => void
  dismiss: (id: string) => void
  dress: (key: string, style: Style) => void
  rememberQuote: (id: string, day: string, text: string) => void
}

/** 서버에서 그릴 때와 저장소를 쓸 수 없을 때는 아무것도 저장하지 않는다. */
const nowhere: StateStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
const storage = createJSONStorage(() => {
  try {
    return typeof window === 'undefined' ? nowhere : window.localStorage
  } catch {
    return nowhere
  }
})

/** 화면 꾸밈 상태만 둔다. 미션과 기록은 서버 값을 그대로 쓴다. */
export const usePeople = create<PeopleStore>()(
  persist(
    (set) => ({
      avatar: { face: DEFAULT_FACE, style: DEFAULT_STYLE, ready: false },
      companions: [],
      dismissed: [],
      dressed: {},
      quotes: {},
      setFace: (face) =>
        set((s) => ({ avatar: { ...s.avatar, face: { ...s.avatar.face, ...face } } })),
      setStyle: (style) =>
        set((s) => ({ avatar: { ...s.avatar, style: { ...s.avatar.style, ...style } } })),
      finishAvatar: () => set((s) => ({ avatar: { ...s.avatar, ready: true } })),
      addCompanion: (companion) =>
        set((s) =>
          s.companions.some((c) => c.id === companion.id) || s.dismissed.includes(companion.id)
            ? s
            : { companions: [...s.companions, companion] },
        ),
      updateCompanion: (id, patch) =>
        set((s) => ({
          companions: s.companions.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        })),
      linkPlan: (id, planId) =>
        set((s) => ({
          companions: s.companions.map((c) =>
            c.id === id && !c.planIds.includes(planId)
              ? { ...c, planIds: [...c.planIds, planId] }
              : c,
          ),
        })),
      dismiss: (id) =>
        set((s) => ({
          companions: s.companions.filter((c) => c.id !== id),
          dismissed: [
            ...s.dismissed,
            id,
            ...(s.companions.find((c) => c.id === id)?.planIds ?? []).map(planMark),
          ],
        })),
      dress: (key, style) => set((s) => ({ dressed: { ...s.dressed, [key]: style } })),
      rememberQuote: (id, day, text) =>
        set((s) => ({ quotes: { ...s.quotes, [id]: { day, text } } })),
    }),
    { name: 'activator-people', version: 1, storage },
  ),
)

/** 보낸 동료가 만났던 계획의 표시 */
export const planMark = (planId: string) => `plan:${planId}`

/** 미션 제목의 열쇠. 같은 제목이면 늘 같은 값이고, 값에서 제목을 되살릴 수 없다. */
export function titleKey(title: string) {
  let a = 2166136261
  let b = 5381
  for (const char of title.trim()) {
    a = Math.imul(a ^ char.charCodeAt(0), 16777619) >>> 0
    b = (Math.imul(b, 33) ^ char.charCodeAt(0)) >>> 0
  }
  return a.toString(36) + b.toString(36)
}
