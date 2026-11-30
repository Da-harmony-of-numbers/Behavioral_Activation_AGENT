import { z } from 'zod'

const color = z.string().regex(/^#[0-9a-f]{6}$/i)
/**
 * 월드 좌표 [x, z]. 건물·길·선로가 모두 이 축을 따라 놓인다.
 * 화면에서 +x는 오른쪽 아래, +z는 왼쪽 아래다. 카메라에는 +x면과 +z면이 보인다.
 */
const atSchema = z.tuple([z.number(), z.number()])
export type At = z.infer<typeof atSchema>
/** 바라보는 방향(도). 0은 +z, 90은 +x, 45는 카메라 쪽 */
const face = z.number().default(0)
const modelId = z.string().regex(/^[a-z-]+\/[\w-]+$/)
const axis = z.enum(['x', 'z'])
/** 모닥불 위의 불꽃처럼 다른 것과 일부러 겹쳐 놓을 때만 true */
const overlay = z.boolean().default(false)
const length = z.number().positive()
/**
 * 다음 시대로 떠날 때 함께 날아오르는 우주선의 조각. engine 조각 아래에서 불꽃이 나온다.
 * 조각마다 따로 놓아서 실천할 때마다 한 단씩 쌓아 올린다.
 */
const launch = z.enum(['engine', 'body']).optional()

export const itemSchema = z.discriminatedUnion('type', [
  /** 움직이지 않는 Kenney 모델. size는 가장 긴 변이고, 중심과 바닥은 자동으로 맞춘다. */
  z.object({
    type: z.literal('model'),
    model: modelId,
    at: atSchema,
    size: length,
    face,
    lift: z.number().default(0),
    overlay,
    launch,
  }),
  /** 여러 모델을 아래부터 쌓은 탑이나 로켓. size는 전체 높이다. */
  z.object({
    type: z.literal('stack'),
    models: z.array(modelId).min(2),
    at: atSchema,
    size: length,
    face,
  }),
  /**
   * 격자에 맞춰 붙이는 조각(성벽, 탑). 모델 크기에 unit을 곱하므로 조각끼리 딱 맞는다.
   * set이 같은 조각끼리만 서로 닿을 수 있다.
   */
  z.object({
    type: z.literal('block'),
    set: z.string().min(1),
    /** 아래부터 쌓는다. */
    models: z.array(modelId).min(1),
    at: atSchema,
    unit: length,
    face,
    /** 공중에 띄운 높이. 우주선 몸통처럼 바닥에서 떨어진 조각에 쓴다. */
    lift: z.number().min(0).default(0),
    launch,
  }),
  /** 모델에 들어 있는 애니메이션으로 움직이는 사람과 동물 */
  z.object({
    type: z.literal('actor'),
    model: modelId,
    height: length,
    /** 차례로 들렀다가 되돌아온다. 하나뿐이면 그 자리에 머문다. */
    stops: z
      .array(
        z.object({
          at: atSchema,
          /** 도착해서 재생할 클립과 머무는 시간(초) */
          act: z.string().default('idle'),
          wait: z.number().min(0).default(2),
          face: z.number().optional(),
        }),
      )
      .min(1),
    /** 1초에 움직이는 거리. 걷기 클립의 재생 속도는 보폭에 맞춰 자동으로 정한다. */
    speed: length.default(0.85),
  }),
  /** 직선 차로나 선로를 달리는 탈것. models를 여러 개 넣으면 뒤에 이어진다. */
  z.object({
    type: z.literal('vehicle'),
    models: z.array(modelId).min(1),
    size: length,
    lane: z.object({
      axis,
      offset: z.number(),
      direction: z.union([z.literal(1), z.literal(-1)]),
    }),
    /** 차로에서 처음 보이는 위치 */
    start: z.number().default(0),
    speed: length,
    lift: z.number().default(0),
  }),
  z.object({
    type: z.literal('house'),
    at: atSchema,
    /** [x 방향 길이, z 방향 길이] */
    size: z.tuple([length, length]),
    /** 문이 있는 면 */
    front: axis,
    floors: z.number().int().min(1).max(8).default(1),
    roof: z.enum(['gable', 'flat', 'thatch']).default('gable'),
    accent: z.boolean().default(false),
    extras: z
      .array(z.enum(['awning', 'solar', 'antenna', 'planters', 'chimney', 'timber']))
      .default([]),
  }),
  z.object({ type: z.literal('hut'), at: atSchema, size: length, face }),
  /** 고랑을 낸 빈 밭. 작물은 같은 자리와 크기의 crops를 나중에 겹쳐서 심는다. */
  z.object({ type: z.literal('field'), at: atSchema, size: z.tuple([length, length]) }),
  z.object({
    type: z.literal('crops'),
    at: atSchema,
    size: z.tuple([length, length]),
    crop: z.enum(['wheat', 'greens']),
    overlay: z.literal(true).default(true),
  }),
  /** 날개는 +z 쪽에서 돈다. size는 몸통 높이의 기준이고, 날개 지름은 size의 0.92배다. */
  z.object({ type: z.literal('windmill'), at: atSchema, size: length }),
  z.object({ type: z.literal('well'), at: atSchema, size: length }),
  /** 둥글게 쌓은 건초 더미. size는 지름이다. */
  z.object({ type: z.literal('hay'), at: atSchema, size: length }),
  /** 축을 따라 곧게 친 울타리. 우리의 네 변처럼 이어서 쓴다. */
  z.object({ type: z.literal('fence'), at: atSchema, length, axis }),
  z.object({ type: z.literal('dome'), at: atSchema, size: length, garden: z.boolean() }),
  z.object({ type: z.literal('lamp'), at: atSchema }),
  /**
   * 우주 정거장과 우주선을 이루는 단순한 부품. x축을 따라 만들고 face로 돌린다.
   * length는 놓이는 방향의 길이, size는 폭(모듈은 지름)이다. 부품끼리는 맞물리므로 겹쳐도 된다.
   */
  z.object({
    type: z.literal('part'),
    part: z.enum([
      'pod',
      'tube',
      'truss',
      'solar',
      'radiator',
      'cargo',
      'capsule',
      'engine',
      'dish',
      'hull',
      'bow',
      'bridge',
      'turret',
      'fin',
      'ring',
    ]),
    at: atSchema,
    face,
    length: length.default(1.6),
    size: length.default(1.5),
    /** 모듈 지붕의 해치 */
    hatch: z.boolean().default(false),
    lift: z.number().min(0).default(0),
    overlay: z.boolean().default(true),
    launch,
  }),
  z.object({ type: z.literal('fire'), at: atSchema, size: length, overlay }),
  z.object({
    type: z.literal('tree'),
    at: atSchema,
    size: length,
    kind: z.enum(['round', 'pine']).default('round'),
  }),
])
export type Item = z.infer<typeof itemSchema>
export type ItemOf<T extends Item['type']> = Extract<Item, { type: T }>

const surface = z.enum(['path', 'plaza', 'road', 'bed', 'water', 'bank'])
export type Surface = z.infer<typeof surface>

/** 바닥에 까는 면. 배열 순서대로 위에 쌓인다. */
export const patchSchema = z.discriminatedUnion('shape', [
  z.object({
    shape: z.literal('rect'),
    surface,
    at: atSchema,
    size: z.tuple([length, length]),
    /** 긴 방향을 따라 가운데 점선을 그린다. */
    marking: z.boolean().default(false),
  }),
  z.object({ shape: z.literal('disc'), surface, at: atSchema, radius: length }),
  /** 강이나 오솔길처럼 휘어진 길 */
  z.object({
    shape: z.literal('ribbon'),
    surface,
    points: z.array(atSchema).min(2),
    width: length,
  }),
  /** 침목과 레일이 있는 직선 선로 */
  z.object({
    shape: z.literal('rail'),
    axis,
    offset: z.number(),
    gauge: length.default(0.74),
  }),
])
export type Patch = z.infer<typeof patchSchema>
export type PatchOf<T extends Patch['shape']> = Extract<Patch, { shape: T }>

export const paletteSchema = z.object({
  ground: color,
  groundShade: color,
  path: color,
  plaza: color,
  road: color,
  bed: color,
  water: color,
  bank: color,
  rail: color,
  marking: color,
  foliage: z.array(color).min(2),
  trunk: color,
  rock: z.array(color).min(1),
  wall: color,
  wallAccent: color,
  roof: color,
  trim: color,
  glow: color,
  sun: color,
  sky: color,
  shade: color,
  /** Kenney 모델의 채도를 낮추고 시대 색을 섞는다. */
  kit: z.object({
    saturation: z.number().min(0).max(1.5),
    tint: color,
    amount: z.number().min(0).max(1),
  }),
})
export type Palette = z.infer<typeof paletteSchema>

export const eraIdSchema = z.enum([
  'stone',
  'farming',
  'medieval',
  'industrial',
  'modern',
  'information',
  'atomic',
  'space',
  'orbit',
  'moon',
  'mars',
  'stars',
  'edge',
])
export type EraId = z.infer<typeof eraIdSchema>

const count = z.number().int().min(0)
export const eraSchema = z.object({
  id: eraIdSchema,
  name: z.string(),
  tagline: z.string(),
  palette: paletteSchema,
  patches: z.array(patchSchema),
  /** 시대에 도착했을 때 이미 있는 것 */
  base: z.array(itemSchema),
  /** 완료가 저장될 때마다 앞에서부터 하나씩 나타난다. */
  upgrades: z.array(z.object({ name: z.string(), items: z.array(itemSchema).min(1) })).min(1),
  /** 빈 땅에 자동으로 심는 자연물의 수. 길과 물건, 물건이 보이는 시야는 피한다. */
  nature: z.object({
    seed: z.number().int(),
    round: count,
    pine: count,
    rocks: count,
    bushes: count,
    tufts: count,
  }),
})
export type Era = z.infer<typeof eraSchema>
export type EraInput = z.input<typeof eraSchema>
type ItemInput = z.input<typeof itemSchema>
type ActorInput = Extract<ItemInput, { type: 'actor' }>

/** 시대 데이터를 짧게 쓰기 위한 도우미 */
export const model = (
  id: string,
  at: At,
  size: number,
  faceDegrees = 0,
  rest: { lift?: number; overlay?: boolean; launch?: 'engine' | 'body' } = {},
): ItemInput => ({ type: 'model', model: id, at, size, face: faceDegrees, ...rest })

export const tree = (at: At, size: number, kind: 'round' | 'pine' = 'round'): ItemInput => ({
  type: 'tree',
  at,
  size,
  kind,
})

export const person = (id: string, stops: ActorInput['stops'], speed?: number): ItemInput => ({
  type: 'actor',
  model: `mini-characters/character-${id}`,
  height: 0.92,
  stops,
  speed,
})

export const animal = (
  id: string,
  height: number,
  stops: ActorInput['stops'],
  speed?: number,
): ItemInput => ({ type: 'actor', model: `cube-pets/animal-${id}`, height, stops, speed })
