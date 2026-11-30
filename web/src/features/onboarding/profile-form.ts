import { z } from 'zod'
import { areaSchema, type Profile } from '@/features/game/schemas'
import { ROUTINES, VARIED_ROUTINE } from '@/features/game/routines'
import { AREAS } from './areas'

export const CUSTOM = 'custom'
export const UNSURE = 'unsure'

/** 화면에서 작성 중인 값. 선택지를 바꿔도 각각 쓰던 문장은 그대로 남긴다. */
export const formSchema = z.object({
  name: z.string(),
  routineChoice: z.string(),
  routineText: z.string(),
  area: areaSchema.nullable(),
  /** 고른 예시 문장 또는 CUSTOM */
  valueChoice: z.string(),
  /** 선택지마다 고쳐 쓴 문장 */
  valueTexts: z.record(z.string(), z.string()),
  /** 행동처럼 보이는 문장은 한 번만 확인한다. */
  actionAsked: z.boolean(),
  actionCandidate: z.string(),
  /** 고른 방식, CUSTOM 또는 UNSURE */
  preferenceChoice: z.string(),
  preferenceText: z.string(),
  noteOpen: z.boolean(),
  note: z.string(),
  /** 경험을 쓴 뒤 이 방식을 기억해도 되는지 답한 값 */
  remember: z.enum(['yes', 'no']).nullable(),
})
export type Form = z.infer<typeof formSchema>

const choiceFor = (saved: string, options: string[]) =>
  !saved ? '' : options.includes(saved) ? saved : CUSTOM

/** 저장한 정보로 입력칸을 채운다. */
export function formOf(profile: Profile): Form {
  const { area, value, preference, routine } = profile
  const routineChoice = choiceFor(routine, [...ROUTINES, VARIED_ROUTINE])
  const valueChoice = choiceFor(value, area ? AREAS[area].values : [])
  const preferenceChoice = choiceFor(preference, area ? AREAS[area].preferences : [])
  return {
    name: profile.name,
    routineChoice,
    routineText: routineChoice === CUSTOM ? routine : '',
    area,
    valueChoice,
    valueTexts: valueChoice ? { [valueChoice]: value } : {},
    // 이미 확인한 가치는 다시 묻지 않는다.
    actionAsked: !!value,
    actionCandidate: profile.actionCandidate,
    preferenceChoice,
    preferenceText: preferenceChoice === CUSTOM ? preference : '',
    noteOpen: false,
    note: '',
    remember: null,
  }
}

/** 영역을 바꾸면 이전 영역에서 정한 값이 새 제안에 섞이지 않게 모두 비운다. */
export const changeArea = (area: NonNullable<Form['area']>): Partial<Form> => ({
  area,
  valueChoice: '',
  valueTexts: {},
  actionAsked: false,
  actionCandidate: '',
  preferenceChoice: '',
  preferenceText: '',
  noteOpen: false,
  note: '',
  remember: null,
})

export const routineOf = (form: Form) =>
  (form.routineChoice === CUSTOM ? form.routineText : form.routineChoice).trim()

export const valueOf = (form: Form) => (form.valueTexts[form.valueChoice] ?? '').trim()

/** 고른 방식. 아직 기억해도 되는지 확인하지 않은 값도 포함한다. */
export function chosenPreference({ preferenceChoice, preferenceText }: Form) {
  if (preferenceChoice === UNSURE) return ''
  return (preferenceChoice === CUSTOM ? preferenceText : preferenceChoice).trim()
}

/** 보낼 경험. 방식을 고르고 경험칸을 열었을 때만 쓴다. */
export const noteOf = (form: Form) =>
  form.noteOpen && chosenPreference(form) ? form.note.trim() : ''

/** 경험을 썼으면 기억해도 되는지 먼저 확인한다. */
export const needsAnswer = (form: Form) => !!noteOf(form) && form.remember === null

/** 저장할 방식. 경험을 썼으면 기억해 달라고 답했을 때만 저장한다. */
export const preferenceOf = (form: Form) =>
  noteOf(form) && form.remember !== 'yes' ? '' : chosenPreference(form)
