import type { Schema } from '../api/client';
import { localDay, localTime } from './lifeAreas';

export function dayWindow(day: string, from: string, to: string): Schema['Window'] | null {
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!valid.test(from) || !valid.test(to) || from >= to) return null;
  const start = new Date(day + 'T' + from + ':00');
  const end = new Date(day + 'T' + to + ':00');
  if (!Number.isFinite(+start) || !Number.isFinite(+end)) return null;
  if (
    localTime(start).slice(0, 16) !== day + 'T' + from ||
    localTime(end).slice(0, 16) !== day + 'T' + to
  )
    return null;
  return { start: localTime(start), end: localTime(end) };
}

export function firstDayContext(profile: Schema['ValueProfile'], day: string) {
  const slot = profile.availability;
  const windows = slot && localDay(new Date(slot.start)) === day ? [slot] : [];
  const task = profile.first_task;
  return {
    profile: {
      values: [profile.value ?? ''],
      preferences: profile.preference ? [profile.preference] : [],
      routines: profile.routine ? [profile.routine] : [],
    },
    tasks: task?.occurrence === day ? [task] : [],
    windows,
    calendar_known: windows.length > 0,
  };
}
export type ExternalEvent = { title: string; start: string; end: string };
