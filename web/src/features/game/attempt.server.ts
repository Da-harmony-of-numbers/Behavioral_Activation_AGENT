import { BackendError } from '@/server/backend/client.server'
import type { SessionView } from '@/server/backend/schemas'
import * as s from './schemas'
import { toGame } from './to-game'

/* 서버 함수(*.functions.ts)에서만 쓴다. 파일 이름의 .server가 브라우저 묶음에 들어가는 것을 막는다. */

/** 백엔드의 공통 안내만으로 다음에 할 일을 알기 어려운 오류 */
const hints: Record<string, string> = {
  FOLLOW_UP_REQUIRED: '전문가의 확인이 끝난 뒤에 다시 시작할 수 있어요.',
  STALE_INTERRUPT: '내용이 바뀌었어요. 새로 나온 내용을 확인해 주세요.',
  WORLD_DEPARTURE_UNAVAILABLE: '아직 다음 시대로 갈 수 없어요. 진행 상황을 확인해 주세요.',
}

/**
 * 백엔드가 응답에 담아 준 최신 상태를 함께 돌려줘서 다시 조회하지 않게 한다.
 * 예상한 백엔드 오류는 값으로 돌려주고, 나머지는 그대로 던진다.
 */
export async function attempt(work: () => Promise<SessionView>): Promise<s.CommandResult> {
  try {
    return { ok: true, game: s.gameSchema.parse(toGame(await work())) }
  } catch (error) {
    if (error instanceof BackendError)
      return {
        ok: false,
        code: error.code,
        message: hints[error.code] ?? error.message,
      }
    throw error
  }
}
