import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Page } from '../components/Page';
import { SupportCard } from '../components/SupportCard';
import { Voice } from '../components/Scene';
import { Button, Card, TextField } from '../components/ui';
import { useSession } from '../state/SessionProvider';
import { ui } from '../theme';
export default function Support() {
  const { state, mode, showScenario, returnFromSupport, busy, helpBusy } = useSession();
  const [message, setMessage] = useState('');
  return (
    <Page title="지원" back={!state?.support_hold}>
      {!!state?.support_reason && <Text style={ui.body}>{state.support_reason}</Text>}
      <SupportCard />
      <Card>
        <Text style={ui.subheading}>믿을 수 있는 사람과 함께</Text>
        <Text style={ui.body}>가까운 사람이나 담당 상담자에게 지금 필요한 도움을 전해보세요.</Text>
        <Voice>“지금 혼자 있기 어려워요. 잠시 함께해 줄 수 있나요?”</Voice>
      </Card>
      {mode === 'api' && state?.support_hold && (
        <Card>
          <TextField
            label="지금의 상황"
            value={message}
            onChangeText={setMessage}
            placeholder="이제 괜찮아요. 다시 계획하고 싶어요."
            multiline
          />
          <Button
            label="이 내용으로 다시 시작하기"
            disabled={!message.trim() || busy || helpBusy}
            onPress={() =>
              void returnFromSupport(message).then((ok) => {
                if (ok) router.navigate('/goals');
              })
            }
          />
        </Card>
      )}
      {mode === 'preview' && state?.support_hold && (
        <Button
          label="예시 지원 화면 마치기"
          variant="ghost"
          onPress={async () => {
            await showScenario('draft');
            router.navigate('/');
          }}
        />
      )}
    </Page>
  );
}
