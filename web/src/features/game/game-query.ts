import { queryOptions } from '@tanstack/react-query'
import { getGame } from './game.functions'

/**
 * 서버에서 가져온 게임 상태는 여기에만 둔다. 값을 바꾸는 요청은 응답에 담긴
 * 최신 상태를 이 캐시에 바로 넣으므로 다시 요청하지 않아도 화면이 바뀐다.
 */
export const gameQuery = queryOptions({
  queryKey: ['game'],
  queryFn: () => getGame(),
  staleTime: 30_000,
})
