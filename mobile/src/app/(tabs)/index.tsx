import { router, Redirect } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ProgressMark } from '../../components/ProgressMark';
import { DailyCheckin } from '../../components/DailyCheckin';
import { Page } from '../../components/Page';
import { DifficultySheet, Reflection } from '../../components/ActivityFlow';
import { Stage, Voice, josa } from '../../components/Scene';
import { Button, Card, Divider, Sheet, Tag, onDark } from '../../components/ui';
import { space } from '../../design';
import { useSession } from '../../state/SessionProvider';
import { valueAreas } from '../../state/preview';
import { ui } from '../../theme';
const sourceLabel = (source: string) =>
  source === 'simulator'
    ? '가상 클리커로 알려줬어요.'
    : source === 'clicker'
      ? '클리커로 알려줬어요.'
      : '앱에서 알려줬어요.';
function Home() {
  const {
    state,
    settings,
    experience,
    unavailable,
    decide,
    event,
    review,
    visit,
    canPlan,
    difficultyRequested,
    dismissDifficulty,
  } = useSession();
  const [alternatives, setAlternatives] = useState(false);
  const [difficulty, setDifficulty] = useState(false);
  const [dismissedBarrier, setDismissedBarrier] = useState<string | null>(null);
  const p = state?.plan;
  const resting = experience.resting || experience.days_away > 0;
  const record = state?.history.find((h) => h.plan_id === p?.plan_id);
  const growth = state?.growth ?? 0;
  const phase = growth < 5 ? '서로 알아가는 중' : growth < 12 ? '일상을 나누는 중' : '편안한 사이';
  const valueLabel = (value?: string) => valueAreas.find((v) => v.value === value)?.label ?? '';
  return (
    <Page home>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="느루 쓰다듬기"
        disabled={unavailable || (state?.active_plan ?? p)?.status === 'CONFIRMED'}
        accessibilityState={{
          disabled: unavailable || (state?.active_plan ?? p)?.status === 'CONFIRMED',
        }}
        onPress={() => void event('pet')}
      >
        <Stage>
          <ProgressMark size={176} quiet={!!state?.support_hold} />
        </Stage>
      </Pressable>
      <Voice>{state?.message || '반가워요. 오늘의 작은 일부터 함께 골라봐요.'}</Voice>
      {!state?.profile ? (
        <Card variant="dark">
          <Tag label="처음 만남" tone="surface" />
          <Text style={[ui.title, onDark.strong]}>우리, 천천히 알아가요</Text>
          <Text style={[ui.body, onDark.muted]}>
            중요하게 여기는 일과 오늘의 여건을 알려주세요.
          </Text>
          <Button
            label="느루와 시작하기"
            variant="inverse"
            icon="arrow"
            disabled={unavailable}
            onPress={() => router.navigate('/onboarding')}
          />
        </Card>
      ) : resting ? (
        <Card variant="filled">
          <Text style={ui.heading}>
            {experience.days_away > 0 ? '다시 만나 반가워요' : '오늘은 쉬어가요'}
          </Text>
          <Text style={ui.body}>지금까지 나눈 경험은 그대로예요. 오늘 가능한 만큼만 골라봐요.</Text>
          <Button
            label="오늘의 여건 살펴보기"
            disabled={unavailable}
            onPress={() => void visit('return')}
          />
          <Button
            label="조금 더 쉬기"
            variant="ghost"
            disabled={unavailable}
            onPress={() => void visit('rest')}
          />
        </Card>
      ) : p && ['DRAFT', 'CONFIRMED'].includes(p.status) ? (
        <Card variant="dark" testID="plan-card">
          <View style={ui.between}>
            <Tag label="오늘의 부탁" tone="surface" />
            <Text style={[ui.caption, onDark.muted]}>
              {p.status === 'DRAFT' ? '선택 대기' : '함께하기로 한 활동'}
            </Text>
          </View>
          <Text style={[ui.title, onDark.strong]}>{p.title}</Text>
          <Text style={[ui.body, onDark.muted]}>
            {p.place}에서 <Text style={[ui.body, onDark.strong]}>{p.duration_minutes}분</Text>이면
            돼요. {valueLabel(p.value)}
            {josa(valueLabel(p.value), '와', '과')} 이어져요.
          </Text>
          {p.status === 'DRAFT' ? (
            <>
              <Button
                label="이 활동으로 정하기"
                variant="inverse"
                disabled={!canPlan}
                onPress={() => void decide('approve')}
              />
              <View style={[ui.between, { flexWrap: 'wrap' }]}>
                <Button
                  label="다른 부탁 보기"
                  variant="ghostInverse"
                  size="sm"
                  inline
                  disabled={!canPlan}
                  onPress={() => setAlternatives(true)}
                />
                <Button
                  label="더 작게"
                  variant="ghostInverse"
                  size="sm"
                  inline
                  disabled={!canPlan}
                  onPress={() => void decide('revise')}
                />
                <Button
                  label="나중에 고르기"
                  variant="ghostInverse"
                  size="sm"
                  inline
                  disabled={!canPlan}
                  onPress={() => void decide('cancel')}
                />
              </View>
            </>
          ) : (
            <>
              <Button
                label="다 했어요"
                variant="inverse"
                disabled={unavailable}
                onPress={() => void event('complete')}
              />
              <Button
                label="지금은 어려워요"
                variant="ghostInverse"
                disabled={unavailable}
                onPress={() =>
                  void event('skip').then((ok) => {
                    if (ok) setDifficulty(true);
                  })
                }
              />
              <Text style={[ui.caption, onDark.muted, { textAlign: 'center' }]}>
                마친 뒤 클리커로 알려줘도 좋아요.
              </Text>
            </>
          )}
        </Card>
      ) : record ? (
        <>
          <Card variant="success">
            <Tag label="오늘의 경험을 남겼어요" tone="success" icon="check" />
            <Text style={ui.heading}>{record.title}</Text>
            <Text style={ui.caption}>{sourceLabel(record.source)}</Text>
          </Card>
          <Reflection key={record.event_id} eventId={record.event_id} />
          <Button
            label="다음 작은 활동 고르기"
            variant="secondary"
            disabled={unavailable}
            onPress={() => void review('', true)}
          />
        </>
      ) : (
        <Card variant="filled">
          <Text style={ui.heading}>편한 때 다시 골라요</Text>
          <Button
            label="새로운 부탁 살펴보기"
            disabled={unavailable}
            onPress={() => void visit('return')}
          />
        </Card>
      )}
      {state?.profile && !state.support_hold && <DailyCheckin />}
      <Divider strong />
      <View style={{ gap: space.xs }}>
        <Text style={ui.body}>{growth}개의 경험을 함께 나눴어요</Text>
        <Text style={ui.caption}>
          {settings.pet_name}
          {josa(settings.pet_name, '와', '과')} {phase}
        </Text>
      </View>
      {state?.profile && !settings.onboarding_complete && (
        <Button
          label="느루와 나의 취향 설정하기"
          variant="ghost"
          icon="arrow"
          onPress={() => router.navigate('/onboarding')}
        />
      )}
      <Sheet
        title="지금 더 편한 부탁"
        visible={alternatives}
        onClose={() => setAlternatives(false)}
      >
        {p?.alternatives?.map((a, i) => (
          <Card key={a.title}>
            <Text style={ui.heading}>{a.title}</Text>
            <Text style={ui.body}>
              {a.place}에서 {a.duration_minutes}분이면 돼요.
            </Text>
            <Button
              label={`${i + 1}번 대안 선택`}
              disabled={unavailable}
              onPress={() =>
                void decide('revise', 'CHANGE', i).then((ok) => {
                  if (ok) setAlternatives(false);
                })
              }
            />
          </Card>
        ))}
      </Sheet>
      <DifficultySheet
        visible={
          difficulty ||
          difficultyRequested ||
          (!!experience.barrier_plan_id && experience.barrier_plan_id !== dismissedBarrier)
        }
        onClose={() => {
          setDifficulty(false);
          dismissDifficulty();
          setDismissedBarrier(experience.barrier_plan_id);
        }}
      />
    </Page>
  );
}

export default function HomeEntry() {
  const { mode, state } = useSession();
  return mode === 'api' && !!state?.goal_workspace ? <Redirect href="/goals" /> : <Home />;
}
