import { readIcsDay } from './icsDay';
import type { ExternalEvent } from './schedule';

export function readCalendar(day: Date): Promise<ExternalEvent[] | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ics,text/calendar';
    input.oncancel = () => resolve(null);
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      if (file.size > 2_000_000) return reject(new Error('2MB 이하의 일정 파일을 선택해 주세요.'));
      try {
        resolve(readIcsDay(await file.text(), day));
      } catch (error) {
        reject(error);
      }
    };
    input.click();
  });
}
