import type { Preset } from './schemas'

export const PRESET_LABEL: Record<Preset, string> = {
  calm: '차분함',
  curious: '호기심',
  empathy: '공감',
  encourage: '격려',
}

const EMPATHY = /(괜찮아|힘들|어려웠|어렵|속상|지치|지쳤|그럴 수|마음이)/
const ENCOURAGE = /(좋아요|좋아\b|볼까요|할 수 있|응원|잘했|멋져|충분해)/
const CURIOUS = /(\?|어떤|무엇|뭐가|뭘|언제|어디|어떻게)/

/**
 * 답의 첫머리를 보고 태도를 고른다. 모르면 차분함으로 둔다.
 * 사용자의 목소리에서 감정을 판정하지 않고, 캐릭터가 하려는 말만 본다.
 */
export function presetFor(reply: string): Preset {
  if (EMPATHY.test(reply)) return 'empathy'
  if (ENCOURAGE.test(reply)) return 'encourage'
  if (CURIOUS.test(reply)) return 'curious'
  return 'calm'
}
