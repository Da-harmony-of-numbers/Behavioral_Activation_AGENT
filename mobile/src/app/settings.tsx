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
  const { settings, experience, updateSettings, device, setDevice, mode, setMode, unavailable } =
    useSession();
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
          title="나의 가치와 여건"
          description="오늘 편한 활동의 기준"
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
        <SectionTitle title="클리커" />
        <Text style={ui.body}>
          {mode === 'preview'
            ? device
              ? '예시 클리커가 연결됐어요.'
              : '앱으로 함께하고 있어요.'
            : '앱의 완료 버튼으로 기록할 수 있어요.'}
        </Text>
        {mode === 'preview' && (
          <Button
            label={device ? '예시 클리커 연결 해제' : '예시 클리커 연결하기'}
            variant="secondary"
            inline
            onPress={() => setDevice(!device)}
          />
        )}
        <Text style={ui.caption}>클리커는 내가 정한 활동의 완료를 알려줘요.</Text>
      </View>
      <View style={{ gap: space.lg }}>
        <SectionTitle title="활동 알림" />
        <SwitchRow
          label="활동 알림 선호"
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
          label="알림 선호 저장"
          variant="secondary"
          inline
          disabled={unavailable || time === settings.reminder_time}
          onPress={() =>
            void updateSettings({ reminder_time: time }).then((ok) => {
              if (ok) toast.show('알림 선호를 저장했어요.', { tone: 'success' });
            })
          }
        />
      </View>
      <View>
        <SectionTitle title="마음 살피기" />
        <ListRow
          title="PHQ-9 마음 살펴보기"
          description="최근 2주를 돌아보는 선택형 설문"
          leading="heart"
          badge={experience.phq9_due ? '권장' : undefined}
          onPress={() => router.navigate('/assessment')}
        />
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
          value={mode}
          onChange={setMode}
        />
        <Text style={ui.caption}>
          알림은 선호와 예약 의도를 검토해요. 실제 푸시와 BLE 기기 연결은 통합 단계에서 검증해요.
        </Text>
        <ListRow
          title="개발 도구"
          description="화면 상태 · 가상 클리커 · 실행 기록"
          divider={false}
          onPress={() => router.navigate('/workflow')}
        />
      </View>
    </Page>
  );
}
