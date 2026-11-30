import { type Era, eraSchema } from '../schemas'
import { atomic } from './atomic'
import { edge } from './edge'
import { farming } from './farming'
import { information } from './information'
import { mars } from './mars'
import { medieval } from './medieval'
import { modern } from './modern'
import { moon } from './moon'
import { orbit } from './orbit'
import { space } from './space'
import { stars } from './stars'
import { stone } from './stone'

/**
 * 세계 번호 순서. 1번 세계가 첫 번째 시대다.
 * 우주 시대에서 떠난 뒤로는 한 척의 우주선이 자라며 우주 끝까지 간다.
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
  moon,
  mars,
  stars,
  edge,
].map((era) => eraSchema.parse(era))
