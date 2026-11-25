import { useState } from 'react';
import { Text } from 'react-native';
import { useSession } from '../state/SessionProvider';
import { ui } from '../theme';
import { ActionRow, Button, Card, Rating } from './ui';

export function DailyCheckin() {
  const { experience, checkin, unavailable } = useSession();
  const [energy, setEnergy] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const today = new Date().toLocaleDateString('en-CA');
  const entry = experience.checkins.find(
    (item) => item.local_date === today && item.energy != null,
  );
  if (entry) return <Text style={ui.caption}>오늘 남긴 에너지 · {entry.energy} / 5</Text>;
  if (dismissed) return null;
  return (
    <Card>
      <Text style={ui.subheading}>오늘은 기운이 어느 정도인가요?</Text>
      <Rating label="오늘의 에너지" value={energy} onChange={setEnergy} />
      <ActionRow>
        <Button
          label="에너지 기록하기"
          disabled={unavailable || energy === null}
          onPress={() => void checkin(null, energy)}
        />
        <Button label="에너지 입력 건너뛰기" variant="ghost" onPress={() => setDismissed(true)} />
      </ActionRow>
    </Card>
  );
}
