import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { newId } from '@/lib/id'
import { gameQuery } from './game-query'
import type { CommandResult } from './schemas'

type WithId = { requestId: string }
type Command<I extends WithId> = (options: { data: I }) => Promise<CommandResult>

/**
 * 데이터를 바꾸는 모든 요청이 쓰는 훅.
 * 성공하면 응답에 담긴 최신 상태로 화면을 바로 바꾼다.
 * 응답을 받지 못했으면 다음 시도에 같은 ID와 내용을 다시 보내 두 번 반영되지 않게 한다.
 */
export function useCommand<I extends WithId>(command: Command<I>) {
  const queryClient = useQueryClient()
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const unsent = useRef<{ key: string; data: I } | null>(null)
  const notice = useRef<string | number | undefined>(undefined)

  /** key가 같으면 같은 시도로 본다. 매번 바뀌는 값(완료 시각 등)은 key에서 뺀다. */
  async function run(input: Omit<I, 'requestId'>, key = JSON.stringify(input)) {
    if (busy.current) return false
    busy.current = true
    setPending(true)
    // 다시 시도하면 지난 오류 알림은 치운다.
    if (notice.current !== undefined) toast.dismiss(notice.current)
    notice.current = undefined
    const attempt =
      unsent.current?.key === key
        ? unsent.current
        : { key, data: { ...input, requestId: newId() } as I }
    unsent.current = attempt
    try {
      const result = await command({ data: attempt.data })
      if (result.ok) {
        unsent.current = null
        // 먼저 시작한 조회가 늦게 끝나서 새 상태를 덮지 않게 한다.
        await queryClient.cancelQueries({ queryKey: gameQuery.queryKey })
        queryClient.setQueryData(gameQuery.queryKey, result.game)
        return true
      }
      if (result.code !== 'CONNECTION_ERROR') unsent.current = null
      notice.current = toast.error(result.message)
      // 거절됐다면 화면이 오래됐을 수 있으므로 최신 상태를 다시 읽는다.
      void queryClient.invalidateQueries({ queryKey: gameQuery.queryKey })
      return false
    } catch {
      notice.current = toast.error('연결이 끊겼어요. 다시 누르면 같은 요청을 이어서 보낼게요.')
      return false
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return { run, pending }
}
