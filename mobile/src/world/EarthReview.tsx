import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { useSession } from '../state/SessionProvider';
import { usePersistentDraft } from '../state/usePersistentDraft';
import { ui } from '../theme';
import { ActionRow, Button, Card, Sheet } from '../components/ui';
import { coast, landscape, type Earth } from './earthArt';

export function EarthReview({ earth, growth }: { earth: Earth; growth: boolean }) {
  const { state, settings, unavailable, worldDecision } = useSession();
  const [open, setOpen] = useState(false);
  const [selected, select] = useState('');
  const memory = usePersistentDraft(state ? 'earth-review:' + state.session_id : null, {
    anniversary: false,
  });
  const value =
    settings.value_profile?.status === 'VALUE_CONFIRMED' ? settings.value_profile.value : null;
  const workspace = state?.goal_workspace;
  const linkable = (workspace?.plans ?? [])
    .filter((p) => !p.retired_at && !p.value_practice)
    .flatMap((p) =>
      p.tasks.flatMap((task) => {
        const steps = p.steps.filter((s) => s.task_id === task.id);
        const key = JSON.stringify([p.id, task.id]);
        if (
          !steps.length ||
          steps.some(
            (s) =>
              !s.start ||
              Date.parse(s.start) <= Date.now() ||
              workspace?.completions?.some((c) => c.plan === p.id && c.step === s.id),
          ) ||
          earth.linked_tasks.includes(key)
        )
          return [];
        return [{ key, plan: p.id, task: task.id, title: task.title }];
      }),
    );
  const week = earth.week;
  const qualified = earth.departure_ready;
  const choice = earth.choices.find((c) => c.plan_id === selected);
  const count = (w: typeof week) =>
    w.agreed
      ? '계획한 ' + w.agreed + '회 중 ' + w.done + '회 실천'
      : '이번 주에 정해 둔 행동이 없어요.';
  const [previous, setPrevious] = useState<number | null>(null);
  const past = earth.archives.find((a) => a.number === previous);
  return (
    <>
      {growth && (
        <Card>
          <Text style={ui.heading}>세계에 남은 발견</Text>
          <Text style={ui.body}>
            가치와 연결해 실천한 날 {earth.practice_days}일 · 다시 해본 날 {earth.repeat_days}일
          </Text>
          {earth.number === 1 &&
            coast.slice(0, earth.stage + 1).map((item, i) => (
              <View key={item.name} style={ui.row}>
                <Image
                  source={item.art}
                  style={{ width: 66, height: 46, borderRadius: 6 }}
                  accessible={false}
                />
                <Text style={ui.body}>
                  {i === 0 ? '첫 풍경 · ' : ''}
                  {item.name}
                </Text>
              </View>
            ))}
          {earth.number > 1 && <Text style={ui.body}>가져온 행동 · {earth.carried_title}</Text>}
          {earth.archives.map((a) => (
            <Button
              key={a.number}
              variant="ghost"
              label={'지난 세계 ' + a.number + ' 둘러보기'}
              onPress={() => setPrevious(a.number)}
            />
          ))}
        </Card>
      )}
      <Card>
        <Text style={ui.heading}>이번 주 실천</Text>
        <Text style={ui.caption}>
          {week.start} – {earth.week_end}
        </Text>
        <Text style={ui.subheading}>{count(week)}</Text>
        {earth.last_week && (
          <Text style={ui.caption}>
            지난주 · {earth.last_week.done}/{earth.last_week.agreed}회
          </Text>
        )}
        {growth && (
          <Text style={ui.caption}>
            {earth.required_tasks != null
              ? `가치에 연결한 과업 ${earth.required_tasks}회 중 ${earth.completed_tasks}회를 실천했어요.`
              : earth.number === 1
                ? '한 주에 합의한 행동의 절반을 실천하면 출항을 살펴볼 수 있어요.'
                : earth.number === 2
                  ? '한 주에 75%를 실천하고 다시 고른 행동을 해보면 출항을 살펴볼 수 있어요.'
                  : '두 주 동안 매주 75%를 실천하면 출항을 살펴볼 수 있어요.'}
          </Text>
        )}
        {qualified && (
          <>
            <Text style={ui.body}>
              지금 세계에 머물거나 다음 세계에서 이어갈 행동을 고를 수 있어요.
            </Text>
            <Button
              label="다음 세계 살펴보기"
              disabled={!!unavailable}
              onPress={() => {
                select('');
                setOpen(true);
              }}
            />
          </>
        )}
      </Card>
      {growth && value && linkable.length > 0 && (
        <Card>
          <Text style={ui.heading}>일정에서 실천할 행동 고르기</Text>
          <Text style={ui.body}>
            ‘{value}’와 이어지는 일정을 고르면 이번 주 실천 약속에 한 번 반영돼요.
          </Text>
          {linkable.map((item) => (
            <Button
              key={item.key}
              label={item.title + ' 연결하기'}
              variant="secondary"
              disabled={!!unavailable}
              onPress={() =>
                worldDecision({
                  action: 'link',
                  world: earth.number,
                  plan_id: item.plan,
                  task_id: item.task,
                })
              }
            />
          ))}
        </Card>
      )}
      {earth.journey_day >= 66 && memory.ready && !memory.draft.anniversary && (
        <Card>
          <Text style={ui.heading}>66일의 실천 여정 돌아보기</Text>
          <Text style={ui.body}>여기까지 이어온 행동 중 어느 것이 일상에 남았나요?</Text>
          <Button
            label="돌아봤어요"
            variant="secondary"
            onPress={() => memory.update({ anniversary: true })}
          />
        </Card>
      )}
      <Sheet
        visible={open && !!qualified && !state?.support_hold}
        title="다음 세계로 가져갈 행동"
        onClose={() => setOpen(false)}
      >
        <Text style={ui.body}>
          다시 해볼 만했던 행동을 하나 골라주세요. 행동의 크기와 횟수는 그대로 이어갈 수 있어요.
        </Text>
        {earth.choices.map((c) => (
          <Button
            key={c.plan_id}
            label={c.title}
            variant={c.plan_id === selected ? 'primary' : 'secondary'}
            onPress={() => select(c.plan_id)}
          />
        ))}
        <ActionRow>
          <Button
            label="출항하기"
            disabled={!choice || !!unavailable}
            onPress={async () => {
              if (
                choice &&
                (await worldDecision({
                  action: 'depart',
                  world: earth.number,
                  plan_id: choice.plan_id,
                }))
              )
                setOpen(false);
            }}
          />
          <Button label="여기 머물기" variant="secondary" onPress={() => setOpen(false)} />
        </ActionRow>
      </Sheet>
      <Sheet visible={!!past} title={'지난 세계 ' + previous} onClose={() => setPrevious(null)}>
        {past && (
          <>
            <Image
              source={landscape(past.number, past.stage).art}
              style={{ width: '100%', aspectRatio: 1.38 }}
              resizeMode="contain"
            />
            <Text style={ui.body}>
              {landscape(past.number, past.stage).name} · 실천 {past.practice_days}일
            </Text>
          </>
        )}
      </Sheet>
    </>
  );
}
