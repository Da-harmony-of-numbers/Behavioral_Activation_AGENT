import { type Era, eraSchema } from '../schemas'
import { modern } from './modern'
import { stone } from './stone'

/** 세계 번호 순서. 1번 세계가 첫 번째 시대다. */
export const eras: Era[] = [stone, modern].map((era) => eraSchema.parse(era))
