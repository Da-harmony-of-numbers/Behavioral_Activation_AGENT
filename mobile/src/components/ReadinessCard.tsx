import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import type { Schema } from '../api/client';
import { useSession } from '../state/SessionProvider';
import { ui } from '../theme';
import { ActionRow, Button, Card, ChoiceChips } from './ui';

// Official Korean PHQ-9, health screening form 14.
const questionnaire =
  'https://www.law.go.kr/flDownload.do?bylClsCd=200203&flNm=%5B%EB%B3%84%EC%A7%80+14%5D+%EC%A0%95%EC%8B%A0%EA%B1%B4%EA%B0%95%EA%B2%80%EC%82%AC%28%EC%9A%B0%EC%9A%B8%EC%A6%9D%29+%ED%8F%89%EA%B0%80%EB%8F%84%EA%B5%AC&flSeq=160922819';
const frequency = ['전혀 아니다', '여러 날 동안', '일주일 이상', '거의 매일'];
const actionNames: Record<string, string> = {
  continue_safe: '지금은 안전해요. 이어갈게요',
  support: '안전이 걱정돼요',
  urgent_help: '지금 긴급한 도움이 필요해요',
  rest: '오늘은 쉬기',
  defer: '다음에 이어가기',
};

export function ReadinessCard({
  waiting,
  decide,
}: {
  waiting: Schema['GoalInterrupt'];
  decide: (action: Schema['Decision']['action']) => Promise<boolean | undefined>;
}) {
  const { assessment, unavailable } = useSession();
  const [answers, setAnswers] = useState<(number | null)[]>(Array(9).fill(null));
  const missing = waiting.reason === 'SCREENING_REQUIRED';
  const [error, setError] = useState('');
  async function submit() {
    if (!answers.every((a): a is number => a !== null)) return;
    const ok = await assessment(answers);
    if (ok && answers[8] === 0) await decide('update');
  }
  return (
    <Card>
      <Text style={ui.heading}>{missing ? '지난 2주의 상태 확인' : '지금의 안전 확인'}</Text>
      <Text style={ui.body}>{waiting.guidance}</Text>
      {missing && (
        <>
          <Button
            label="한글판 PHQ-9 원문 열기"
            onPress={() => {
              void Linking.openURL(questionnaire).catch(() =>
                setError('원문을 열 수 없어요. 연결한 뒤 다시 시도해 주세요.'),
              );
            }}
          />
          <Text style={ui.body}>원문 1~9번을 읽고 각 문항에 해당하는 빈도를 골라 주세요.</Text>
          {!!error && <Text style={ui.body}>{error}</Text>}
          {answers.map((value, index) => (
            <View key={index}>
              <Text style={ui.body}>문항 {index + 1}</Text>
              <ChoiceChips
                value={String(value)}
                onChange={(answer) =>
                  setAnswers((old) => old.map((v, i) => (i === index ? Number(answer) : v)))
                }
                options={frequency.map((label, i) => ({ value: String(i), label }))}
              />
            </View>
          ))}
          <Button
            label="응답 저장하고 이어가기"
            disabled={!!unavailable || answers.includes(null)}
            onPress={() => void submit()}
          />
        </>
      )}
      <ActionRow>
        {waiting.actions
          .filter((action) => action !== 'update')
          .map((action) => (
            <Button
              key={action}
              label={actionNames[action] ?? action}
              disabled={!!unavailable}
              onPress={() => void decide(action as Schema['Decision']['action'])}
            />
          ))}
      </ActionRow>
      {missing && (
        <Button
          label="응답을 이미 저장했어요"
          variant="ghost"
          disabled={!!unavailable}
          onPress={() => void decide('update')}
        />
      )}
    </Card>
  );
}
