import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import type { Schema } from '../api/client';
import { Page } from '../components/Page';
import { dateLabel, outcomes } from '../components/format';
import { Button, ChoiceChips, Divider, Rating, TextField } from '../components/ui';
import { space } from '../design';
import { useSession } from '../state/SessionProvider';
import { ui } from '../theme';
type Outcome = Schema['HistoryItem']['outcome'];
export default function RecordDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useSession();
  return <RecordEditor key={`${state?.session_id ?? 'loading'}:${id}`} />;
}
function RecordEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, editRecord, unavailable } = useSession();
  const record = state?.history.find((h) => h.event_id === id);
  const [outcome, setOutcome] = useState<Outcome>(record?.outcome ?? 'COMPLETED');
  const [pleasure, setPleasure] = useState<number | null>(record?.details?.pleasure ?? null);
  const [importance, setImportance] = useState<number | null>(record?.details?.importance ?? null);
  const [mood, setMood] = useState<number | null>(record?.details?.mood_after ?? null);
  const [barrier, setBarrier] = useState(record?.details?.barrier ?? '');
  const crumbs = [{ label: '기록장', onPress: () => router.navigate('/history') }];
  if (!record)
    return (
      <Page title="기록 상세" back breadcrumbs={[...crumbs, { label: '기록 상세' }]}>
        <Text style={ui.body}>기록장을 다시 열어 경험을 골라주세요.</Text>
        <Button label="기록장으로" onPress={() => router.replace('/history')} />
      </Page>
    );
  return (
    <Page title="기록 상세" back breadcrumbs={[...crumbs, { label: dateLabel(record.created_at) }]}>
      <View style={{ gap: space.sm }}>
        <Text style={ui.title}>{record.title}</Text>
        <Text style={ui.body}>남겨둔 경험을 편하게 고칠 수 있어요.</Text>
      </View>
      <View style={{ gap: space.sm }}>
        <Text style={ui.label}>어디까지 해봤나요?</Text>
        <ChoiceChips
          options={Object.entries(outcomes).map(([value, label]) => ({ value, label }))}
          value={outcome}
          onChange={(key) => setOutcome(key as Outcome)}
        />
      </View>
      <Divider />
      <Rating label="즐거움" value={pleasure} onChange={setPleasure} />
      <Rating label="중요도" value={importance} onChange={setImportance} />
      <Rating label="활동 뒤 기분" value={mood} onChange={setMood} />
      <TextField
        label="기억해 두고 싶은 점"
        placeholder="어떤 점이 편하거나 어려웠나요?"
        multiline
        maxLength={500}
        value={barrier}
        onChangeText={setBarrier}
      />
      <Button
        label="수정한 기록 저장"
        disabled={unavailable}
        onPress={() =>
          void editRecord(record.event_id, outcome, {
            ...record.details,
            pleasure,
            importance,
            mood_after: mood,
            barrier,
          }).then((ok) => {
            if (ok) router.back();
          })
        }
      />
    </Page>
  );
}
