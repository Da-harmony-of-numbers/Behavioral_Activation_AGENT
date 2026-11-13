export const outcomes: Record<string, string> = {
  COMPLETED: '완료',
  PARTIAL: '조금 했어요',
  NOT_COMPLETED: '하지 못했어요',
  PAUSED: '쉬었어요',
};
export function dateLabel(date: string) {
  return new Date(date).toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  });
}
