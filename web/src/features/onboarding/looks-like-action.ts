const AMOUNT = /\d+\s*(분|시간|번|회|쪽|페이지|개|잔|장|걸음|km|킬로)/
const WISH = /싶|좋겠|바라|원해/
/** '걷기'처럼 행동을 나타내는 말이 아닌, '기'로 끝나는 명사 */
const NOUN = /(이야기|얘기|용기|분위기|온기|활기|향기|크기|시기|동기|자기|계기)$/

/**
 * '매일 30분 걷기'처럼 가치보다 행동에 가까운 문장인지 짐작한다.
 * 틀려도 원래 문장을 그대로 쓸 수 있으므로 한 번 물어보는 데만 쓴다.
 */
export function looksLikeAction(text: string) {
  const sentence = text.trim().replace(/[.!~]+$/, '')
  if (!sentence || sentence.length > 160) return false
  if (AMOUNT.test(sentence)) return true
  return sentence.endsWith('기') && !WISH.test(sentence) && !NOUN.test(sentence)
}
