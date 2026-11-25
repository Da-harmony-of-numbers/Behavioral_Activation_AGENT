import ICAL from 'ical.js';
import type { ExternalEvent } from './schedule';

export function readIcsDay(input: string, selected: Date): ExternalEvent[] {
  const calendar = new ICAL.Component(ICAL.parse(input));
  if (calendar.name !== 'vcalendar') throw new Error('iCalendar 파일을 선택해 주세요.');
  const day = new Date(selected);
  day.setHours(0, 0, 0, 0);
  const end = new Date(day);
  end.setDate(end.getDate() + 1);
  const components = calendar.getAllSubcomponents('vevent');
  const result: ExternalEvent[] = [];
  let remaining = 60000;
  const append = (event: ICAL.Event, from: ICAL.Time, to: ICAL.Time) => {
    if (
      event.component.getFirstPropertyValue('status') === 'CANCELLED' ||
      event.component.getFirstPropertyValue('transp') === 'TRANSPARENT'
    )
      return;
    const a = from.toJSDate(),
      b = to.toJSDate();
    if (a < end && b > day && b > a)
      result.push({ title: event.summary || '일정', start: a.toISOString(), end: b.toISOString() });
  };
  for (const c of components) {
    for (const key of ['dtstart', 'dtend', 'recurrence-id']) {
      const tz = c.getFirstProperty(key)?.getParameter('tzid');
      if (
        typeof tz === 'string' &&
        tz !== 'UTC' &&
        tz !== Intl.DateTimeFormat().resolvedOptions().timeZone &&
        !calendar.getTimeZoneByID(tz)
      )
        throw new Error('시간대 정의가 빠진 일정 파일이에요. 시간대를 포함해 다시 내보내 주세요.');
    }
    if (c.getFirstPropertyValue('status') === 'CANCELLED' || !c.hasProperty('dtstart')) continue;
    const event = new ICAL.Event(c, { exceptions: [] });
    if (!event.isRecurring() || event.isRecurrenceException()) {
      append(event, event.startDate, event.endDate);
      continue;
    }
    const exceptions = new Set(
      components
        .filter(
          (e) => e.getFirstPropertyValue('uid') === event.uid && e.hasProperty('recurrence-id'),
        )
        .map((e) => String(e.getFirstPropertyValue('recurrence-id'))),
    );
    const iterator = event.iterator();
    for (let time = iterator.next(); time && time.toJSDate() < end; time = iterator.next()) {
      if (--remaining < 0)
        throw new Error('반복 일정이 너무 많아요. 더 짧은 기간으로 내보내 주세요.');
      if (exceptions.has(time.toString())) continue;
      const to = time.clone();
      to.addDuration(event.duration);
      append(event, time, to);
    }
  }
  return result;
}
