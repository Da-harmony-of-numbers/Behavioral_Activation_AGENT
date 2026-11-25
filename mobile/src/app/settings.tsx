import { useState } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Page } from '../components/Page';
import {
  Button,
  ChoiceChips,
  ListRow,
  RadioGroup,
  SectionTitle,
  SwitchRow,
  TextField,
  TimePicker,
  useToast,
} from '../components/ui';
import { space } from '../design';
import { useSession } from '../state/SessionProvider';
import { ui } from '../theme';
export default function Settings() {
  const { state, mode } = useSession();
  return <SettingsContent key={`${mode}:${state?.session_id ?? 'loading'}`} />;
}
function SettingsContent() {
  const { settings, updateSettings, mode, setMode, unavailable, ready } = useSession();
  const toast = useToast();
  const [name, setName] = useState(settings.pet_name);
  const [time, setTime] = useState(settings.reminder_time);
  return (
    <Page title="설정" back>
      <View style={{ gap: space.lg }}>
        <SectionTitle title="느루와 함께하기" />
        <TextField label="친구의 이름" value={name} onChangeText={setName} maxLength={20} />
        <RadioGroup
          label="함께할 말투"
          value={settings.tone}
          disabled={unavailable}
          onChange={(t) => void updateSettings({ tone: t })}
          options={[
            { value: 'calm', label: '차분하게' },
            { value: 'friendly', label: '다정하게' },
          ]}
        />
        <Button
          label="이름 저장"
          variant="secondary"
          inline
          disabled={unavailable || !name.trim()}
          onPress={() =>
            void updateSettings({ pet_name: name.trim() }).then((ok) => {
              if (ok) toast.show('이름을 저장했어요.', { tone: 'success' });
            })
          }
        />
        <ListRow
          title="나에게 중요한 것"
          description="선택한 영역과 가치 수정"
          onPress={() => router.navigate('/onboarding')}
        />
      </View>
      <View style={{ gap: space.lg }}>
        <SectionTitle title="편안한 화면" />
        <SwitchRow
          label="움직임 줄이기"
          description="기기의 움직임 줄이기 설정도 함께 따라요."
          value={settings.reduced_motion}
          disabled={unavailable}
          onValueChange={(value) => void updateSettings({ reduced_motion: value })}
        />
      </View>
      <View style={{ gap: space.lg }}>
        <SectionTitle title="활동 알림" />
        <SwitchRow
          label="활동 알림 받기"
          value={settings.notification_enabled}
          disabled={unavailable}
          onValueChange={(value) => void updateSettings({ notification_enabled: value })}
        />
        <TimePicker
          label="선호 시간"
          accessibilityLabel="알림 선호 시간"
          value={time}
          onChange={setTime}
          helper={`조용한 시간은 ${settings.quiet_start}부터 ${settings.quiet_end}까지예요`}
        />
        <Button
          label="알림 시간 저장"
          variant="secondary"
          inline
          disabled={unavailable || time === settings.reminder_time}
          onPress={() =>
            void updateSettings({ reminder_time: time }).then((ok) => {
              if (ok) toast.show('알림 시간을 저장했어요.', { tone: 'success' });
            })
          }
        />
      </View>
      <View>
        <SectionTitle title="마음 살피기" />
        <ListRow
          title="지원 안내"
          leading="heart"
          divider={false}
          onPress={() => router.navigate('/support')}
        />
      </View>
      <View style={{ gap: space.lg }}>
        <SectionTitle title="개발용 영역" />
        <Text style={ui.caption}>
          예시 모드는 합성 데이터를 사용해요. API 모드는 저장된 서버 세션에 연결해요.
        </Text>
        <ChoiceChips
          options={[
            { value: 'preview', label: '예시 모드' },
            { value: 'api', label: 'API 모드' },
          ]}
          disabled={!ready || unavailable}
          value={mode}
          onChange={setMode}
        />
        <Text style={ui.caption}>활동 알림을 받을 시간과 조용한 시간을 설정할 수 있어요.</Text>
        <ListRow
          title="개발 도구"
          description="화면 상태 · 실행 기록"
          divider={false}
          onPress={() => router.navigate('/workflow')}
        />
      </View>
    </Page>
  );
}
