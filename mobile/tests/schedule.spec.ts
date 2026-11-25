import { expect, test } from '@playwright/test';
import { readIcsDay } from '../src/state/icsDay';
import { dayWindow } from '../src/state/schedule';

test('겹치는 종일 일정과 반복 일정 중 실제로 바쁜 시간만 가져온다', () => {
  const src = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Activator//Test//KO',
    'BEGIN:VEVENT',
    'UID:series',
    'DTSTART:20261124T090000',
    'DTEND:20261124T100000',
    'RRULE:FREQ=DAILY;COUNT=3',
    'SUMMARY:수업',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:series',
    'RECURRENCE-ID:20261125T090000',
    'STATUS:CANCELLED',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:trip',
    'DTSTART;VALUE=DATE:20261124',
    'DTEND;VALUE=DATE:20261126',
    'SUMMARY:출장',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:free',
    'DTSTART:20261125T140000',
    'DTEND:20261125T143000',
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  expect(readIcsDay(src, new Date(2026, 10, 25)).map((e) => e.title)).toEqual(['출장']);
  expect(readIcsDay(src, new Date(2026, 10, 26)).map((e) => e.title)).toEqual(['수업']);
});

test('가용 구간을 저장하기 전에 뒤바뀐 시각과 잘못된 날짜를 확인한다', () => {
  expect(dayWindow('2026-11-25', '09:20', '09:00')).toBeNull();
  expect(dayWindow('2026-02-30', '09:00', '10:00')).toBeNull();
  expect(dayWindow('2026-11-25', '09:00', '10:00')).toBeTruthy();
});
