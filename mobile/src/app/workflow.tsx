import { router } from 'expo-router';
import { useState } from 'react';
import type { Scenario } from '../state/preview';
import { Text, View } from 'react-native';
import { API_URL } from '../api/client';
import { Page } from '../components/Page';
import { SupportCard } from '../components/SupportCard';
import { Button, ChoiceChips, DataTable, Dialog, SectionTitle } from '../components/ui';
import { space } from '../design';
import { useSession } from '../state/SessionProvider';
import { ui } from '../theme';
const scenarios: { value: Scenario; label: string }[] = [
  { value: 'draft', label: '활동 초안' },
  { value: 'confirmed', label: '승인된 활동' },
  { value: 'completed', label: '완료 보고' },
  { value: 'rest', label: '휴식' },
  { value: 'reentry', label: '재진입' },
  { value: 'empty', label: '빈 기록' },
  { value: 'loading', label: '로딩' },
  { value: 'error', label: '오류' },
  { value: 'offline', label: '오프라인' },
  { value: 'support', label: '지원' },
];
export default function Workflow() {
  const {
    state,
    busy,
    helpBusy,
    event,
    refresh,
    reset,
    mode,
    showScenario,
    frontClick,
    unavailable,
    ready,
  } = useSession();
  const [confirmReset, setConfirmReset] = useState(false);
  const confirmed = (state?.active_plan ?? state?.plan)?.status === 'CONFIRMED';
  return (
    <Page title="개발 도구" back>
      {mode === 'preview' && (
        <View style={{ gap: space.md }}>
          <SectionTitle title="예시 화면 상태" />
          <Text style={ui.caption}>합성 데이터를 초기화하고 선택한 상태를 열어요.</Text>
          <ChoiceChips
            options={scenarios}
            disabled={!ready}
            onChange={async (key) => {
              await showScenario(key);
              router.navigate(key === 'support' ? '/support' : key === 'empty' ? '/history' : '/');
            }}
          />
        </View>
      )}
      <View style={{ gap: space.md }}>
        <SectionTitle title="가상 클리커" />
        <Text style={ui.body}>확정된 활동이 있으면 완료 보고, 없으면 쓰다듬기로 처리해요.</Text>
        <View style={ui.row}>
          <Button
            label={confirmed ? '앞 버튼 · 완료' : '앞 버튼 · 쓰다듬기'}
            inline
            disabled={unavailable}
            onPress={() => void frontClick()}
          />
          <Button
            label="옆 버튼 · 쉬어가기"
            variant="secondary"
            inline
            disabled={unavailable}
            onPress={() =>
              void event('skip', 'simulator').then((ok) => {
                if (ok) router.navigate('/');
              })
            }
          />
          <Button
            label="길게 누르기 · 도움"
            variant="secondary"
            inline
            disabled={helpBusy}
            onPress={() => void event('help', 'simulator')}
          />
        </View>
        <Text style={ui.caption}>
          기기 입력은 시뮬레이터입니다. 실제 BLE 연동은 동일 이벤트 API에 연결합니다.
        </Text>
      </View>
      {state?.support_hold && <SupportCard />}
      <View style={{ gap: space.md }}>
        <SectionTitle title="Runtime" />
        <DataTable
          columns={[
            { key: 'item', title: '항목' },
            { key: 'value', title: '값', flex: 2 },
          ]}
          rows={[
            {
              key: 'api',
              cells: {
                item: 'API',
                value: (
                  <Text selectable style={ui.body}>
                    {API_URL}
                  </Text>
                ),
              },
            },
            {
              key: 'model',
              cells: {
                item: '모델',
                value: state?.mode === 'anthropic' ? 'Anthropic' : 'DemoProvider · 고정 예시',
              },
            },
            {
              key: 'store',
              cells: { item: '저장', value: '앱 SQLite · 웹 IndexedDB / 입력 대기 큐' },
            },
          ]}
        />
        <Text style={ui.caption}>입력은 로컬에 먼저 저장한 뒤 같은 식별자로 재전송합니다.</Text>
        <View style={ui.row}>
          <Button
            label="상태 새로고침"
            variant="secondary"
            icon="refresh"
            inline
            onPress={() => void refresh()}
          />
          <Button
            label="새 시연 세션"
            variant="ghost"
            inline
            disabled={busy || helpBusy}
            onPress={() => setConfirmReset(true)}
          />
        </View>
      </View>
      <View style={{ gap: space.md }}>
        <SectionTitle title="노드 실행 기록" />
        <Text style={ui.caption}>
          최신 실행부터 표시합니다. 사용자 원문과 모델의 내부 추론은 표시하지 않습니다.
        </Text>
        <DataTable
          columns={[
            { key: 'node', title: '노드' },
            { key: 'detail', title: '내용', flex: 2 },
          ]}
          rows={(state?.trace ?? []).map((trace, index) => ({
            key: `${trace.created_at}-${index}`,
            cells: { node: trace.node, detail: trace.detail },
          }))}
          emptyText="활동을 제안받으면 실행 경로를 볼 수 있어요."
        />
      </View>
      <Dialog
        visible={confirmReset}
        title="새 시연 세션"
        message={
          mode === 'preview'
            ? '예시 기록과 설정을 초기화하고 첫 만남부터 시작할까요?'
            : '새 세션으로 시작할까요? 이전 서버 세션은 보존됩니다.'
        }
        onClose={() => setConfirmReset(false)}
        actions={[
          {
            label: '새로 시작',
            onPress: () => {
              setConfirmReset(false);
              void reset();
            },
          },
          { label: '취소', variant: 'secondary', onPress: () => setConfirmReset(false) },
        ]}
      />
    </Page>
  );
}
