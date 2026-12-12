import { router } from 'expo-router';
import { EarthReview } from '../world/EarthReview';
import { ReadinessCard } from './ReadinessCard';
import { ClockPicker } from './ClockPicker';
import { CalendarImport } from './CalendarImport';
import { firstDayContext } from '../state/schedule';
import { Agenda, AgendaItem } from './Agenda';
import { FirstActionCard, NextPractice, PracticeEntry } from './PracticeFlow';
import { localDay, localTime, practiceDay } from '../state/lifeAreas';
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { Text, View } from 'react-native';
import type { Schema } from '../api/client';
import { useSession } from '../state/SessionProvider';
import { usePersistentDraft } from '../state/usePersistentDraft';
import { ui } from '../theme';
import { Page } from './Page';
import { ActionRow, Alert, Button, Card, ChoiceChips, TextField, Sheet } from './ui';

export function GoalWorkspace({ agendaOnly = false }: { agendaOnly?: boolean } = {}) {
  const {
    state,
    mode,
    setMode,
    settings,
    goalStart,
    goalCalendar,
    goalResume,
    goalComplete,
    goalExperience,
    unavailable,
    pendingCount,
  } = useSession();
  const workspace = state?.goal_workspace;
  const waiting = workspace?.run?.interrupts[0];
  const profile = settings.value_profile;
  const [showWorldReview, setShowWorldReview] = useState(false);
  const [newHabit, setNewHabit] = useState(false);
  const [scheduleTime, setScheduleTime] = useState('');
  const reviewPlan = workspace?.plans?.find(
    (p) =>
      p.habit_id === workspace?.habit?.id &&
      !p.retired_at &&
      p.mission_day === workspace?.request?.local_day,
  );
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<'profile' | 'conditions' | 'calendar' | null>(null);
  const [calendarStart, setCalendarStart] = useState('12:00');
  const [calendarEnd, setCalendarEnd] = useState('13:00');
  const [dayOffset, setDayOffset] = useState(0);
  const selectedDay = new Date();
  selectedDay.setDate(selectedDay.getDate() + dayOffset);
  const scheduledSteps = (workspace?.plans ?? [])
    .filter((p) => !p.retired_at)
    .flatMap((plan) => plan.steps.map((step) => ({ plan, step, day: practiceDay(plan, step) })));
  const busyOn = (date: Date) => {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return (workspace?.busy_windows ?? []).filter(
      (w) => Date.parse(w.start) < end.getTime() && Date.parse(w.end) > start.getTime(),
    );
  };
  const agenda = [
    ...busyOn(selectedDay).map((window) => ({
      kind: 'busy' as const,
      window,
      time: Date.parse(window.start),
    })),
    ...scheduledSteps
      .filter((s) => s.day === localDay(selectedDay))
      .map((s) => ({
        kind: 'step' as const,
        ...s,
        time: s.step.start ? Date.parse(s.step.start) : Infinity,
      })),
  ].sort((a, b) => a.time - b.time);
  const clock = (iso: string) =>
    new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  const [focus, setFocus] = useState(false);
  const [recording, setRecording] = useState('');
  const [scores, setScores] = useState<
    Partial<Record<'mood' | 'energy' | 'pleasure' | 'mastery', number>>
  >({});

  const { draft, update, ready } = usePersistentDraft(
    state ? `goals:${mode}:${state.session_id}` : null,
    {
      values: '배움',
      preferences: profile?.preference ?? '',
      routines: profile?.routine ?? '',
      monthly: '',
      weekly: '',
      energy: 'regular' as 'regular' | 'low',
      taskOptions: (profile?.first_task?.deadline && profile.first_task.occurrence === localDay()
        ? {
            [profile.first_task.title]: {
              deadline: localTime(new Date(profile.first_task.deadline)).slice(11, 16),
            },
          }
        : {}) as Record<string, { importance?: number; deadline?: string }>,
      daily: '',
      task: profile?.first_task?.occurrence === localDay() ? profile.first_task.title : '',
      minutes: '30',
      hours: '2',
      delay: '0',
      mode: 'general' as 'general' | 'rush',
    },
  );
  const context = (now: Date): Omit<Schema['GoalRequest'], 'request_id' | 'intent' | 'message'> => {
    const minutes = Number(draft.minutes);
    const hours = Number(draft.hours);
    if (
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 480 ||
      !Number.isFinite(hours) ||
      hours <= 0 ||
      hours > 24
    )
      throw new Error('과업 시간은 1~480분, 가용 시간은 24시간 이내로 입력해 주세요.');
    const goals: Schema['Goal'][] = [];
    if (draft.monthly.trim())
      goals.push({
        id: 'monthly',
        title: draft.monthly.trim(),
        period: 'monthly',
      });
    if (draft.weekly.trim())
      goals.push({
        id: 'weekly',
        title: draft.weekly.trim(),
        period: 'weekly',
        parent_id: goals.at(-1)?.id,
      });
    if (draft.daily.trim())
      goals.push({
        id: 'daily',
        title: draft.daily.trim(),
        period: 'daily',
        parent_id: goals.at(-1)?.id,
      });
    const split = (value: string) =>
      value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    const delay = Number(draft.delay ?? 0);
    if (!Number.isInteger(delay) || delay < 0 || delay > 1440)
      throw new Error('시작까지 남은 시간을 0~1440분으로 입력해 주세요.');
    const start = new Date(now.getTime() + delay * 60000);
    const titles = draft.task
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (
      titles.length > 10 ||
      new Set(titles).size !== titles.length ||
      titles.some((t) => t.length > 70)
    )
      throw new Error('과업은 서로 다른 이름으로 최대 10개, 각 70자까지 입력해 주세요.');
    const tasks = titles.map((title, i) => {
      const option = draft.taskOptions[title];
      const cutoff = option?.deadline?.trim();
      if (cutoff && !/^([01]\d|2[0-3]):[0-5]\d$/.test(cutoff))
        throw new Error('마감 시각은 18:30처럼 입력해 주세요.');
      return {
        id: `task-${i}-${title}`,
        title,
        goal_id: goals.at(-1)?.id,
        minutes,
        importance: option?.importance ?? 3,
        deadline: cutoff
          ? new Date(localTime(start).slice(0, 10) + 'T' + cutoff + ':00').toISOString()
          : undefined,
        occurrence: localTime(start).slice(0, 10),
        depends_on: [],
      };
    });
    return {
      local_day: localTime(start).slice(0, 10),
      energy: draft.energy,
      focus_task_id: focus ? tasks[0]?.id : undefined,
      profile: {
        values:
          profile?.status === 'VALUE_CONFIRMED' && profile.value
            ? [profile.value]
            : split(draft.values),
        preferences: split(draft.preferences),
        routines: split(draft.routines),
      },
      goals,
      tasks,
      mode: draft.mode,
      calendar_known: true,
      windows: [
        {
          start: localTime(start),
          end: localTime(new Date(start.getTime() + hours * 3600000)),
        },
      ],
    };
  };
  const start = (
    intent: Schema['GoalRequest']['intent'] = 'HABIT',
    reviewDay?: string,
    experience = message,
  ) => {
    try {
      setError('');
      void goalStart({
        ...(reviewDay || (profile && !focus && intent === 'HABIT')
          ? {
              local_day: reviewDay ?? localDay(selectedDay),
              windows: [],
              calendar_known: false,
              ...(profile && !reviewDay ? firstDayContext(profile, localDay(selectedDay)) : {}),
              mode: draft.mode,
              energy: draft.energy,
            }
          : context(new Date())),
        request_id: Crypto.randomUUID(),
        intent,
        message: experience,
      }).then((ok) => {
        if (ok && agendaOnly) router.navigate('/goals');
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '입력을 확인해 주세요.');
    }
  };
  const decide = async (
    action: Schema['Decision']['action'],
    topic_id?: string,
    patch?: Record<string, unknown>,
  ) => {
    if (!workspace?.run || !waiting) return;
    try {
      setError('');
      const changes =
        patch ??
        (['update', 'replan'].includes(action)
          ? context(new Date())
          : action === 'reschedule'
            ? { windows: context(new Date()).windows }
            : action === 'revise'
              ? (() => {
                  const c = context(new Date());
                  return { tasks: c.tasks, windows: c.windows, mode: c.mode, energy: c.energy };
                })()
              : {});
      return await goalResume({
        request_id: Crypto.randomUUID(),
        thread_id: workspace.run.thread_id,
        interrupt_id: waiting.interrupt_id,
        decision: {
          action,
          topic_id,
          draft_id: waiting.draft?.id,
          version: waiting.draft?.version,
          changes,
        },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '입력을 확인해 주세요.');
    }
  };
  const steps = (plan: Schema['GoalPlan']) =>
    plan.steps.map((step) => (
      <View key={step.id} style={{ gap: 4 }}>
        <Text style={ui.subheading}>{step.title}</Text>
        {step.is_mva && <Text style={ui.caption}>여기까지 하면 오늘의 실천을 마쳐요.</Text>}
        {step.completion_criteria && <Text style={ui.body}>{step.completion_criteria}</Text>}
        {waiting?.draft?.id === plan.id && waiting.actions.includes('shrink_step') && (
          <Button
            label={`${step.title} · 이 단계만 더 작게`}
            variant="secondary"
            disabled={unavailable}
            onPress={() => decide('shrink_step', undefined, { source_step_id: step.id })}
          />
        )}
        <Text style={ui.body}>
          {step.start
            ? new Date(step.start).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })
            : plan.cue || '편한 때'}{' '}
          · {step.minutes}분
        </Text>
      </View>
    ));
  if (!agendaOnly && profile?.status === 'AREA_ONLY' && !waiting)
    return (
      <Page title="오늘의 미션">
        <Card>
          <Text style={ui.heading}>이 영역에서 어떤 모습으로 지내고 싶나요?</Text>
          <Button label="가치 정하기 이어가기" onPress={() => router.navigate('/onboarding')} />
        </Card>
      </Page>
    );
  if (
    waiting?.reason &&
    ['SCREENING_REQUIRED', 'CURRENT_SAFETY', 'CARE_OFFER'].includes(waiting.reason)
  ) {
    return (
      <Page title="상태 확인">
        <ReadinessCard
          key={waiting.interrupt_id}
          waiting={waiting}
          decide={(action) => decide(action, undefined, {})}
        />
      </Page>
    );
  }
  if (
    !agendaOnly &&
    mode === 'api' &&
    workspace &&
    !workspace.readiness_complete &&
    !waiting &&
    profile?.status === 'VALUE_CONFIRMED'
  ) {
    return (
      <Page title="첫 목표 준비">
        <Card>
          <Text style={ui.body}>첫 목표를 정하기 전에 최근 기분과 지금의 안전을 확인해요.</Text>
          <Button
            label="상태 확인하기"
            disabled={!!unavailable}
            onPress={() =>
              void goalStart({
                request_id: Crypto.randomUUID(),
                intent: 'HABIT_CHECK',
                mode: 'general',
                message: '',
                ...firstDayContext(profile, localDay(selectedDay)),
              })
            }
          />
        </Card>
      </Page>
    );
  }
  const entering = profile?.status === 'VALUE_CONFIRMED' && (!workspace?.habit || newHabit);
  return (
    <Page title={agendaOnly ? '전체 일정' : '오늘의 미션'} back={agendaOnly}>
      {!agendaOnly && (
        <>
          {entering && !waiting && profile && (
            <PracticeEntry key={profile.area + profile.value} profile={profile} />
          )}
          {waiting?.kind === 'first_action' && waiting.proposal && (
            <FirstActionCard
              key={waiting.interrupt_id}
              waiting={waiting}
              entry={workspace?.request?.habit_entry}
              decide={(a, p) => {
                setNewHabit(false);
                decide(a, undefined, p);
              }}
            />
          )}
          {mode === 'preview' && (
            <Card>
              <Text style={ui.body}>목표와 일정을 직접 계획하려면 서버에 연결해 주세요.</Text>
              <Button label="서버에 연결하기" onPress={() => void setMode('api')} />
            </Card>
          )}
          {!!workspace?.next_step && (
            <Card>
              <Text style={ui.subheading}>다음에 할 행동</Text>
              <Text style={ui.body}>
                {workspace.next_step.step.title} · {workspace.next_step.step.minutes}분
              </Text>
            </Card>
          )}
          {!!workspace?.earth && !!workspace.plans?.length && (
            <>
              <Button
                label={
                  showWorldReview
                    ? '세계 실천 기록 닫기'
                    : workspace.earth.departure_ready
                      ? '열린 세계와 이동 조건 보기'
                      : '세계 실천 기록 보기'
                }
                variant="secondary"
                onPress={() => setShowWorldReview(!showWorldReview)}
              />
              {showWorldReview && <EarthReview earth={workspace.earth} growth />}
            </>
          )}
          {!!workspace?.habit && (
            <Text style={ui.subheading}>나의 습관 · {workspace.habit.title}</Text>
          )}
          {workspace?.run?.status === 'RESTING' && (
            <Text style={ui.body}>오늘은 쉬기로 했어요.</Text>
          )}
          {workspace?.run?.status === 'DEFERRED' && (
            <Text style={ui.body}>계획을 보류했어요. 준비되면 다시 시작할 수 있어요.</Text>
          )}
          {!!error && <Alert tone="error" message={error} />}
          {!!pendingCount && (
            <Text style={ui.body}>입력을 저장했어요. 인터넷에 연결되면 자동으로 반영돼요.</Text>
          )}
          {newHabit && (
            <Text style={ui.caption}>
              새 습관을 선택하면 지금 습관을 교체해요. 지난 기록은 그대로 볼 수 있어요.
            </Text>
          )}
          <Card style={{ borderRadius: 26 }}>
            <Text style={ui.heading}>{workspace?.habit?.title ?? '오늘 해볼 한 가지'}</Text>
            <Text style={ui.body}>
              {[profile?.value ?? draft.values, draft.routines].filter(Boolean).join(' · ')}
            </Text>
            <ActionRow>
              <Button label="목표와 루틴" variant="ghost" onPress={() => setPanel('profile')} />
              <Button
                label="시간과 할 일"
                variant="secondary"
                onPress={() => setPanel('conditions')}
              />
              {!waiting && (
                <>
                  {!entering && (
                    <Button
                      label="오늘의 미션 제안받기"
                      disabled={!ready || unavailable || mode !== 'api'}
                      onPress={() => start()}
                    />
                  )}
                  {!!draft.task.trim() && (
                    <Button
                      label="할 일 나눠 보기"
                      variant="secondary"
                      disabled={!ready || unavailable || mode !== 'api'}
                      onPress={() => start('PLAN')}
                    />
                  )}
                  {workspace?.habit && (
                    <Button
                      label="새 습관 정하기"
                      variant="ghost"
                      disabled={!ready || unavailable || mode !== 'api'}
                      onPress={() => (profile ? setNewHabit(true) : start('HABIT_SETUP'))}
                    />
                  )}
                </>
              )}
            </ActionRow>
          </Card>
          <Sheet title="목표와 루틴" visible={panel === 'profile'} onClose={() => setPanel(null)}>
            {!profile && (
              <TextField
                label="중요하게 여기는 가치"
                value={draft.values}
                onChangeText={(values) => update({ values })}
              />
            )}
            {profile && (
              <Button
                label="나의 가치 수정"
                variant="ghost"
                onPress={() => {
                  setPanel(null);
                  router.navigate('/onboarding');
                }}
              />
            )}
            <TextField
              label="좋아하는 활동이나 방식"
              value={draft.preferences}
              onChangeText={(preferences) => update({ preferences })}
            />
            <TextField
              label="평소 루틴"
              value={draft.routines}
              onChangeText={(routines) => update({ routines })}
            />
            <TextField
              label="이번 달 목표"
              value={draft.monthly}
              onChangeText={(monthly) => update({ monthly })}
            />
            <TextField
              label="이번 주 목표"
              value={draft.weekly}
              onChangeText={(weekly) => update({ weekly })}
            />
            <TextField
              label="오늘 목표"
              value={draft.daily}
              onChangeText={(daily) => update({ daily })}
            />
            <Button label="목표 입력 마치기" onPress={() => setPanel(null)} />
          </Sheet>
          <Sheet
            title="시간과 할 일"
            visible={panel === 'conditions'}
            onClose={() => setPanel(null)}
          >
            <TextField
              label="예정된 할 일"
              helper="한 줄에 하나씩 입력해요. 비워두면 활동 방향을 제안해요."
              multiline
              value={draft.task}
              onChangeText={(task) => update({ task })}
              maxLength={700}
            />
            {[
              ...new Set(
                draft.task
                  .split('\n')
                  .map((t) => t.trim())
                  .filter(Boolean),
              ),
            ]
              .slice(0, 10)
              .map((title) => {
                const option = draft.taskOptions[title] ?? {};
                const change = (patch: typeof option) =>
                  update({
                    taskOptions: { ...draft.taskOptions, [title]: { ...option, ...patch } },
                  });
                return (
                  <Card key={title}>
                    <Text style={ui.subheading}>{title}</Text>
                    <Text style={ui.caption}>중요도</Text>
                    <ChoiceChips
                      value={option.importance ?? 3}
                      onChange={(importance) => change({ importance })}
                      options={[1, 3, 5].map((value, i) => ({
                        value,
                        label: ['낮음', '보통', '높음'][i],
                      }))}
                    />
                    <TextField
                      label={`${title} 마감 시각`}
                      placeholder="선택 · 18:30"
                      maxLength={5}
                      value={option.deadline ?? ''}
                      onChangeText={(deadline) => change({ deadline })}
                    />
                  </Card>
                );
              })}
            <TextField
              label="할 일 하나에 걸리는 시간(분)"
              keyboardType="numeric"
              value={draft.minutes}
              onChangeText={(minutes) => update({ minutes })}
            />
            <TextField
              label="활동에 쓸 수 있는 시간(시간 단위)"
              keyboardType="numeric"
              value={draft.hours}
              onChangeText={(hours) => update({ hours })}
            />
            <ChoiceChips
              options={[
                { value: 'general', label: '중요한 일부터' },
                { value: 'rush', label: '마감이 가까운 일부터' },
              ]}
              value={draft.mode}
              onChange={(mode) => update({ mode })}
            />
            <TextField
              label="시작까지 남은 시간(분)"
              value={draft.delay ?? '0'}
              keyboardType="numeric"
              onChangeText={(delay) => update({ delay })}
            />
            <ChoiceChips
              value={draft.energy}
              onChange={(energy) => update({ energy })}
              options={[
                { value: 'regular', label: '보통이에요' },
                { value: 'low', label: '기운이 적어요' },
              ]}
            />
            {!!draft.task.trim() && (
              <ChoiceChips
                value={focus ? 'task' : 'habit'}
                onChange={(v) => setFocus(v === 'task')}
                options={[
                  { value: 'habit', label: '습관부터' },
                  { value: 'task', label: '첫 과업부터' },
                ]}
              />
            )}
            <Button label="입력 마치기" onPress={() => setPanel(null)} />
          </Sheet>
          {waiting && waiting.kind !== 'first_action' && (
            <Card>
              <Text style={ui.subheading}>
                {
                  {
                    topic_choice: '활동 방향 선택',
                    conditions: '시간과 할 일을 확인해 주세요',
                    plan_approval: '계획 확인',
                    review: '이번 실천 돌아보기',
                  }[waiting.kind]
                }
              </Text>
              {!!waiting.guidance && <Text style={ui.body}>{waiting.guidance}</Text>}
              {!!waiting.reason && (
                <Text style={ui.caption}>
                  {(
                    {
                      PROFILE_REQUIRED: '가치를 하나 이상 선택해 주세요.',
                      AVAILABILITY_REQUIRED: '가능한 시간을 알려주세요.',
                      INSUFFICIENT_TIME: '과업 시간을 줄이거나 가용 시간을 늘려주세요.',
                      CALENDAR_CHANGED: '다른 일정이 반영됐어요. 시간을 다시 정해볼까요?',
                    } as Record<string, string>
                  )[waiting.reason] ?? '현재 조건을 확인하고 다시 제안받을 수 있어요.'}
                </Text>
              )}
              {waiting.draft?.rationale && <Text style={ui.body}>{waiting.draft.rationale}</Text>}
              {waiting.draft?.mission_day && (
                <Text style={ui.caption}>실천일 · {waiting.draft.mission_day}</Text>
              )}
              {waiting.draft && steps(waiting.draft)}
              {waiting.kind === 'topic_choice' &&
                waiting.topics?.map((t) => (
                  <Button
                    key={t.id}
                    label={t.title}
                    disabled={unavailable}
                    onPress={() => decide('select', t.id)}
                  />
                ))}
              {waiting.kind === 'review' && reviewPlan && (
                <NextPractice
                  key={waiting.interrupt_id}
                  plan={reviewPlan}
                  newGoal={async () => {
                    if (await decide('record')) {
                      if (profile) setNewHabit(true);
                      else start('HABIT_SETUP');
                    }
                  }}
                  decide={(a, p) => decide(a, undefined, p)}
                />
              )}
              {waiting.kind === 'plan_approval' &&
                waiting.draft?.mission_day &&
                waiting.draft.cue != null &&
                waiting.actions.includes('reschedule') && (
                  <>
                    <ClockPicker
                      label="일정 시작 시각"
                      value={scheduleTime}
                      change={setScheduleTime}
                    />
                    <Button
                      label="이 시각으로 일정 확인"
                      variant="secondary"
                      disabled={!!unavailable || !scheduleTime}
                      onPress={() => {
                        const start = new Date(
                          waiting.draft!.mission_day + 'T' + scheduleTime + ':00',
                        );
                        const minutes = waiting.draft!.steps[0].minutes;
                        decide('reschedule', undefined, {
                          windows: [
                            {
                              start: localTime(start),
                              end: localTime(new Date(start.getTime() + minutes * 60000)),
                            },
                          ],
                        });
                      }}
                    />
                  </>
                )}
              <ActionRow>
                {waiting.actions
                  .filter(
                    (a) =>
                      a !== 'select' &&
                      a !== 'shrink_step' &&
                      !(waiting.kind === 'review' && reviewPlan) &&
                      !(a === 'reschedule' && waiting.draft?.cue != null),
                  )
                  .map((a) => (
                    <Button
                      key={a}
                      variant={a === 'approve' ? 'primary' : 'secondary'}
                      disabled={unavailable}
                      label={
                        (
                          {
                            detail: '전체를 단계별로 계획하기',
                            first_step: '첫 행동으로 돌아가기',
                            minimum: '이 과업의 첫 행동만 정하기',
                            approve: '이 계획으로 정하기',
                            revise: '입력한 조건으로 수정',
                            reschedule: '입력한 시간대로 변경',
                            shrink: '더 작게 하기',
                            cancel: '계획 취소',
                            defer: '나중에 정하기',
                            update: '이 조건으로 다시 보기',
                            replan: '다시 계획하기',
                            record: '회고 저장',
                            rest: '쉬어가기',
                          } as Record<string, string>
                        )[a] ?? a
                      }
                      onPress={() => decide(a as Schema['Decision']['action'])}
                    />
                  ))}
              </ActionRow>
            </Card>
          )}
        </>
      )}
      <Sheet title="바쁜 시간 등록" visible={panel === 'calendar'} onClose={() => setPanel(null)}>
        <Text style={ui.body}>
          {selectedDay.toLocaleDateString()} · 이 시간에는 활동을 제안하지 않아요.
        </Text>
        <CalendarImport key={localDay(selectedDay)} day={selectedDay} />
        <TextField
          label="시작 시각"
          value={calendarStart}
          onChangeText={setCalendarStart}
          maxLength={5}
        />
        <TextField
          label="끝 시각"
          value={calendarEnd}
          onChangeText={setCalendarEnd}
          maxLength={5}
        />
        <Button
          label="일정에 반영"
          disabled={unavailable}
          onPress={async () => {
            const format = /^([01]\d|2[0-3]):[0-5]\d$/;
            if (
              !format.test(calendarStart) ||
              !format.test(calendarEnd) ||
              calendarEnd <= calendarStart
            ) {
              setError('09:30처럼 입력해 주세요. 끝나는 시간은 시작 시간보다 늦어야 해요.');
              setPanel(null);
              return;
            }
            const at = (value: string) => {
              const d = new Date(selectedDay);
              const [h, m] = value.split(':').map(Number);
              d.setHours(h, m, 0, 0);
              return d.toISOString();
            };
            setError('');
            if (
              await goalCalendar({
                request_id: Crypto.randomUUID(),
                event_id: Crypto.randomUUID(),
                window: { start: at(calendarStart), end: at(calendarEnd) },
              })
            )
              setPanel(null);
          }}
        />
      </Sheet>
      {agendaOnly &&
        profile?.first_task &&
        profile.first_task.occurrence === localDay(selectedDay) && (
          <Card>
            <Text style={ui.label}>마감할 일</Text>
            <Text style={ui.body}>
              {profile.first_task.title}
              {profile.first_task.deadline ? ' · ' + clock(profile.first_task.deadline) : ''}
            </Text>
          </Card>
        )}
      <Agenda
        selected={selectedDay}
        shiftDay={(delta) => setDayOffset((n) => n + delta)}
        onBook={() => setPanel('calendar')}
        disabled={!!unavailable || mode !== 'api'}
        empty={!agenda.length}
        hasEntries={(date) =>
          scheduledSteps.some((s) => s.day === localDay(date)) || busyOn(date).length > 0
        }
      >
        {agenda.map((item) => {
          if (item.kind === 'busy') {
            const { start, end } = item.window;
            const timeLabel = (iso: string) =>
              localDay(new Date(iso)) === localDay(selectedDay)
                ? clock(iso)
                : new Date(iso).toLocaleString('ko-KR', {
                    month: 'numeric',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  });
            return (
              <AgendaItem
                key={'busy:' + start + end}
                icon="clock"
                title="바쁜 시간"
                detail={timeLabel(start) + ' – ' + timeLabel(end)}
              />
            );
          }
          const { plan, step } = item;
          const done = !!workspace?.completions?.some(
            (c) => c.plan === plan.id && c.step === step.id,
          );
          const earlier = plan.steps
            .slice(
              0,
              plan.steps.findIndex((s) => s.id === step.id),
            )
            .filter((s) => s.task_id === step.task_id);
          const readyStep = earlier.every((s) =>
            workspace?.completions?.some((c) => c.plan === plan.id && c.step === s.id),
          );
          return (
            <AgendaItem
              key={plan.id + ':' + step.id}
              icon={done ? 'check' : 'agenda'}
              title={step.title}
              detail={[
                step.start ? clock(step.start) : plan.cue || '편한 때',
                step.minutes + '분',
                done ? '완료' : '예정',
                ...(step.is_mva ? ['오늘의 최소 실천'] : []),
                ...(step.completion_criteria ? [step.completion_criteria] : []),
              ].join(' · ')}
            >
              <ActionRow>
                {!done && (
                  <Button
                    label={readyStep ? `${step.title} 완료` : `${step.title} · 앞 단계 대기`}
                    disabled={unavailable || !readyStep}
                    onPress={() => void goalComplete(plan, step.id)}
                  />
                )}
                {plan.habit_id &&
                  plan.habit_id === workspace?.habit?.id &&
                  !waiting &&
                  plan.mission_day && (
                    <Button
                      variant="secondary"
                      label={done ? '다음 실천 정하기' : '이번에는 어려웠어요'}
                      disabled={!!unavailable}
                      onPress={() =>
                        start(
                          'HABIT_REVIEW',
                          plan.mission_day!,
                          done ? '실천을 마쳤어요.' : '이번에는 어려웠어요.',
                        )
                      }
                    />
                  )}
                {plan.habit_id && (
                  <Button
                    variant="ghost"
                    label={done ? '활동 후 느낌 기록' : '활동 전 느낌 기록'}
                    disabled={unavailable}
                    onPress={() => {
                      setRecording(plan.id + step.id + String(done));
                      setScores({});
                    }}
                  />
                )}
              </ActionRow>
              {recording === plan.id + step.id + String(done) && (
                <>
                  {(
                    [
                      'mood',
                      'energy',
                      ...(done ? ['pleasure', 'mastery'] : []),
                    ] as (keyof typeof scores)[]
                  ).map((k) => (
                    <View key={k}>
                      <Text>
                        {
                          {
                            mood: '기분',
                            energy: '에너지',
                            pleasure: '즐거움',
                            mastery: '성취감',
                          }[k]
                        }
                      </Text>
                      <ChoiceChips
                        options={[1, 2, 3, 4, 5].map((n) => ({
                          value: String(n),
                          label: String(n),
                        }))}
                        value={String(scores[k] ?? '')}
                        onChange={(v) =>
                          setScores((prev) => ({
                            ...prev,
                            [k]: Number(v),
                          }))
                        }
                      />
                    </View>
                  ))}
                  <Button
                    label="선택한 점수 저장"
                    disabled={unavailable || !Object.keys(scores).length}
                    onPress={async () => {
                      const saved = await goalExperience({
                        request_id: Crypto.randomUUID(),
                        plan_id: plan.id,
                        version: plan.version,
                        step_id: step.id,
                        phase: done ? 'after' : 'before',
                        ...scores,
                      });
                      if (saved) setRecording('');
                    }}
                  />
                </>
              )}
            </AgendaItem>
          );
        })}
      </Agenda>
      {!agendaOnly && (
        <>
          <Card>
            <Text style={ui.subheading}>누적 기록</Text>
            <Text style={ui.body}>
              완료 {workspace?.completions?.length ?? 0}단계 · 보상{' '}
              {workspace?.rewards?.reduce((sum, r) => sum + r.earned, 0) ?? 0}점
            </Text>
          </Card>
          <Card>
            <TextField label="경험이나 질문" multiline value={message} onChangeText={setMessage} />
            <ActionRow>
              <Button
                label="회고하기"
                disabled={unavailable || mode !== 'api' || !!waiting}
                onPress={() => start('HABIT_REVIEW', localDay(selectedDay))}
              />
              <Button
                label="질문하기"
                disabled={unavailable || mode !== 'api' || !!waiting}
                onPress={() => start('HABIT_CHAT')}
              />
            </ActionRow>
            {typeof workspace?.run?.result?.reply === 'string' && (
              <Text style={ui.body}>{workspace.run.result.reply}</Text>
            )}
          </Card>
        </>
      )}
    </Page>
  );
}
