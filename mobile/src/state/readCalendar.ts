import { EntityTypes, getCalendars, listEvents, requestCalendarPermissions } from 'expo-calendar';
import type { ExternalEvent } from './schedule';

export async function readCalendar(day: Date): Promise<ExternalEvent[] | null> {
  const permission = await requestCalendarPermissions();
  if (!permission.granted)
    throw new Error('캘린더 접근 권한을 확인하거나 바쁜 시간을 직접 등록해 주세요.');
  const calendars = await getCalendars(EntityTypes.EVENT);
  if (!calendars.length) return [];
  const start = new Date(day);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const events = await listEvents(calendars, start, end);
  return events
    .filter(
      (e) =>
        e.status !== 'canceled' &&
        e.availability !== 'free' &&
        new Date(e.endDate).getTime() > new Date(e.startDate).getTime(),
    )
    .map((e) => ({
      title: e.title || '일정',
      start: new Date(e.startDate).toISOString(),
      end: new Date(e.endDate).toISOString(),
    }));
}
