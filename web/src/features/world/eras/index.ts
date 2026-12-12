import { type Era, eraSchema } from '../schemas'
import { atomic } from './atomic'
import { edge } from './edge'
import { end } from './end'
import { farming } from './farming'
import { galaxy } from './galaxy'
import { information } from './information'
import { medieval } from './medieval'
import { modern } from './modern'
import { orbit } from './orbit'
import { solar } from './solar'
import { space } from './space'
import { stars } from './stars'
import { stone } from './stone'

/**
 * 세계 번호 순서. 1번 세계가 첫 번째 시대다.
 * 우주 시대에서 떠난 뒤로는 시대마다 더 먼 곳을 향하는 우주선을 지으며 세상의 끝까지 간다.
 */
export const eras: Era[] = [
  stone,
  farming,
  medieval,
  modern,
  information,
  atomic,
  space,
  orbit,
  solar,
  galaxy,
  stars,
  edge,
  end,
].map((era) => eraSchema.parse(era))
