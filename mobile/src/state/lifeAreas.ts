import type { Schema } from '../api/client';

export type LifeArea = Schema['HabitEntry']['area'];
export const areas: Record<
  LifeArea,
  { label: string; hint: string; question: string; scene: string; values: string[] }
> = {
  RELATIONSHIPS: {
    label: '사람과의 관계',
    hint: '가족, 친구, 연인과 함께하는 일',
    question: '사람들과 어떤 관계를 가꾸고 싶나요?',
    scene: '최근 누군가와 함께한 시간 중 기억나는 순간이 있나요?',
    values: [
      '먼저 안부를 건네는 사람이 되고 싶어요.',
      '함께 있을 때 상대의 이야기를 잘 듣고 싶어요.',
      '고마운 마음을 미루지 않고 표현하고 싶어요.',
    ],
  },
  EDUCATION_CAREER: {
    label: '배움과 일',
    hint: '공부, 일, 앞으로 배우고 싶은 것',
    question: '배움과 일에서 어떤 태도를 지키고 싶나요?',
    scene: '최근 더 알아보고 싶어서 잠깐 멈춰 본 게 있었나요?',
    values: [
      '작은 호기심이라도 직접 찾아보며 배우고 싶어요.',
      '완벽하지 않아도 끝까지 마무리하고 싶어요.',
      '내 속도를 지키며 꾸준히 실력을 쌓고 싶어요.',
    ],
  },
  RECREATION: {
    label: '취미와 여가',
    hint: '재미있거나 편안해서 하는 일',
    question: '쉬는 시간을 어떻게 보내고 싶나요?',
    scene: '최근 잠깐이라도 즐거웠던 순간이 있었나요?',
    values: [
      '마음 편히 쉬고 즐기는 시간을 갖고 싶어요.',
      '결과보다 과정이 재미있는 일을 하고 싶어요.',
      '내 취향을 조금씩 발견하고 싶어요.',
    ],
  },
  MIND_BODY_SPIRIT: {
    label: '몸과 마음 돌보기',
    hint: '몸의 건강, 마음의 안정, 영적 생활',
    question: '내 몸과 마음을 어떻게 대하고 싶나요?',
    scene: '최근 몸이나 마음의 상태를 알아차린 순간이 있었나요?',
    values: [
      '피곤할 때 내 상태를 먼저 살피고 싶어요.',
      '몸이 개운한 일상을 가꾸고 싶어요.',
      '흔들리는 날에도 내 마음을 다정하게 다독이고 싶어요.',
    ],
  },
  DAILY_RESPONSIBILITIES: {
    label: '일상 돌보기',
    hint: '식사 준비, 집안일, 생활 속 책임',
    question: '매일의 생활을 어떤 분위기로 만들고 싶나요?',
    scene: '최근 집이나 일터에서 자주 반복한 일이 있나요?',
    values: [
      '머무는 공간을 단정하고 편안하게 유지하고 싶어요.',
      '생활 속 일들을 부담 없이 챙기고 싶어요.',
      '하루의 시작과 끝을 내 리듬대로 정돈하고 싶어요.',
    ],
  },
};

export function localDay(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
export function practiceDay(plan: Schema['GoalPlan'], step: Schema['ScheduledStep']) {
  return step.start ? localDay(new Date(step.start)) : plan.mission_day;
}

export function localTime(d: Date) {
  const offset = -d.getTimezoneOffset();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    new Date(d.getTime() + offset * 60000).toISOString().slice(0, -1) +
    (offset >= 0 ? '+' : '-') +
    pad(Math.floor(Math.abs(offset) / 60)) +
    ':' +
    pad(Math.abs(offset) % 60)
  );
}
