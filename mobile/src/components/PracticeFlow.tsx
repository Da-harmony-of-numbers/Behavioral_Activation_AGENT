import * as Crypto from 'expo-crypto';
import { ClockPicker } from './ClockPicker';
import { firstDayContext } from '../state/schedule';
import { useState } from 'react';
import { Text, View } from 'react-native';
import type { Schema } from '../api/client';
import { areas, localDay, localTime } from '../state/lifeAreas';
import { useSession } from '../state/SessionProvider';
import { usePersistentDraft } from '../state/usePersistentDraft';
import { ui } from '../theme';
import { ActionRow, Alert, Button, Card, ChoiceChips, TextField } from './ui';

const everydayCues = [
  '아침에 일어나서',
  '점심을 먹고 나서',
  '집에 돌아와서',
  '잠들기 전',
  '편할 때',
];
type TimingMode = 'text' | 'clock' | 'around';
type Timing = { timingMode: TimingMode | null; cue: string; clock: string };
const timingModes: { value: TimingMode; label: string }[] = [
  { value: 'text', label: '직접 적을래요' },
  { value: 'clock', label: '시간을 정할래요' },
  { value: 'around', label: '이때쯤이면 좋겠어요' },
];
const moments = everydayCues.map((value) => ({ value, label: value }));
function initialTiming(cue = '', start?: string | null): Timing {
  return {
    cue: start ? '' : cue,
    clock: start ? localTime(new Date(start)).slice(11, 16) : '',
    timingMode: start ? 'clock' : null,
  };
}
function modeOf(t: Timing): TimingMode | null {
  return t.timingMode ?? (t.cue ? (everydayCues.includes(t.cue) ? 'around' : 'text') : null);
}
function startAt(day: string, t: Timing) {
  if (modeOf(t) !== 'clock' || !t.clock || !day) return null;
  const stamp = day + 'T' + t.clock;
  const date = new Date(stamp + ':00');
  if (!Number.isFinite(date.getTime())) return null;
  const local = localTime(date);
  return local.startsWith(stamp) ? local : null;
}

function timingReady(day: string, timing: Timing) {
  const mode = modeOf(timing);
  if (!mode) return true;
  return mode === 'clock' ? !!startAt(day, timing) : !!timing.cue.trim();
}

function RoutineCuePicker({
  timing,
  onChange,
}: {
  timing: Timing;
  onChange: (next: Timing) => void;
}) {
  const mode = modeOf(timing);

  return (
    <View style={ui.stack}>
      <Text style={ui.label}>언제 실천할까요?</Text>
      <ChoiceChips
        options={timingModes}
        value={mode}
        onChange={(choice) =>
          onChange({ ...initialTiming(), timingMode: choice === mode ? null : choice })
        }
      />
      {mode === 'text' && (
        <TextField
          label="나에게 맞는 순간"
          placeholder="예: 커피를 내린 뒤"
          maxLength={160}
          value={timing.cue}
          onChangeText={(cue) => onChange({ ...timing, cue })}
        />
      )}
      {mode === 'clock' && (
        <ClockPicker
          label="실천 시각"
          value={timing.clock}
          change={(clock) => onChange({ ...timing, clock })}
        />
      )}
      {mode === 'around' && (
        <ChoiceChips
          options={moments}
          value={timing.cue}
          onChange={(cue) => onChange({ ...timing, cue })}
        />
      )}
    </View>
  );
}

export function PracticeEntry({ profile }: { profile: Schema['ValueProfile'] }) {
  const { state, goalStart, unavailable } = useSession();
  const { draft, update, ready, error } = usePersistentDraft(
    state
      ? 'practice-entry:' +
          state.session_id +
          ':' +
          (state.goal_workspace?.habit?.id ?? 'first') +
          ':' +
          profile.area +
          ':' +
          profile.value
      : null,
    {
      energy: 'regular' as 'regular' | 'low',
      scene: '',
      direct: false,
      goal: '',
      action: '',
      ...initialTiming(),
      clarify: false,
    },
  );
  const occupied = new Set(
    state?.goal_workspace?.plans?.filter((p) => !p.retired_at).map((p) => p.mission_day),
  );
  const firstDay = new Date();
  while (occupied.has(localDay(firstDay))) firstDay.setDate(firstDay.getDate() + 1);
  const start = (mode: 'suggest' | 'direct', scene = draft.scene.trim()) =>
    goalStart({
      request_id: Crypto.randomUUID(),
      intent: 'HABIT_SETUP',
      message: '',
      mode: 'general',
      local_day: localDay(firstDay),
      ...firstDayContext(profile, localDay(firstDay)),
      energy: draft.energy,
      habit_entry: {
        mode,
        area: profile.area,
        value: profile.value ?? '',
        scene,
        goal: mode === 'direct' ? draft.goal.trim() : '',
        action: mode === 'direct' ? draft.action.trim() : '',
        cue: mode === 'direct' ? draft.cue.trim() : '',
        start_at: mode === 'direct' ? startAt(localDay(firstDay), draft) : null,
      },
    });
  const question =
    profile.area === 'RELATIONSHIPS' && /고마|고맙|감사/.test(profile.value ?? '')
      ? '최근에 고맙다는 생각이 들었던 순간이 있었나요?'
      : areas[profile.area].scene;
  return (
    <Card>
      <Text style={ui.caption}>{areas[profile.area].label} · 나의 가치</Text>
      <Text style={ui.subheading}>{profile.value}</Text>
      <ChoiceChips
        options={[
          { value: 'regular', label: '평소 기운이에요' },
          { value: 'low', label: '오늘은 기운이 낮아요' },
        ]}
        value={draft.energy}
        onChange={(energy) => update({ energy })}
      />
      {localDay(firstDay) !== localDay() && (
        <Text style={ui.caption}>
          이미 정해 둔 일정이 있어요. 다음 실천 날짜는 {localDay(firstDay)}이에요.
        </Text>
      )}
      {!!error && <Alert tone="error" message={error} />}
      {!draft.direct ? (
        <>
          <Text style={ui.heading}>{question}</Text>
          <TextField
            label="최근의 한 장면 (선택)"
            multiline
            value={draft.scene}
            maxLength={500}
            onChangeText={(scene) => update({ scene, clarify: false })}
          />
          {draft.clarify && (
            <Text style={ui.body}>
              혼자 하는 일과 함께하는 일 중 어느 쪽이 편한가요? 떠오른다면 위에 적어 주세요.
            </Text>
          )}
          <ActionRow>
            <Button
              label="첫 과업 제안받기"
              disabled={!ready || !!unavailable}
              onPress={() => {
                if (
                  !draft.clarify &&
                  /^(요즘\s*)?(그냥\s*)?(바빠요|바빠|모르겠어요|바쁩니다)[.!?\s]*$/.test(
                    draft.scene.trim(),
                  )
                )
                  update({ clarify: true });
                else void start('suggest');
              }}
            />
            <Button
              label="장면이 잘 떠오르지 않아요"
              variant="ghost"
              disabled={!ready || !!unavailable}
              onPress={() => void start('suggest', '')}
            />
            <Button
              label="내가 직접 정하기"
              variant="secondary"
              disabled={!ready}
              onPress={() => update({ direct: true })}
            />
          </ActionRow>
        </>
      ) : (
        <>
          <TextField
            label="이어가고 싶은 목표"
            helper="목표와 첫 행동 중 하나만 적어도 돼요."
            maxLength={160}
            value={draft.goal}
            onChangeText={(goal) => update({ goal })}
          />
          <TextField
            label="한 번 해볼 행동"
            maxLength={160}
            value={draft.action}
            onChangeText={(action) => update({ action })}
          />
          <RoutineCuePicker timing={draft} onChange={update} />
          <ActionRow>
            <Button
              label={draft.action.trim() ? '내가 쓴 행동 확인하기' : '이 목표로 첫 행동 제안받기'}
              disabled={
                !ready ||
                !!unavailable ||
                !(draft.goal.trim() || draft.action.trim()) ||
                !timingReady(localDay(firstDay), draft)
              }
              onPress={() => void start('direct')}
            />
            <Button
              label="최근 이야기로 돌아가기"
              variant="ghost"
              onPress={() => update({ direct: false })}
            />
          </ActionRow>
        </>
      )}
    </Card>
  );
}

type Decide = (action: Schema['Decision']['action'], changes?: Record<string, unknown>) => void;
export function FirstActionCard({
  waiting,
  entry,
  decide,
}: {
  waiting: Schema['GoalInterrupt'];
  entry?: Schema['HabitEntry'] | null;
  decide: Decide;
}) {
  const { state, unavailable } = useSession();
  const p = waiting.proposal!;
  const { draft, update, ready } = usePersistentDraft(
    state ? 'proposal:' + state.session_id + ':' + waiting.interrupt_id : null,
    {
      goal: p.goal,
      action: p.action,
      ...initialTiming(p.cue ?? '', entry?.start_at),
      minutes: p.minutes ?? 5,
      editing: false,
      correct: false,
      scene: waiting.scene ?? entry?.scene ?? '',
    },
  );
  const practiceDay = state?.goal_workspace?.request?.local_day ?? localDay();
  const selectedStart = startAt(practiceDay, draft);
  const facts = waiting.scene_facts;
  return (
    <Card>
      <Text accessibilityRole="header" style={ui.heading}>
        첫 과업 확인
      </Text>
      {facts &&
        (
          [
            ['평소 하는 일', facts.routine],
            ['의미 있었던 경험', facts.meaningful],
            ['걸림돌', facts.barrier],
          ] as const
        ).map(([label, text]) =>
          text ? (
            <Text key={label} style={ui.body}>
              {label} · {text}
            </Text>
          ) : null,
        )}
      {!!(waiting.scene ?? entry?.scene) && (
        <>
          <Text style={ui.caption}>최근에 들려준 이야기</Text>
          <Text style={ui.body}>{waiting.scene ?? entry?.scene}</Text>
          <Button
            variant="ghost"
            inline
            label={draft.correct ? '수정 닫기' : '수정하고 싶어요'}
            onPress={() => update({ correct: !draft.correct })}
          />
        </>
      )}
      {draft.correct && (
        <>
          <TextField
            label="최근 이야기 수정"
            maxLength={500}
            value={draft.scene}
            onChangeText={(scene) => update({ scene })}
          />
          <Button
            label="이 장면으로 다시 제안받기"
            disabled={!!unavailable}
            onPress={() => decide('revise', { scene: draft.scene.trim() })}
          />
        </>
      )}
      {draft.editing ? (
        <>
          <TextField
            label="이어갈 목표"
            maxLength={160}
            value={draft.goal}
            onChangeText={(goal) => update({ goal })}
          />
          <TextField
            label="첫 행동"
            maxLength={160}
            value={draft.action}
            onChangeText={(action) => update({ action })}
          />
          <RoutineCuePicker timing={draft} onChange={update} />
        </>
      ) : (
        <>
          <Text style={ui.caption}>이어갈 목표</Text>
          <Text style={ui.subheading}>{draft.goal}</Text>
          <Text style={ui.caption}>한 번 해볼 행동</Text>
          <Text style={ui.heading}>{draft.action}</Text>
          {(selectedStart || !!draft.cue) && (
            <Text style={ui.body}>{selectedStart ? draft.clock : draft.cue}</Text>
          )}
        </>
      )}
      <Text style={ui.body}>걸리는 시간 · 약 {draft.minutes}분</Text>
      <ActionRow>
        <Button
          label="이 행동으로 계획 보기"
          disabled={
            !ready ||
            !!unavailable ||
            !draft.goal.trim() ||
            !draft.action.trim() ||
            draft.correct ||
            !timingReady(practiceDay, draft)
          }
          onPress={() =>
            decide('select', {
              goal: draft.goal.trim(),
              action: draft.action.trim(),
              cue: draft.cue.trim(),
              start_at: selectedStart,
              minutes: draft.minutes,
            })
          }
        />
        <Button
          label="목표·행동 수정"
          disabled={draft.editing || draft.correct}
          variant="secondary"
          onPress={() => update({ editing: true })}
        />
        {draft.minutes > 1 && (
          <Button
            label="시간 줄이기"
            variant="ghost"
            onPress={() =>
              update({ minutes: Math.max(1, Math.floor(draft.minutes / 2)), editing: true })
            }
          />
        )}
        <Button
          label="나중에 정하기"
          variant="ghost"
          disabled={!!unavailable}
          onPress={() => decide('defer')}
        />
      </ActionRow>
    </Card>
  );
}

export function NextPractice({
  plan,
  decide,
  newGoal,
}: {
  plan: Schema['GoalPlan'];
  decide: Decide;
  newGoal: () => Promise<void>;
}) {
  const { unavailable } = useSession();
  const current = plan.steps[0];
  const base = plan.mission_day!;
  const date = new Date(base + 'T12:00:00');
  date.setDate(date.getDate() + 1);
  const [day, setDay] = useState(localDay(date));
  const [action, setAction] = useState(current.title);
  const [minutes, setMinutes] = useState(current.minutes);
  const [timing, setTiming] = useState(() => initialTiming(plan.cue ?? '', current.start));
  const [editing, setEditing] = useState(false);
  const [smaller, setSmaller] = useState(false);
  const {
    draft: readiness,
    update: setReadiness,
    ready: loaded,
  } = usePersistentDraft(plan.habit_id ? 'habit-readiness:' + plan.habit_id : null, { choice: '' });
  const previousTiming = initialTiming(plan.cue ?? '', current.start);
  const valid =
    /^\d{4}-\d\d-\d\d$/.test(day) && localDay(new Date(day + 'T12:00:00')) === day && day > base;
  return (
    <Card>
      <Text style={ui.heading}>다음 실천은 어떻게 해볼까요?</Text>
      <Text style={ui.body}>
        {current.title} · {minutes}분
      </Text>
      <TextField
        label="다음 실천 날짜"
        helper={`예: ${localDay(date)} · 이번 실천일 다음 날부터 정할 수 있어요.`}
        value={day}
        onChangeText={setDay}
        maxLength={10}
      />
      <ActionRow>
        <Button
          label="같은 행동 한 번 더"
          disabled={!!unavailable || !valid || !timingReady(day, previousTiming)}
          onPress={() =>
            decide('replan', { next_day: day, start_at: startAt(day, previousTiming) })
          }
        />
        <Button
          label="행동 바꾸기"
          variant="secondary"
          onPress={() => {
            setEditing(true);
            setSmaller(false);
          }}
        />
        <Button
          label="더 작게 해보기"
          variant="ghost"
          onPress={() => {
            setEditing(true);
            setSmaller(true);
            setMinutes(Math.max(1, Math.floor(current.minutes / 2)));
          }}
        />
      </ActionRow>
      {editing && (
        <>
          <TextField
            label="다음에 해볼 행동"
            maxLength={160}
            value={action}
            onChangeText={setAction}
          />
          <RoutineCuePicker timing={timing} onChange={setTiming} />
          <Button
            label="다음 계획 보기"
            disabled={!!unavailable || !valid || !action.trim() || !timingReady(day, timing)}
            onPress={() =>
              decide('replan', {
                next_day: day,
                smaller,
                action: action.trim(),
                cue: timing.cue.trim(),
                start_at: startAt(day, timing),
                minutes,
              })
            }
          />
        </>
      )}
      {loaded && !readiness.choice && (
        <View style={ui.stack}>
          <Text style={ui.subheading}>이 행동이 일상에서 자연스러워졌나요?</Text>
          <ActionRow>
            <Button
              label="아직 이어갈래요"
              variant="secondary"
              onPress={() => setReadiness({ choice: 'continue' })}
            />
            <Button
              label="네, 익숙해졌어요"
              variant="secondary"
              onPress={() => setReadiness({ choice: 'ready' })}
            />
          </ActionRow>
        </View>
      )}
      {readiness.choice === 'ready' && (
        <View style={ui.stack}>
          <Text style={ui.caption}>
            새 습관을 선택하면 현재 습관을 바꿔요. 지난 실천 기록은 남아요.
          </Text>
          <ActionRow>
            <Button
              label="다른 습관 살펴보기"
              disabled={!!unavailable}
              onPress={() => void newGoal()}
            />
            <Button
              label="지금 습관 이어가기"
              variant="ghost"
              onPress={() => setReadiness({ choice: 'continue' })}
            />
          </ActionRow>
        </View>
      )}
      <Button
        label="오늘은 여기까지"
        variant="ghost"
        disabled={!!unavailable}
        onPress={() => decide('record')}
      />
    </Card>
  );
}
