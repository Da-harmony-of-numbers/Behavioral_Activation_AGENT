export function localDay(timeZone: string, date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(date)
}

export function addDays(day: string, count: number) {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

export function dayLabel(day: string, today: string) {
  if (day === today) return '오늘'
  if (day === addDays(today, 1)) return '내일'
  if (day === addDays(today, -1)) return '어제'
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${day}T12:00:00Z`))
}
