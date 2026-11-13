import { useState } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { space } from '../design';
import { useSession } from '../state/SessionProvider';
import { colors, ui } from '../theme';
import { Icon } from './Icon';
import { Alert, Button, Card, ChoiceChips, Rating, Sheet } from './ui';
const barriers = ['시간이 부족해요', '부담이 커요', '상황이 달라졌어요'];
export function DifficultySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { adjust, unavailable } = useSession();
  const [barrier, setBarrier] = useState('');
  const choose = async (choice: 'REST' | 'SCALE_DOWN' | 'CHANGE') => {
    if (await adjust(choice, barrier)) onClose();
  };
  return (
    <Sheet title="지금은 어떤 쪽이 편할까요?" visible={visible} onClose={onClose}>
      <Text style={ui.body}>오늘의 여건에 맞춰 바꿔도 괜찮아요.</Text>
      <Text style={ui.caption}>걸렸던 점이 있다면 골라주세요. 건너뛰어도 좋아요.</Text>
      <ChoiceChips
        options={barriers.map((t) => ({ value: t, label: t }))}
        value={barrier}
        onChange={(t) => setBarrier(barrier === t ? '' : t)}
      />
      <View style={{ gap: space.sm, marginTop: space.sm }}>
        <Button
          label="더 작게 해보기"
          disabled={unavailable}
          onPress={() => void choose('SCALE_DOWN')}
        />
        <Button
          label="오늘은 쉬기"
          variant="secondary"
          disabled={unavailable}
          onPress={() => void choose('REST')}
        />
        <Button
          label="다른 활동 고르기"
          variant="secondary"
          disabled={unavailable}
          onPress={() => void choose('CHANGE')}
        />
      </View>
    </Sheet>
  );
}
export function Reflection({ eventId }: { eventId: string }) {
  const { state, editRecord, unavailable } = useSession();
  const record = state?.history.find((h) => h.event_id === eventId);
  const [pleasure, setPleasure] = useState<number | null>(record?.details?.pleasure ?? null);
  const [importance, setImportance] = useState<number | null>(record?.details?.importance ?? null);
  const [saved, setSaved] = useState(false);
  if (!record) return null;
  return (
    <Card testID="reflection-card">
      <View style={[ui.row, { flexWrap: 'nowrap' }]}>
        <Icon name="book" size={20} color={colors.success} />
        <Text style={ui.subheading}>어떤 경험이었나요?</Text>
      </View>
      <Text style={ui.caption}>떠오르는 만큼만 남겨도 좋아요.</Text>
      {saved ? (
        <Alert tone="success" message="기록장에 잘 남겨뒀어요." />
      ) : (
        <>
          <Rating label="즐거움" value={pleasure} onChange={setPleasure} />
          <Rating label="중요도" value={importance} onChange={setImportance} />
          <Button
            label="회고 남기기"
            disabled={unavailable || (pleasure === null && importance === null)}
            onPress={() =>
              void editRecord(eventId, record.outcome, {
                barrier: '',
                ...record.details,
                pleasure,
                importance,
              }).then((ok) => {
                if (ok) setSaved(true);
              })
            }
          />
        </>
      )}
      <Button
        label={saved ? '기록장 보기' : '지금은 건너뛰기'}
        variant="ghost"
        icon="arrow"
        onPress={() => router.navigate('/history')}
      />
    </Card>
  );
}
