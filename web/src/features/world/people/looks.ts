import { z } from 'zod'

/**
 * 사람의 생김새. 얼굴(이목구비와 피부)은 내 캐릭터에서 정하고 마을의 모든 사람이 함께 쓴다.
 * 머리 모양·머리색·옷·소품은 사람마다 따로 정한다. 색은 여기에서만 관리한다.
 */
export const SKIN = ['#ffe3cc', '#f6cfa8', '#e0a878', '#b77b52', '#8a5a3c'] as const
export const HAIR_COLOR = [
  '#3a2a24',
  '#6b4430',
  '#b5793d',
  '#e8c06a',
  '#c8553d',
  '#8a8fa8',
] as const
export const OUTFIT = {
  red: '#e86a5a',
  orange: '#f29a4a',
  yellow: '#f2cc5a',
  green: '#6fbf73',
  blue: '#5f9de0',
  purple: '#a57ad8',
  pink: '#f28fb3',
  brown: '#a67c5a',
} as const
export const INK = '#3a2f3a'
export const BLUSH = '#ff9fb3'

const index = (max: number) => z.number().int().min(0).max(max)

export const faceSchema = z.object({
  skin: index(SKIN.length - 1),
  eyes: z.enum(['dot', 'round', 'smile', 'sleepy']),
  brows: z.enum(['none', 'soft', 'bold']),
  mouth: z.enum(['line', 'smile', 'open', 'cat']),
  blush: z.boolean(),
})
export type Face = z.infer<typeof faceSchema>

export const hairSchema = z.enum(['short', 'long', 'bun', 'curly', 'cap', 'spiky'])
export const outfitSchema = z.enum([
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
  'brown',
])
export const propSchema = z.enum([
  'none',
  'book',
  'ball',
  'flower',
  'cup',
  'broom',
  'pencil',
  'bag',
  'headphones',
])

export const styleSchema = z.object({
  hair: hairSchema,
  hairColor: index(HAIR_COLOR.length - 1),
  outfit: outfitSchema,
  prop: propSchema,
})
export type Style = z.infer<typeof styleSchema>

/** 한 사람의 생김새 전체 */
export type Look = { face: Face; style: Style }

export const DEFAULT_FACE: Face = {
  skin: 1,
  eyes: 'dot',
  brows: 'soft',
  mouth: 'line',
  blush: true,
}
export const DEFAULT_STYLE: Style = {
  hair: 'short',
  hairColor: 0,
  outfit: 'green',
  prop: 'none',
}

/** 고를 수 있는 값과 화면에 보여줄 이름 */
export const CHOICES = {
  eyes: { dot: '점 눈', round: '동그란 눈', smile: '웃는 눈', sleepy: '졸린 눈' },
  brows: { none: '없음', soft: '얇은 눈썹', bold: '진한 눈썹' },
  mouth: { line: '일자 입', smile: '미소', open: '벌린 입', cat: '고양이 입' },
  hair: {
    short: '짧은 머리',
    long: '긴 머리',
    bun: '올림머리',
    curly: '곱슬머리',
    cap: '모자',
    spiky: '삐죽 머리',
  },
  outfit: {
    red: '빨강',
    orange: '주황',
    yellow: '노랑',
    green: '초록',
    blue: '파랑',
    purple: '보라',
    pink: '분홍',
    brown: '갈색',
  },
  prop: {
    none: '없음',
    book: '책',
    ball: '공',
    flower: '꽃',
    cup: '컵',
    broom: '빗자루',
    pencil: '연필',
    bag: '가방',
    headphones: '헤드폰',
  },
} as const

/** 정해 둔 꾸밈이 없는 마을 사람에게 자리마다 다르지만 늘 같은 모습을 준다. */
export function styleFor(seed: string): Style {
  let hash = 2166136261
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0
  const pick = <T>(list: readonly T[], shift: number) => list[(hash >>> shift) % list.length]!
  return {
    hair: pick(hairSchema.options, 0),
    hairColor: (hash >>> 5) % HAIR_COLOR.length,
    outfit: pick(outfitSchema.options, 9),
    prop: 'none',
  }
}
