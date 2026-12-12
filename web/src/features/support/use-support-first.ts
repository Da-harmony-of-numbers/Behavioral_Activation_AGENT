import { useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import type { Game } from '@/features/game/schemas'
import { useSupportStore } from './support-store'

/** 지원 모드가 새로 시작되면 지원 화면부터 보여준다. 닫은 뒤에는 카드로 계속 안내한다. */
export function useSupportFirst(support: Game['support'] | undefined) {
  const navigate = useNavigate()
  const shownEpoch = useSupportStore((state) => state.shownEpoch)
  const hold = support?.hold ?? false
  const epoch = support?.epoch
  useEffect(() => {
    if (hold && shownEpoch !== epoch) void navigate({ to: '/support' })
  }, [hold, epoch, shownEpoch, navigate])
}
