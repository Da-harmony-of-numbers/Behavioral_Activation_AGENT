import type { Area } from '@/features/game/schemas'

type AreaCopy = {
  label: string
  hint: string
  /** 첫 행동을 추천받을 때 묻는 최근의 한 장면 */
  scene: string
  valueQuestion: string
  values: string[]
  preferenceQuestion: string
  preferences: string[]
}

/** 문구는 docs/architecture/profile-values-preferences-ux.md를 따른다. */
export const AREAS: Record<Area, AreaCopy> = {
  RELATIONSHIPS: {
    label: '사람과의 관계',
    hint: '가족, 친구, 연인과 함께하는 일',
    scene: '최근 누군가와 함께한 시간 중 기억나는 순간이 있나요?',
    valueQuestion: '가까운 사람들과 어떤 관계를 가꾸고 싶나요?',
    values: [
      '고마운 마음을 표현하고 싶어요.',
      '서로의 이야기를 편하게 듣고 싶어요.',
      '멀리 있어도 연결되어 있고 싶어요.',
    ],
    preferenceQuestion: '마음을 전할 때 어떤 방식이 편한가요?',
    preferences: ['짧은 글로 전하기', '목소리로 이야기하기', '만났을 때 말하기'],
  },
  EDUCATION_CAREER: {
    label: '배움과 일',
    hint: '공부, 일, 앞으로 배우고 싶은 것',
    scene: '최근 더 알아보고 싶어서 잠깐 멈춰 본 게 있었나요?',
    valueQuestion: '배우거나 일할 때 무엇을 지키고 싶나요?',
    values: [
      '궁금한 건 스스로 알아가고 싶어요.',
      '내 속도로 꾸준히 배우고 싶어요.',
      '배운 것을 실제로 써보고 싶어요.',
    ],
    preferenceQuestion: '궁금한 게 생기면 어떻게 시작하는 게 편한가요?',
    preferences: ['짧은 글 읽기', '예시 먼저 보기', '직접 한 번 해보기'],
  },
  RECREATION: {
    label: '취미와 여가',
    hint: '재미있거나 편안해서 하는 일',
    scene: '최근 잠깐이라도 즐거웠던 순간이 있었나요?',
    valueQuestion: '나를 위한 시간에서 무엇을 느끼고 싶나요?',
    values: [
      '마음 편히 쉬고 싶어요.',
      '좋아하는 일에 푹 빠지고 싶어요.',
      '새로운 취향을 발견하고 싶어요.',
    ],
    preferenceQuestion: '나를 위한 시간이 생기면 무엇부터 해보기 편한가요?',
    preferences: ['집에서 혼자 즐기기', '밖에서 가볍게 둘러보기', '누군가와 함께 해보기'],
  },
  MIND_BODY_SPIRIT: {
    label: '몸과 마음 돌보기',
    hint: '몸의 건강, 마음의 안정, 영적 생활',
    scene: '최근 몸이나 마음의 상태를 알아차린 순간이 있었나요?',
    valueQuestion: '내 몸과 마음을 어떻게 돌보고 싶나요?',
    values: [
      '피곤할 때 내 상태를 먼저 살피고 싶어요.',
      '내 몸에 맞는 리듬을 지키고 싶어요.',
      '힘든 날에도 나를 다정하게 대하고 싶어요.',
    ],
    preferenceQuestion: '잠깐 나를 돌볼 여유가 생기면 어떤 방식이 편한가요?',
    preferences: ['가만히 쉬기', '가볍게 움직이기', '지금 느낌을 글로 적기'],
  },
  DAILY_RESPONSIBILITIES: {
    label: '일상 돌보기',
    hint: '식사 준비, 집안일, 생활 속 책임',
    scene: '최근 집이나 일터에서 자주 반복한 일이 있나요?',
    valueQuestion: '매일 지내는 공간과 생활이 어떠면 좋겠어요?',
    values: [
      '내 공간에서 편안함을 느끼고 싶어요.',
      '하루의 시작을 여유롭게 맞고 싶어요.',
      '생활에 필요한 일을 내 힘으로 챙기고 싶어요.',
    ],
    preferenceQuestion: '생활 속 일을 시작할 때 어떤 방식이 편한가요?',
    preferences: ['눈에 보이는 한 곳부터', '늘 하던 일에 이어서', '순서를 먼저 정하고'],
  },
}
