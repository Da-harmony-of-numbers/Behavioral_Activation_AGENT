import { router } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { CalendarImport } from './CalendarImport';
import { dayWindow } from '../state/schedule';
import { localDay, localTime } from '../state/lifeAreas';
import { ClockPicker } from './ClockPicker';
import { useState } from 'react';
import { Text } from 'react-native';
import { useSession } from '../state/SessionProvider';
import { usePersistentDraft } from '../state/usePersistentDraft';
import { areas, type LifeArea } from '../state/lifeAreas';
import { ui } from '../theme';
import type { IconName } from './Icon';
import { Page } from './Page';
import { ActionRow, Alert, Button, Card, RadioGroup, StepIndicator, TextField } from './ui';

const areaSymbols: Record<LifeArea, IconName> = {
  RELATIONSHIPS: 'people',
  EDUCATION_CAREER: 'study',
  RECREATION: 'leisure',
  MIND_BODY_SPIRIT: 'wellbeing',
  DAILY_RESPONSIBILITIES: 'daily',
};

export function ValueOnboarding() {
  const { state, settings, unavailable, updateSettings, goalCalendar } = useSession();
  const saved = settings.value_profile;
  const { draft, update, clear, ready, error } = usePersistentDraft(
    state ? 'value-profile:' + state.session_id : null,
    {
      step: saved?.status === 'AREA_ONLY' ? 2 : 0,
      routine: saved?.routine ?? '',
      preference: saved?.preference ?? '',
      day: localDay(),
      from:
        saved?.availability && localDay(new Date(saved.availability.start)) === localDay()
          ? localTime(new Date(saved.availability.start)).slice(11, 16)
          : '',
      to:
        saved?.availability && localDay(new Date(saved.availability.start)) === localDay()
          ? localTime(new Date(saved.availability.end)).slice(11, 16)
          : '',
      deadline:
        saved?.first_task?.deadline && saved.first_task.occurrence === localDay()
          ? localTime(new Date(saved.first_task.deadline)).slice(11, 16)
          : '',
      task: saved?.first_task?.occurrence === localDay() ? saved.first_task.title : '',
      busyFrom: '',
      busyTo: '',
      name: saved?.display_name ?? '',
      age: saved?.age?.toString() ?? '',
      gender: saved?.gender ?? '',
      area: saved?.area ?? (null as LifeArea | null),
      value: saved?.value ?? '',
    },
  );
  const [issue, setIssue] = useState('');
  const [loading, setLoading] = useState(false);
  const today = localDay();
  const day = draft.day === today ? draft.day : today;
  const fresh = draft.day === today;
  const from = fresh ? draft.from : '',
    to = fresh ? draft.to : '',
    task = fresh ? draft.task : '',
    deadline = fresh ? draft.deadline : '';
  const setSchedule = (patch: Partial<typeof draft>) =>
    update({
      ...(!fresh
        ? { day: today, from: '', to: '', task: '', deadline: '', busyFrom: '', busyTo: '' }
        : {}),
      ...patch,
    });
  const slot = dayWindow(day, from, to);
  const invalidSlot = !!(from || to) && !slot;
  const busySlot = dayWindow(day, fresh ? draft.busyFrom : '', fresh ? draft.busyTo : '');
  const scheduleReady = !invalidSlot && (!deadline || !!task.trim());
  const [more, setMore] = useState(false);
  const [customGender, setCustomGender] = useState(false);
  const [writing, setWriting] = useState(false);
  const area = draft.area && areas[draft.area];
  const name = draft.name.trim();
  const ageInvalid = !!draft.age && (!/^\d{1,3}$/.test(draft.age) || Number(draft.age) > 120);
  async function save(later: boolean) {
    if (!draft.area || ageInvalid) return;
    const ok = await updateSettings({
      onboarding_complete: true,
      value_profile: {
        routine: draft.routine.trim(),
        preference: draft.preference.trim(),
        availability: slot,
        first_task: task.trim()
          ? {
              id: 'onboarding-task',
              title: task.trim(),
              occurrence: day,
              minutes: 5,
              importance: 3,
              deadline: deadline ? new Date(day + 'T' + deadline + ':00').toISOString() : null,
            }
          : null,
        status: later ? 'AREA_ONLY' : 'VALUE_CONFIRMED',
        display_name: name,
        area: draft.area,
        value: later ? '' : draft.value.trim(),
        age: draft.age ? Number(draft.age) : null,
        gender: draft.gender.trim(),
      },
    });
    if (ok) {
      await clear();
      router.replace(later ? '/' : '/goals');
    }
  }
  return (
    <Page title="나에게 중요한 것">
      <StepIndicator step={[0, 3, 1, 2].indexOf(draft.step) + 1} total={4} />
      {!!error && <Alert tone="error" message={error} />}
      {ready && draft.step === 0 && (
        <>
          <Text accessibilityRole="header" style={ui.title}>
            어떻게 불러드릴까요?
          </Text>
          <TextField
            label="이름 또는 별명"
            helper="대화할 때 쓸 이름이에요. 비워 둬도 괜찮아요."
            maxLength={12}
            value={draft.name}
            onChangeText={(name) => update({ name })}
          />
          <Button
            variant="ghost"
            label={more ? '추가 정보 접기' : '나이·성별 입력하기 (선택)'}
            onPress={() => setMore(!more)}
          />
          {more && (
            <Card>
              <TextField
                label="만 나이"
                keyboardType="number-pad"
                maxLength={3}
                value={draft.age}
                onChangeText={(age) => update({ age })}
                error={ageInvalid ? '0~120 사이의 숫자를 입력해 주세요.' : undefined}
              />
              <RadioGroup
                label="성별"
                options={['여성', '남성', '직접 입력', '답하지 않을래요'].map((value) => ({
                  value,
                  label: value,
                }))}
                value={
                  customGender ||
                  (draft.gender && !['여성', '남성', '답하지 않을래요'].includes(draft.gender))
                    ? '직접 입력'
                    : draft.gender
                }
                onChange={(x) => {
                  setCustomGender(x === '직접 입력');
                  update({ gender: x === '직접 입력' ? '' : x });
                }}
              />
              {(customGender ||
                (!!draft.gender &&
                  !['여성', '남성', '답하지 않을래요'].includes(draft.gender))) && (
                <TextField
                  label="성별 직접 입력"
                  value={draft.gender}
                  maxLength={40}
                  onChangeText={(gender) => update({ gender })}
                />
              )}
              <Text style={ui.caption}>나이와 성별은 활동 추천에 사용하지 않아요.</Text>
            </Card>
          )}
          <TextField
            label="자주 반복하는 일 (선택)"
            placeholder="예: 점심을 먹고 잠깐 쉬어요"
            value={draft.routine}
            maxLength={160}
            onChangeText={(routine) => update({ routine })}
          />
          <TextField
            label="좋아하는 활동 (선택)"
            placeholder="예: 동네 산책"
            value={draft.preference}
            maxLength={160}
            onChangeText={(preference) => update({ preference })}
          />
          <Button
            label={name || draft.routine || draft.preference ? '다음' : '건너뛰기'}
            disabled={ageInvalid}
            onPress={() => update({ step: 3 })}
          />
        </>
      )}
      {ready && draft.step === 3 && (
        <>
          <Text accessibilityRole="header" style={ui.title}>
            오늘 일정에서 언제 시간을 낼 수 있나요?
          </Text>
          <Text style={ui.body}>
            {day} · 정해진 약속과 마감할 일을 구분해요. 나중에 입력해도 괜찮아요.
          </Text>
          <Card>
            <Text style={ui.heading}>이미 바쁜 시간</Text>
            <CalendarImport key={day} day={new Date(day + 'T12:00:00')} />
            <ClockPicker
              label="약속 시작"
              value={fresh ? draft.busyFrom : ''}
              change={(busyFrom) => setSchedule({ busyFrom })}
            />
            <ClockPicker
              label="약속 끝"
              value={fresh ? draft.busyTo : ''}
              change={(busyTo) => setSchedule({ busyTo })}
            />
            <Button
              label="바쁜 시간 등록"
              disabled={loading || !!unavailable || !busySlot}
              onPress={async () => {
                if (!busySlot) return;
                setLoading(true);
                try {
                  if (
                    await goalCalendar({
                      request_id: Crypto.randomUUID(),
                      event_id: 'busy-' + busySlot.start + '-' + busySlot.end,
                      window: busySlot,
                    })
                  ) {
                    setSchedule({ busyFrom: '', busyTo: '' });
                    setIssue('바쁜 시간을 등록했어요.');
                  }
                } finally {
                  setLoading(false);
                }
              }}
            />
            {!!issue && <Text style={ui.caption}>{issue}</Text>}
          </Card>
          <Card>
            <Text style={ui.heading}>내가 쓸 수 있는 시간</Text>
            <ClockPicker
              label="가능한 시작"
              value={from}
              change={(from) => setSchedule({ from })}
            />
            <ClockPicker label="가능한 끝" value={to} change={(to) => setSchedule({ to })} />
            {invalidSlot && <Text style={ui.caption}>시작과 끝을 순서대로 선택해 주세요.</Text>}
          </Card>
          <Card>
            <TextField
              label="마감할 일 (선택)"
              value={task}
              maxLength={160}
              onChangeText={(task) => setSchedule({ task })}
            />
            <ClockPicker
              label="오늘 마감"
              value={deadline}
              change={(deadline) => setSchedule({ deadline })}
            />
          </Card>
          <Button
            label="가치 선택으로"
            disabled={!scheduleReady || loading || !!unavailable}
            onPress={() => update({ step: 1 })}
          />
          <Button
            variant="ghost"
            label="일정은 나중에"
            disabled={loading || !!unavailable}
            onPress={() =>
              setSchedule({
                step: 1,
                from: '',
                to: '',
                task: '',
                deadline: '',
                busyFrom: '',
                busyTo: '',
              })
            }
          />
        </>
      )}
      {ready && draft.step === 1 && (
        <>
          <Text accessibilityRole="header" style={ui.title}>
            {name ? name + '님, ' : ''}요즘 조금 더 챙기고 싶은 일상의 한 부분은 무엇인가요?
          </Text>
          <RadioGroup
            label="먼저 한 가지만 골라보세요."
            value={draft.area}
            options={(Object.keys(areas) as LifeArea[]).map((value) => ({
              value,
              label: areas[value].label,
              symbol: areaSymbols[value],
              description: areas[value].hint,
            }))}
            onChange={(area) => {
              if (area !== draft.area) {
                update({ area, value: '' });
                setWriting(false);
              }
            }}
          />
          <Button label="다음" disabled={!area} onPress={() => update({ step: 2 })} />
        </>
      )}
      {ready && draft.step === 2 && area && (
        <>
          <Text accessibilityRole="header" style={ui.title}>
            {name ? name + '님, ' : ''}
            {area.question}
          </Text>
          <Text style={ui.body}>
            어떤 모습이나 태도로 지내고 싶은지 골라보세요. 내 말로 바꿔도 좋아요.
          </Text>
          {area.values.map((value) => (
            <Button
              key={value}
              selected={draft.value === value}
              variant="secondary"
              label={value}
              onPress={() => {
                setWriting(false);
                update({ value });
              }}
            />
          ))}
          <Button
            label="내 말로 적어볼게요"
            variant="ghost"
            onPress={() => {
              setWriting(true);
              update({ value: '' });
            }}
          />
          <TextField
            key={writing ? 'own' : 'example'}
            autoFocus={writing}
            label="나의 가치"
            value={draft.value}
            maxLength={240}
            onChangeText={(value) => update({ value })}
          />
          <ActionRow>
            <Button
              label="이 가치로 첫 목표 정하기"
              disabled={!!unavailable || !draft.value.trim()}
              onPress={() => void save(false)}
            />
            <Button
              label="나중에 생각하기"
              variant="secondary"
              disabled={!!unavailable}
              onPress={() => void save(true)}
            />
          </ActionRow>
        </>
      )}
      {draft.step > 0 && (
        <Button
          label="이전 단계"
          variant="ghost"
          onPress={() => update({ step: draft.step === 3 ? 0 : draft.step === 1 ? 3 : 1 })}
        />
      )}
    </Page>
  );
}
