import { describe, expect, it } from 'vitest'
import { type Profile } from '@/features/game/schemas'
import { AREAS } from './areas'
import { looksLikeAction } from './looks-like-action'
import * as f from './profile-form'

const profile: Profile = {
  name: '민',
  routine: '저녁 산책 뒤',
  area: 'RELATIONSHIPS',
  value: '고마운 마음을 자주 표현하고 싶어요.',
  preference: '짧은 글로 전하기',
  actionCandidate: '엄마에게 문자하기',
}

describe('프로필 입력', () => {
  it('저장한 값을 그대로 다시 채운다', () => {
    const form = f.formOf(profile)
    expect(form).toMatchObject({ routineChoice: f.CUSTOM, valueChoice: f.CUSTOM })
    expect(f.routineOf(form)).toBe(profile.routine)
    expect(f.valueOf(form)).toBe(profile.value)
    expect(f.preferenceOf(form)).toBe(profile.preference)
    expect(form.actionCandidate).toBe(profile.actionCandidate)
  })

  it('영역을 바꾸면 이전 영역에서 정한 값이 남지 않는다', () => {
    const form = { ...f.formOf(profile), ...f.changeArea('RECREATION') }
    expect([f.valueOf(form), f.preferenceOf(form), form.actionCandidate]).toEqual(['', '', ''])
    expect([form.name, f.routineOf(form)]).toEqual(['민', '저녁 산책 뒤'])
  })

  it('경험을 쓰면 기억해도 된다고 답한 방식만 저장한다', () => {
    const form = { ...f.formOf(profile), noteOpen: true, note: '문자로 고맙다고 했어요' }
    expect(f.needsAnswer(form)).toBe(true)
    expect(f.preferenceOf(form)).toBe('')
    expect(f.preferenceOf({ ...form, remember: 'no' })).toBe('')
    expect(f.preferenceOf({ ...form, remember: 'yes' })).toBe('짧은 글로 전하기')
    // 경험칸을 닫으면 쓴 글을 보내지 않고, 고른 방식은 그대로 저장한다.
    const closed = { ...form, noteOpen: false }
    expect([f.noteOf(closed), f.preferenceOf(closed)]).toEqual(['', '짧은 글로 전하기'])
  })

  it('아직 잘 모르겠다고 하면 방식을 비워 둔다', () => {
    const form = {
      ...f.formOf(profile),
      preferenceChoice: f.UNSURE,
      preferenceText: '전에 쓴 글',
    }
    expect([f.preferenceOf(form), f.needsAnswer(form)]).toEqual(['', false])
  })
})

describe('looksLikeAction', () => {
  it.each(['매일 30분 걷기', '책 두 쪽 읽기.', '하루에 물 3잔 마시고 싶어요', '방 정리하기'])(
    '행동으로 본다: %s',
    (text) => expect(looksLikeAction(text)).toBe(true),
  )

  it.each(['나를 다정하게 대하고 싶어요.', '편안한 분위기', '서로 나누는 이야기', '', '  '])(
    '행동으로 보지 않는다: %s',
    (text) => expect(looksLikeAction(text)).toBe(false),
  )

  it('예시 문장은 행동으로 보지 않는다', () => {
    const examples = Object.values(AREAS).flatMap((area) => area.values)
    expect(examples.filter(looksLikeAction)).toEqual([])
  })
})
