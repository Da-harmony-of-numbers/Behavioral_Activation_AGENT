import { create } from 'zustand'
import { eras } from './eras'
import { eraProgress } from './progress'

type DevEraStore = {
  /** 개발자 모드. 새로고침하면 꺼진다. */
  enabled: boolean
  /** 화면에만 보여줄 세계 번호. null이면 저장된 진행도를 따른다. */
  number: number | null
  setEnabled: (enabled: boolean) => void
  show: (number: number | null) => void
}

/** 개발할 때 시대를 바로 넘겨 보는 화면 상태. 서버의 진행도는 바꾸지 않는다. */
export const useDevEra = create<DevEraStore>()((set) => ({
  enabled: false,
  number: null,
  setEnabled: (enabled) => set({ enabled, number: null }),
  show: (number) => set({ number }),
}))

/**
 * 화면에 보여줄 시대와 건물 수. 개발자 모드에서 고른 시대가 있으면 그 시대를 완성된 모습으로 보여주고,
 * 없으면 저장된 진행도를 따른다.
 */
export function useEraView(progress: Parameters<typeof eraProgress>[0]) {
  const number = useDevEra((s) => (import.meta.env.DEV && s.enabled ? s.number : null))
  if (number === null) return { ...eraProgress(progress), preview: false }
  const era = eras[Math.min(Math.max(number, 1), eras.length) - 1]!
  return { era, unlocked: era.upgrades.length, percent: 100, preview: true }
}
