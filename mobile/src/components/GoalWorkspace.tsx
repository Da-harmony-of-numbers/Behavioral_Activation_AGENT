import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { Text, View } from 'react-native';
import type { Schema } from '../api/client';
import { useSession } from '../state/SessionProvider';
import { usePersistentDraft } from '../state/usePersistentDraft';
import { ui } from '../theme';
import { Page } from './Page';
import { Alert, Button, Card, ChoiceChips, TextField } from './ui';

export function GoalWorkspace() {
  const {
    state,
    mode,
    setMode,
    goalStart,
    goalResume,
    goalComplete,
    unavailable,
    pendingCount,
    event,
    helpBusy,
  } = useSession();
  const workspace = state?.goal_workspace;
  const waiting = workspace?.run?.interrupts[0];
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { draft, update, ready } = usePersistentDraft(
    state ? `goals:${mode}:${state.session_id}` : null,
    {
      values: '배움',
      preferences: '',
      routines: '',
      monthly: '',
      weekly: '',
      daily: '',
      task: '',
      minutes: '30',
      hours: '2',
      mode: 'general' as 'general' | 'rush',
    },
  );
  const context = (): Omit<Schema['GoalRequest'], 'request_id' | 'intent' | 'message'> => {
    const minutes = Number(draft.minutes);
    const hours = Number(draft.hours);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 480 || hours <= 0 || hours > 24)
      throw new Error('과업 시간은 1~480분, 가용 시간은 24시간 이내로 입력해 주세요.');
    const goals: Schema['Goal'][] = [];
    if (draft.monthly.trim())
      goals.push({ id: 'monthly', title: draft.monthly.trim(), period: 'monthly' });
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
    const start = new Date();
    const tasks = draft.task
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((title, i) => ({
        id: `task-${i}-${title}`,
        title,
        goal_id: goals.at(-1)?.id,
        minutes,
        importance: 3,
        occurrence: start.toISOString().slice(0, 10),
        depends_on: [],
      }));
    return {
      profile: {
        values: split(draft.values),
        preferences: split(draft.preferences),
        routines: split(draft.routines),
      },
      goals,
      tasks,
      mode: draft.mode,
      calendar_known: true,
      windows: [
        {
          start: start.toISOString(),
          end: new Date(start.getTime() + hours * 3600000).toISOString(),
        },
      ],
    };
  };
  const start = (intent: Schema['GoalRequest']['intent'] = 'PLAN') => {
    try {
      setError('');
      void goalStart({ ...context(), request_id: Crypto.randomUUID(), intent, message });
    } catch (e) {
      setError(e instanceof Error ? e.message : '입력을 확인해 주세요.');
    }
  };
  const decide = (action: Schema['Decision']['action'], topic_id?: string) => {
    if (!workspace?.run || !waiting) return;
    try {
      setError('');
      const changes = ['update', 'replan'].includes(action)
        ? context()
        : action === 'revise'
          ? (() => {
              const c = context();
              return { tasks: c.tasks, windows: c.windows, mode: c.mode };
            })()
          : {};
      void goalResume({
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
        <Text style={ui.body}>
          {new Date(step.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ·{' '}
          {step.minutes}분
        </Text>
      </View>
    ));
  return (
    <Page title="목표와 일정" back>
      <Button
        label="도움이 필요해요"
        variant="ghost"
        disabled={helpBusy}
        onPress={() => void event('help')}
      />
      {mode === 'preview' && (
        <Card>
          <Text style={ui.body}>
            새 목표·일정 계획은 연결된 서버에서 검토해요. 합성 에이전트로 API 키 없이 확인할 수
            있어요.
          </Text>
          <Button label="목표 서버 연결" onPress={() => void setMode('api')} />
        </Card>
      )}
      {!!error && <Alert tone="error" message={error} />}
      {!!pendingCount && (
        <Text style={ui.body}>입력을 저장했어요. 연결되면 같은 요청으로 이어가요.</Text>
      )}
      <Card>
        <Text style={ui.subheading}>나의 방향과 여건</Text>
        <TextField
          label="중요하게 여기는 가치"
          value={draft.values}
          onChangeText={(values) => update({ values })}
        />
        <TextField
          label="선호와 성향"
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
        <TextField
          label="예정된 과업"
          helper="한 줄에 하나씩 입력해요. 비워두면 활동 방향을 제안해요."
          multiline
          value={draft.task}
          onChangeText={(task) => update({ task })}
          maxLength={700}
        />
        <TextField
          label="과업별 예상 시간(분)"
          keyboardType="numeric"
          value={draft.minutes}
          onChangeText={(minutes) => update({ minutes })}
        />
        <TextField
          label="지금부터 가능한 시간(시간)"
          keyboardType="numeric"
          value={draft.hours}
          onChangeText={(hours) => update({ hours })}
        />
        <ChoiceChips
          options={[
            { value: 'general', label: '중요도 우선' },
            { value: 'rush', label: '마감 우선' },
          ]}
          value={draft.mode}
          onChange={(mode) => update({ mode })}
        />
        <Button
          label="계획 제안받기"
          disabled={!ready || unavailable || mode !== 'api' || !!waiting}
          onPress={() => start()}
        />
      </Card>
      {waiting && (
        <Card>
          <Text style={ui.subheading}>
            {
              {
                topic_choice: '활동 방향 선택',
                conditions: '조건 다시 확인',
                plan_approval: '계획 확인',
                review: '회고와 다음 선택',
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
                  CALENDAR_CHANGED: '다른 일정이 반영됐어요. 다시 배치해 볼까요?',
                } as Record<string, string>
              )[waiting.reason] ?? '현재 조건을 확인하고 다시 제안받을 수 있어요.'}
            </Text>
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
          {waiting.actions
            .filter((a) => a !== 'select')
            .map((a) => (
              <Button
                key={a}
                variant={a === 'approve' ? 'primary' : 'secondary'}
                disabled={unavailable}
                label={
                  (
                    {
                      approve: '이 계획 승인',
                      revise: '입력한 조건으로 수정',
                      cancel: '계획 취소',
                      defer: '나중에 정하기',
                      update: '입력한 조건 반영',
                      replan: '다시 계획하기',
                      record: '회고 저장',
                      rest: '쉬어가기',
                    } as Record<string, string>
                  )[a] ?? a
                }
                onPress={() => decide(a as Schema['Decision']['action'])}
              />
            ))}
        </Card>
      )}
      {workspace?.plans
        ?.filter((p) => !p.retired_at)
        .map((plan) => (
          <Card key={plan.id}>
            <Text style={ui.subheading}>승인된 일정</Text>
            {plan.steps.map((step) => {
              const done = workspace.completions?.some(
                (c) => c.plan === plan.id && c.step === step.id,
              );
              return (
                <View key={step.id} style={{ gap: 8 }}>
                  <Text style={ui.body}>
                    {step.title} · {step.minutes}분 · {done ? '완료' : '예정'}
                  </Text>
                  <Text style={ui.caption}>{new Date(step.start).toLocaleString()}</Text>
                  {!done && (
                    <>
                      <Button
                        label={`${step.title} 완료`}
                        disabled={unavailable}
                        onPress={() => void goalComplete(plan, step.id, 'app')}
                      />
                      <Button
                        variant="ghost"
                        label={`${step.title} 클리커 완료`}
                        disabled={unavailable}
                        onPress={() => void goalComplete(plan, step.id, 'simulator')}
                      />
                    </>
                  )}
                </View>
              );
            })}
          </Card>
        ))}
      <Card>
        <Text style={ui.subheading}>누적 기록</Text>
        <Text style={ui.body}>
          완료 {workspace?.completions?.length ?? 0}단계 · 보상{' '}
          {workspace?.rewards?.reduce((sum, r) => sum + r.earned, 0) ?? 0}점
        </Text>
      </Card>
      <Card>
        <TextField label="경험이나 질문" multiline value={message} onChangeText={setMessage} />
        <Button
          label="회고하기"
          disabled={unavailable || mode !== 'api' || !!waiting}
          onPress={() => start('REVIEW')}
        />
        <Button
          label="질문하기"
          disabled={unavailable || mode !== 'api' || !!waiting}
          onPress={() => start('CHAT')}
        />
        {typeof workspace?.run?.result?.reply === 'string' && (
          <Text style={ui.body}>{workspace.run.result.reply}</Text>
        )}
      </Card>
    </Page>
  );
}
