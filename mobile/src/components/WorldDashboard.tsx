import { router, useFocusEffect } from 'expo-router';
import { localDay, practiceDay, areas } from '../state/lifeAreas';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Schema } from '../api/client';
import * as Crypto from 'expo-crypto';
import { usePersistentDraft } from '../state/usePersistentDraft';
import { useSession } from '../state/SessionProvider';
import { palette, space } from '../design';
import { ui } from '../theme';
import { Page } from './Page';
import { Arrival } from '../world/Arrival';
import { EarthReview } from '../world/EarthReview';
import { PlazaPanel } from '../world/PlazaPanel';
import type { Destination } from '../world/types';
import { Button, Card, Sheet, Tag } from './ui';

const artifacts: Record<string, string> = {
  artifact_a: '나무',
  artifact_b: '작은 생명',
  artifact_c: '광물',
};

export function WorldDashboard({ growth = false }: { growth?: boolean }) {
  const {
    state,
    settings,
    goalStart,
    worldDecision,
    unavailable,
    seenWorldChange,
    updateSeenWorld,
    completionPending,
    goalDepart,
  } = useSession();
  const profile = settings.value_profile;
  const workspace = state?.goal_workspace;
  const rewards = workspace?.rewards ?? [];
  const points = rewards.reduce((sum, r) => sum + r.earned, 0);
  const world = workspace?.world;
  const earth = workspace?.earth;
  const [legacy, setLegacy] = useState(false);
  const visibleEarth = legacy ? null : earth;
  const [open, setOpen] = useState<Exclude<Destination, 'stop'> | null>(null);
  const [exploring, setExploring] = useState(false);
  const acknowledge = useCallback(
    (id: string) => updateSeenWorld({ change: id }),
    [updateSeenWorld],
  );
  const completions = workspace?.completions ?? [];
  const today = localDay();
  const visit = usePersistentDraft(state && !growth ? 'home-visit:' + state.session_id : null, {
    last: '',
    offer: '',
    rest: '',
  });
  const { ready: visitReady, draft: visitState, update: updateVisit } = visit;
  useFocusEffect(
    useCallback(() => {
      if (!visitReady || visitState.last === today) return;
      const days = visitState.last
        ? (Date.parse(today) - Date.parse(visitState.last)) / 86400000
        : 0;
      updateVisit({ last: today, offer: days >= 7 ? today : '', rest: '' });
    }, [visitReady, today, visitState.last, updateVisit]),
  );
  const returning = !!workspace?.habit && visitReady && visitState.offer === today;
  const dayRest = visitReady && visitState.rest === today;
  const todaySteps = (workspace?.plans ?? [])
    .filter((p) => !p.retired_at)
    .flatMap((p) =>
      p.steps
        .filter((s) => practiceDay(p, s) === today)
        .map((s) => ({ plan: p.id, step: s, cue: p.cue })),
    )
    .sort((a, b) => (a.step.start ?? '').localeCompare(b.step.start ?? ''));
  const next = todaySteps.find(
    ({ plan, step }) => !completions.some((c) => c.plan === plan && c.step === step.id),
  );
  const waiting = workspace?.run?.interrupts[0];
  const prompts: Record<Schema['GoalInterrupt']['kind'], string> = {
    first_action: '첫 행동을 확인해 주세요',
    topic_choice: '어떤 행동부터 해볼까요?',
    conditions: '가능한 시간을 알려 주세요',
    plan_approval: '오늘의 계획을 확인해 주세요',
    review: '오늘 경험을 돌아볼까요?',
  };
  const latestReport = completions
    .filter((item) => localDay(new Date(item.occurred_at)) === today)
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at))[0];
  const finishedAction =
    latestReport && !next && !waiting
      ? workspace?.plans
          ?.find((p) => p.id === latestReport.plan)
          ?.steps.find((s) => s.id === latestReport.step)?.title
      : undefined;
  const actionHeading = waiting
    ? (waiting.draft?.steps[0]?.title ?? waiting.proposal?.action ?? prompts[waiting.kind])
    : (next?.step.title ?? finishedAction ?? '오늘, 무엇부터 해볼까요?');
  const collection = [
    ...new Set(rewards.flatMap((r) => (r.cosmetic ? [artifacts[r.cosmetic] ?? r.cosmetic] : []))),
  ];
  const goToday = () => router.navigate('/goals');
  const pick = (place: Destination) => {
    if (state?.support_hold) return;
    if (place === 'stop') router.navigate('/agenda');
    else setOpen(place);
  };
  const stage = world?.stage ?? 0;
  const discoveries = ['창불과 광장의 고양이', '정류장 불빛과 전차', '광장 나무와 다음 여정 표지'];
  if (state?.support_hold)
    return (
      <Page title="지원">
        <Button label="지원 화면 열기" onPress={() => router.replace('/support')} />
      </Page>
    );
  return (
    <Page title={growth ? '세계의 성장' : '나의 세계'} brandHeader={!growth}>
      {earth && !legacy && <Arrival world={earth.number} reduced={settings.reduced_motion} />}
      {growth && !exploring ? (
        <Button
          label={visibleEarth ? '세계 둘러보기' : '광장 둘러보기'}
          variant="secondary"
          onPress={() => setExploring(true)}
        />
      ) : (
        <PlazaPanel
          world={world}
          earth={visibleEarth}
          active={!!(world || earth) && !state?.support_hold}
          reduceMotion={settings.reduced_motion}
          seen={seenWorldChange}
          acknowledge={acknowledge}
          actionInDock={!growth && !!visibleEarth}
          onPick={pick}
        />
      )}
      <Sheet
        title={
          {
            cat: visibleEarth ? '해안의 탐사 동료' : '광장의 고양이',
            marker: '다음 여정 표지',
            house: '오늘의 행동',
          }[open ?? 'house']
        }
        visible={!!open && !state?.support_hold}
        onClose={() => setOpen(null)}
      >
        {open === 'marker' ? (
          world?.departed_on ? (
            <>
              <Text style={ui.heading}>다음 세계를 준비하고 있어요</Text>
              <Text style={ui.body}>
                {world.departed_on}에 출발을 정했어요. 다음 세계가 열리면 이 출발 기록에서 이어서
                시작해요. 그동안 광장은 지금 모습 그대로 둘러볼 수 있어요.
              </Text>
              <Button label="광장으로 돌아가기" variant="secondary" onPress={() => setOpen(null)} />
            </>
          ) : (
            <>
              <Text style={ui.heading}>다음 여정이 열렸어요</Text>
              <Text style={ui.body}>
                함께한 실천일 {world?.practice_days ?? 0}일로 이 마을을 떠날 항로가 열렸어요.
                출발해도 고양이와 광장의 불빛은 그대로 남아요.
              </Text>
              <Button
                label="출발"
                disabled={!!unavailable}
                onPress={async () => {
                  // Close the sheet so the farewell plays on the plaza, not behind it.
                  if (await goalDepart()) setOpen(null);
                }}
              />
              <Button label="여기 더 머물기" variant="ghost" onPress={() => setOpen(null)} />
            </>
          )
        ) : open === 'cat' ? (
          <Text style={ui.body}>
            {visibleEarth
              ? visibleEarth.companion_day +
                '에 해안에서 처음 만났어요. 다시 실천한 날 물가로 찾아왔어요.'
              : world?.cat_found_on + '에 처음 만났어요. 광장에 오면 이곳에서 쉬고 있어요.'}
          </Text>
        ) : (
          <>
            <Text style={ui.heading}>{actionHeading}</Text>
            {!!next && (
              <Text style={ui.body}>
                {next.step.minutes}분 ·{' '}
                {next.step.start
                  ? new Date(next.step.start).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : next.cue || '편한 때'}
              </Text>
            )}
            <Button
              label="오늘의 미션 열기"
              onPress={() => {
                setOpen(null);
                goToday();
              }}
            />
          </>
        )}
      </Sheet>
      {completionPending && (
        <Text accessibilityLiveRegion="polite" style={ui.caption}>
          완료 기록 전송 중 · 저장되면 세계에 반영돼요.
        </Text>
      )}
      {growth && visibleEarth && (
        <EarthReview key={visibleEarth.number} earth={visibleEarth} growth />
      )}
      {(growth || !visibleEarth) && (
        <View style={ui.between}>
          <View style={{ flex: 1 }}>
            <Text style={ui.caption}>나의 습관</Text>
            <Text style={ui.subheading}>{workspace?.habit?.title ?? '첫 습관을 기다리는 중'}</Text>
          </View>
          {(!earth || growth) && <Text style={ui.heading}>{points} XP</Text>}
        </View>
      )}
      {!growth && returning && !dayRest && (
        <Card>
          <Text style={ui.heading}>지난 실천에서 이어갈까요?</Text>
          <Button
            label="지난 행동 이어가기"
            onPress={() => {
              updateVisit({ offer: '' });
              goToday();
            }}
          />
          {!waiting && !todaySteps.length && (
            <Button
              label="5분 이내로 다시 시작하기"
              disabled={!!unavailable}
              variant="secondary"
              onPress={async () => {
                if (
                  await goalStart({
                    request_id: Crypto.randomUUID(),
                    intent: 'HABIT',
                    local_day: today,
                    energy: 'low',
                    mode: 'general',
                    calendar_known: false,
                    windows: [],
                    message: '',
                  })
                ) {
                  updateVisit({ offer: '' });
                  goToday();
                }
              }}
            />
          )}
          <Button
            label="오늘은 쉬기"
            variant="ghost"
            onPress={() => updateVisit({ offer: '', rest: today })}
          />
        </Card>
      )}
      {!growth && dayRest && (
        <Card>
          <Text style={ui.heading}>오늘은 여기서 쉬어요.</Text>
          <Button
            label="다시 미션 보기"
            variant="secondary"
            onPress={() => updateVisit({ rest: '' })}
          />
        </Card>
      )}
      {!growth && profile?.status === 'AREA_ONLY' && (
        <Card>
          <Text style={ui.heading}>
            선택해 둔 ‘{areas[profile.area].label}’에서 소중한 가치 한 문장만 정해볼까요?
          </Text>
          <Button label="가치 정하기 이어가기" onPress={() => router.navigate('/onboarding')} />
        </Card>
      )}
      {growth ? (
        <>
          {!visibleEarth && (
            <Card>
              <Text style={ui.heading}>광장의 변화</Text>
              <Text style={ui.body}>
                {world?.departed_on
                  ? `${world.departed_on}에 출발을 정했어요. 다음 세계를 준비하고 있어요.`
                  : stage === 3
                    ? '광장의 세 가지 변화를 모두 만났어요. 다음 여정 표지에서 출발할 수 있어요.'
                    : `다음 실천일에 만날 변화 · ${discoveries[stage]}`}
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${(stage / 3) * 100}%` }]} />
              </View>
              <Text style={ui.caption}>함께한 실천일 {world?.practice_days ?? 0}일</Text>
              {discoveries.slice(0, stage).map((item) => (
                <Text key={item} style={ui.body}>
                  {item}
                </Text>
              ))}
              {!!world && (world.voyage > 1 || world.legacy_stage > 0) && (
                <Text style={ui.caption}>
                  지난 여정 · 세계 {world.voyage} · {['마을', '숲', '기지'][world.legacy_stage]}
                </Text>
              )}
            </Card>
          )}
          <Card>
            <Text style={ui.subheading}>발견한 것들</Text>
            {collection.length ? (
              collection.map((name) => <Tag key={name} label={name} tone="success" />)
            ) : (
              <Text style={ui.body}>첫 과업을 마치면 세계에 발견물이 더해져요.</Text>
            )}
            <Text style={ui.caption}>지금까지 완료한 단계 {completions.length}개</Text>
          </Card>
        </>
      ) : profile?.status === 'AREA_ONLY' || returning || dayRest ? null : (
        <Card style={styles.dock} padding={20}>
          <Text style={ui.label}>
            {finishedAction
              ? '오늘 실천한 행동'
              : waiting?.kind === 'plan_approval'
                ? '승인 전'
                : '오늘의 행동'}
          </Text>
          <Text accessibilityRole="header" style={ui.heading}>
            {actionHeading}
          </Text>
          {!!next && !waiting ? (
            <Text style={ui.body}>
              {next.step.start
                ? new Date(next.step.start).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : next.cue || '편한 때'}{' '}
              · {next.step.minutes}분
            </Text>
          ) : (
            !!workspace?.habit?.title &&
            workspace.habit.title !== actionHeading && (
              <Text style={ui.caption}>{workspace.habit.title}</Text>
            )
          )}
          <Button
            label={
              waiting
                ? '계획 확인하기'
                : finishedAction
                  ? '기록 보기'
                  : next
                    ? '실천 기록하기'
                    : workspace?.habit
                      ? '다음 행동 정하기'
                      : '첫 행동 정하기'
            }
            onPress={finishedAction ? () => router.navigate('/history') : goToday}
            disabled={!state || !!completionPending}
            icon="arrow"
          />
        </Card>
      )}
      {!growth && visibleEarth && (
        <View style={ui.row}>
          <Button
            label="전체 일정 보기"
            variant="ghost"
            size="sm"
            inline
            icon="agenda"
            iconLeading
            onPress={() => pick('stop')}
          />
          {visibleEarth.number === 1 && !!visibleEarth.companion_day && (
            <Button
              inline
              size="sm"
              variant="ghost"
              label="탐사 동료 보기"
              onPress={() => pick('cat')}
            />
          )}
        </View>
      )}
      {!growth && visibleEarth && (
        <EarthReview key={visibleEarth.number} earth={visibleEarth} growth={false} />
      )}
      {workspace && !earth && (
        <Button
          label="원시 지구 여정 시작"
          variant="secondary"
          disabled={!!unavailable}
          onPress={() => worldDecision({ action: 'begin', world: 0 })}
        />
      )}
      {earth?.legacy_available && growth && (
        <Button
          label={legacy ? '현재 세계로' : '지난 광장 보기'}
          variant="ghost"
          onPress={() => setLegacy((v) => !v)}
        />
      )}
    </Page>
  );
}
const styles = StyleSheet.create({
  dock: { backgroundColor: palette.paper, borderColor: '#DADCCE', gap: space.md },
  track: { height: 8, backgroundColor: '#DBDFD4', borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: '#55694F' },
});
