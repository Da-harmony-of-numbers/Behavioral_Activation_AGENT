import { usePersistentDraft } from '../state/usePersistentDraft';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import type { Profile } from '../api/client';
import { Page } from '../components/Page';
import { ProgressMark } from '../components/ProgressMark';
import { Stage } from '../components/Scene';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  ChoiceChips,
  RadioGroup,
  Rating,
  StepIndicator,
  SwitchRow,
  TextField,
} from '../components/ui';
import { space } from '../design';
import { useSession } from '../state/SessionProvider';
import { valueAreas } from '../state/preview';
import { colors, ui } from '../theme';
import { ValueOnboarding } from '../components/ValueOnboarding';
export default function Onboarding() {
  const { mode, state } = useSession();
  return mode === 'api' ? <ValueOnboarding key={state?.session_id} /> : <PetOnboarding />;
}
function PetOnboarding() {
  const { settings, state, updateSettings, intake, unavailable, mode } = useSession();
  const { draft, update, clear, ready, error } = usePersistentDraft(
    state ? `onboarding:${mode}:${state.session_id}` : null,
    {
      step: 0,
      name: settings.pet_name,
      tone: settings.tone,
      routine: '',
      preference: '',
      values: ['health'] as Profile['values'],
      energy: null as number | null,
      minutes: 5,
      goal: '',
      notify: settings.notification_enabled,
    },
  );
  const { step, name, tone, values, energy, minutes, goal, notify } = draft;
  const setStep = (step: number) => update({ step });
  const setName = (name: string) => update({ name });
  const setTone = (tone: typeof settings.tone) => update({ tone });
  const setValues = (values: Profile['values']) => update({ values });
  const setEnergy = (energy: number | null) => update({ energy });
  const setMinutes = (minutes: number) => update({ minutes });
  const setGoal = (goal: string) => update({ goal });
  const setNotify = (notify: boolean) => update({ notify });
  const finish = async () => {
    const saved = await updateSettings({
      pet_name: name.trim() || '느루',
      tone,
      notification_enabled: notify,
      onboarding_complete: true,
    });
    if (
      saved &&
      (await intake({
        values,
        energy,
        available_minutes: minutes,
        place: '집',
        goal:
          goal.trim() ||
          `${valueAreas.find((v) => v.value === values[0])?.label}를 위한 작은 시간을 갖고 싶어요`,
      }))
    ) {
      await clear();
      router.replace('/');
    }
  };
  return (
    <Page title="우리의 첫 만남" back>
      {error && <Alert tone="error" message={error} />}
      <StepIndicator step={step + 1} total={3} caption="나중에 설정에서 바꿀 수 있어요" />
      {step === 0 ? (
        <>
          <>
            <Stage height={200} id="onboarding">
              <ProgressMark size={150} />
            </Stage>
            <Text style={ui.title}>어떻게 불러주면 좋을까요?</Text>
            <TextField label="친구의 이름" value={name} onChangeText={setName} maxLength={20} />
            <RadioGroup
              label="함께할 말투"
              value={tone}
              onChange={setTone}
              options={[
                { value: 'calm', label: '차분하게', description: '지금 편한 만큼만 함께해요.' },
                {
                  value: 'friendly',
                  label: '다정하게',
                  description: '작은 일부터 같이 해볼까요?',
                },
              ]}
            />
          </>
        </>
      ) : step === 1 ? (
        <>
          <Text style={ui.title}>어떤 일상이 소중한가요?</Text>
          <Text style={ui.body}>마음이 가는 영역을 하나 이상 골라주세요.</Text>
          <View>
            {valueAreas.map((v, i) => (
              <View
                key={v.value}
                style={i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }}
              >
                <Checkbox
                  label={`${v.symbol}  ${v.label}`}
                  checked={values.includes(v.value)}
                  onChange={(checked) =>
                    setValues(checked ? [...values, v.value] : values.filter((x) => x !== v.value))
                  }
                />
              </View>
            ))}
          </View>
          <TextField
            label="나의 작은 목표"
            placeholder="예: 잠깐 몸을 움직이고 싶어요"
            value={goal}
            onChangeText={setGoal}
            maxLength={200}
          />
          <Rating label="오늘의 에너지" value={energy} onChange={setEnergy} />
          <View style={{ gap: space.sm }}>
            <Text style={ui.label}>지금 편한 시간</Text>
            <ChoiceChips
              options={[2, 5, 10].map((n) => ({ value: n, label: `${n}분` }))}
              value={minutes}
              onChange={setMinutes}
            />
          </View>
        </>
      ) : (
        <>
          <Text style={ui.title}>내게 편한 방식으로 함께해요</Text>
          <Card>
            <SwitchRow
              label="활동 알림 받기"
              description="알림을 받을지 직접 선택해요. 선호 시간은 설정에서 바꿀 수 있어요."
              value={notify}
              onValueChange={setNotify}
            />
          </Card>
        </>
      )}
      {step < 2 ? (
        <Button
          label="다음"
          icon="arrow"
          disabled={!ready || (step === 1 && !values.length)}
          onPress={() => setStep(step + 1)}
        />
      ) : (
        <Button
          label="작은 활동 제안받기"
          disabled={!ready || unavailable}
          onPress={() => void finish()}
        />
      )}
      {step > 0 && <Button label="이전 단계" variant="ghost" onPress={() => setStep(step - 1)} />}
    </Page>
  );
}
