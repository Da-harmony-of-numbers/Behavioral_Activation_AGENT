import { type Era, eraSchema } from '../schemas'
import { atomic } from './atomic'
import { farming } from './farming'
import { information } from './information'
import { medieval } from './medieval'
import { modern } from './modern'
import { orbit } from './orbit'
import { space } from './space'
import { stone } from './stone'

/** 세계 번호 순서. 1번 세계가 첫 번째 시대다. */
export const eras: Era[] = [
  stone,
  farming,
  medieval,
  modern,
  information,
  atomic,
  space,
  orbit,
].map((era) => eraSchema.parse(era))
