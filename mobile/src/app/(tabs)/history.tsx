import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { dateLabel, outcomes } from '../../components/format';
import { Button, Card, ListRow, Pagination, SectionTitle } from '../../components/ui';
import { space } from '../../design';
import { useSession } from '../../state/SessionProvider';
import { colors, ui } from '../../theme';
const PAGE_SIZE = 6;
export default function History() {
  const { state, experience } = useSession();
  const [page, setPage] = useState(1);
  const workspace = state?.goal_workspace;
  const reports = [...(workspace?.completions ?? [])].sort(
    (a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at),
  );
  const history = state?.history ?? [];
  const pageCount = Math.max(1, Math.ceil(history.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const items = history.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  return (
    <Page title="기록장">
      {reports.length > 0 && (
        <View>
          <SectionTitle title="실천한 행동" />
          {reports.map((c) => {
            const step = workspace?.plans
              ?.find((p) => p.id === c.plan)
              ?.steps.find((s) => s.id === c.step);
            return (
              <ListRow
                key={c.plan + c.step}
                testID="history-completion"
                leading="check"
                title={step?.title ?? '완료한 단계'}
                description={
                  dateLabel(c.occurred_at) +
                  ' · ' +
                  new Date(c.occurred_at).toLocaleTimeString('ko-KR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                }
                meta="완료"
                trailing="none"
              />
            );
          })}
        </View>
      )}
      <ListRow
        title="이번 주 일기장"
        description="활동과 기분을 함께 돌아봐요"
        leading="book"
        onPress={() => router.navigate('/journal')}
      />
      {!history.length && !state?.goal_workspace?.completions?.length ? (
        <Card variant="filled" style={{ alignItems: 'center', paddingVertical: space.huge }}>
          <Icon name="leaf" size={36} color={colors.success} />
          <Text style={ui.heading}>아직 기록한 활동이 없어요</Text>
          <Text style={[ui.body, { textAlign: 'center' }]}>
            작게 해본 일도, 쉬어간 날도 남길 수 있어요.
          </Text>
          <Button label="오늘의 부탁 보기" inline onPress={() => router.navigate('/')} />
        </Card>
      ) : (
        <View style={{ gap: space.lg }}>
          <View>
            {items.map((h) => {
              const scores = [
                h.details?.pleasure != null ? `즐거움 ${h.details.pleasure}` : null,
                h.details?.importance != null ? `중요도 ${h.details.importance}` : null,
              ].filter(Boolean);
              return (
                <ListRow
                  key={h.event_id}
                  title={h.title}
                  description={[dateLabel(h.created_at), scores.join(', ')]
                    .filter(Boolean)
                    .join(' · ')}
                  meta={outcomes[h.outcome]}
                  tone={h.outcome === 'COMPLETED' ? 'success' : 'default'}
                  accessibilityLabel={`${h.title} 기록 상세`}
                  onPress={() =>
                    router.navigate({ pathname: '/record', params: { id: h.event_id } })
                  }
                />
              );
            })}
          </View>
          <Pagination page={current} pageCount={pageCount} onChange={setPage} />
        </View>
      )}
      {experience.checkins.length > 0 && (
        <View style={{ gap: space.md }}>
          <SectionTitle title="남겨둔 기분" />
          {experience.checkins.slice(0, 4).map((c) => (
            <View key={c.id} style={{ gap: 2 }}>
              <Text style={ui.caption}>
                {dateLabel(c.created_at)}, {c.mood != null ? `기분 ${c.mood}/5` : '기분 미선택'}
                {c.energy != null ? `, 에너지 ${c.energy}/5` : ''}
              </Text>
              {!!c.note && <Text style={ui.body}>{c.note}</Text>}
            </View>
          ))}
        </View>
      )}
    </Page>
  );
}
