import { useState } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Page } from '../components/Page';
import {
  Alert,
  Bars,
  Button,
  Card,
  DataTable,
  Rating,
  SegmentedTabs,
  StatTile,
  TextField,
} from '../components/ui';
import { space } from '../design';
import { useSession } from '../state/SessionProvider';
import { colors, ui } from '../theme';
const localDay = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
export default function Journal() {
  const { state, experience, checkin, weekly, unavailable } = useSession();
  const [mood, setMood] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  const [chart, setChart] = useState<'activity' | 'mood'>('activity');
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    return d;
  });
  const recent =
    state?.history.filter((h) =>
      days.some((d) => localDay(d) === localDay(new Date(h.created_at))),
    ) ?? [];
  const count = (outcome: string) => recent.filter((h) => h.outcome === outcome).length;
  const average = (field: 'pleasure' | 'importance') => {
    const scores = recent.flatMap((h) => (h.details?.[field] != null ? [h.details[field]!] : []));
    return scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '—';
  };
  const activity = days.map((d) => {
    const n = recent.filter((h) => localDay(new Date(h.created_at)) === localDay(d)).length;
    return {
      label: `${d.getDate()}`,
      value: n,
      accessibilityLabel: `${d.getMonth() + 1}월 ${d.getDate()}일 기록 ${n}개`,
    };
  });
  const moods = days.map((d) => {
    const c = experience.checkins.find((c) => localDay(new Date(c.created_at)) === localDay(d));
    return {
      label: `${d.getDate()}`,
      value: c?.mood ?? null,
      accessibilityLabel: `${d.getMonth() + 1}월 ${d.getDate()}일 기분 ${c?.mood ?? '미기록'}`,
    };
  });
  return (
    <Page
      title="주간 일기장"
      back
      breadcrumbs={[
        { label: '기록장', onPress: () => router.navigate('/history') },
        { label: '주간 일기장' },
      ]}
    >
      <Text style={ui.body}>최근 7일의 경험을 천천히 살펴봐요.</Text>
      <View style={[ui.row, { gap: space.lg, alignItems: 'flex-start' }]}>
        <StatTile
          value={recent.length}
          label="이번 주 함께 남긴 경험"
          hint={`완료 ${count('COMPLETED')}, 조금 해봄 ${count('PARTIAL')}, 쉼 ${count('PAUSED')}`}
        />
        <StatTile value={average('pleasure')} label="즐거움 평균" hint="5점 만점" />
        <StatTile value={average('importance')} label="중요도 평균" hint="5점 만점" />
      </View>
      <View style={{ gap: space.lg }}>
        <SegmentedTabs
          items={[
            { key: 'activity', label: '날짜별 활동' },
            { key: 'mood', label: '기분 흐름' },
          ]}
          value={chart}
          onChange={setChart}
        />
        {chart === 'activity' ? (
          <Bars data={activity} max={Math.max(3, ...activity.map((a) => a.value))} />
        ) : (
          <>
            <Text style={ui.caption}>1은 낮음, 5는 높음. 기록하지 않은 날은 —</Text>
            <Bars data={moods} max={5} color={colors.accent} />
          </>
        )}
      </View>
      <Card>
        <Text style={ui.subheading}>지금 기분과 에너지</Text>
        <Rating label="지금 기분" value={mood} onChange={setMood} />
        <Rating label="지금 에너지" value={energy} onChange={setEnergy} />
        <TextField
          accessibilityLabel="오늘의 한 줄"
          placeholder="한 줄을 남겨도 좋아요"
          multiline
          maxLength={500}
          value={note}
          onChangeText={setNote}
        />
        <Button
          label="기분과 에너지 저장"
          disabled={unavailable || (mood === null && energy === null && !note.trim())}
          onPress={() =>
            void checkin(mood, energy, note).then((ok) => {
              if (ok) setSaved(true);
            })
          }
        />
        {saved && <Alert tone="success" message="오늘의 여건을 남겼어요." />}
      </Card>
      <Card variant="filled">
        <Text style={ui.subheading}>다음 작은 걸음</Text>
        {experience.weekly ? (
          <>
            <Text style={ui.body}>{experience.weekly.summary}</Text>
            <Text style={ui.body}>{experience.weekly.reason}</Text>
            <Button
              label="다음 활동 초안 보기"
              icon="arrow"
              disabled={unavailable}
              onPress={() =>
                void weekly(experience.weekly?.adjustment ?? 'MAINTAIN').then((ok) => {
                  if (ok) router.navigate('/');
                })
              }
            />
          </>
        ) : (
          <Button
            label="이번 주 돌아보기"
            variant="secondary"
            disabled={unavailable || !recent.length}
            onPress={() => void weekly()}
          />
        )}
      </Card>
      {!!experience.assessments.length && (
        <DataTable
          caption="PHQ-9 기록"
          columns={[
            { key: 'date', title: '날짜', flex: 2 },
            { key: 'total', title: '합계 (27점 만점)', align: 'right' },
          ]}
          rows={experience.assessments.slice(0, 4).map((a) => ({
            key: a.id,
            cells: { date: new Date(a.created_at).toLocaleDateString('ko-KR'), total: a.total },
          }))}
        />
      )}
    </Page>
  );
}
