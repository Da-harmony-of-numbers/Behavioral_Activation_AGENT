import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { useSession } from '../state/SessionProvider';
import { readCalendar } from '../state/readCalendar';
import type { ExternalEvent } from '../state/schedule';
import { ui } from '../theme';
import { Button } from './ui';

export function CalendarImport({ day }: { day: Date }) {
  const { goalCalendar, state, unavailable } = useSession();
  const [events, setEvents] = useState<ExternalEvent[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const busy = state?.goal_workspace?.busy_windows ?? [];
  const load = async () => {
    setLoading(true);
    setEvents([]);
    setMessage('');
    try {
      const items = await readCalendar(day);
      if (items) {
        setEvents(items.sort((a, b) => a.start.localeCompare(b.start)));
        setMessage(
          items.length ? '바쁜 시간으로 등록할 일정만 골라주세요.' : '이날 가져올 일정이 없어요.',
        );
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '일정을 불러오지 못했어요.');
    } finally {
      setLoading(false);
    }
  };
  const save = async (e: ExternalEvent) => {
    if (!state || unavailable) return;
    setLoading(true);
    try {
      const id = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        [state.session_id, e.start, e.end].join('/'),
      );
      const ok = await goalCalendar({
        request_id: Crypto.randomUUID(),
        event_id: 'external-' + id,
        window: { start: e.start, end: e.end },
      });
      if (!ok) setMessage('등록 상태를 확인한 뒤 다시 시도해 주세요.');
    } catch {
      setMessage('일정을 등록하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  };
  return (
    <View style={ui.stack}>
      <Button
        variant="secondary"
        disabled={loading || !!unavailable}
        label={Platform.OS === 'web' ? '캘린더 파일(.ics) 열기' : '기기 캘린더에서 가져오기'}
        onPress={() => void load()}
      />
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={ui.caption}>
          {message}
        </Text>
      )}
      {events.map((e, i) => {
        const registered = busy.some(
          (b) =>
            Date.parse(b.start) === Date.parse(e.start) && Date.parse(b.end) === Date.parse(e.end),
        );
        const fmt = (s: string) =>
          new Date(s).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
        return (
          <Button
            key={e.start + i}
            variant="ghost"
            disabled={registered || loading || !!unavailable}
            label={
              e.title +
              ' · ' +
              fmt(e.start) +
              '–' +
              fmt(e.end) +
              (registered ? ' · 등록됨' : ' · 등록')
            }
            onPress={() => void save(e)}
          />
        );
      })}
    </View>
  );
}
