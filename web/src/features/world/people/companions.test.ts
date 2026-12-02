import { describe, expect, it } from 'vitest'
import { DEFAULT_STYLE } from './looks'
import { companionFor } from './companions'
import { type Companion, planMark, titleKey } from './people-store'

const companion = (title: string, planIds: string[]): Companion => ({
  id: titleKey(title),
  planIds,
  name: '보리',
  role: '책방 지기',
  greeting: '같이 해요.',
  style: DEFAULT_STYLE,
})

describe('미션 동료 잇기', () => {
  it('처음 보는 미션이면 새 동료를 만든다', () => {
    expect(companionFor([], [], '책 펴기', 'p1')).toEqual({
      kind: 'create',
      id: titleKey('책 펴기'),
    })
  })

  it('같은 계획의 다음 단계는 제목이 달라도 같은 동료에게 잇는다', () => {
    const bori = companion('책 펴기', ['p1'])
    expect(companionFor([bori], [], '한 쪽 읽기', 'p1')).toEqual({ kind: 'link', id: bori.id })
  })

  it('날마다 새로 생기는 습관 계획은 제목으로 같은 동료에게 잇는다', () => {
    const bori = companion('책 펴기', ['p1'])
    expect(companionFor([bori], [], '책 펴기', 'p2')).toEqual({ kind: 'link', id: bori.id })
  })

  it('보낸 동료는 다음 단계에서도, 다음 날에도 다시 만들지 않는다', () => {
    const dismissed = [titleKey('책 펴기'), planMark('p1')]
    expect(companionFor([], dismissed, '한 쪽 읽기', 'p1').kind).toBe('skip')
    expect(companionFor([], dismissed, '책 펴기', 'p2').kind).toBe('skip')
  })
})
