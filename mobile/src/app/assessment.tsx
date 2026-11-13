import { useState } from 'react';
import { router } from 'expo-router';
import { Linking, Text, View } from 'react-native';
import { Page } from '../components/Page';
import { Button, Card, ChoiceChips, ListRow } from '../components/ui';
import { space } from '../design';
import { useSession } from '../state/SessionProvider';
import { colors, ui } from '../theme';
export default function Assessment() {
  const { assessment, unavailable } = useSession();
  const [started, setStarted] = useState(false);
  const [answers, setAnswers] = useState<(number | null)[]>(Array(9).fill(null));
  return (
    <Page
      title="PHQ-9"
      back
      breadcrumbs={[
        { label: '설정', onPress: () => router.navigate('/settings') },
        { label: 'PHQ-9' },
      ]}
    >
      <Text style={ui.title}>최근 2주를 돌아봐요</Text>
      <Text style={ui.body}>
        원설문을 보며 아홉 문항의 응답을 기록할 수 있어요. 원할 때 참여해주세요.
      </Text>
      <Card variant="filled" padding={space.xl}>
        <Text style={ui.subheading}>원설문 확인</Text>
        <Text style={ui.body}>각 문항과 응답 기준은 한국어 원설문에서 확인해주세요.</Text>
        <View>
          <ListRow
            title="한국어 원설문 열기"
            trailing="external"
            onPress={() => void Linking.openURL('https://headache.or.kr/pdf/PHQ-9.pdf')}
          />
          <ListRow
            title="PHQ-9 안내 보기"
            trailing="external"
            divider={false}
            onPress={() =>
              void Linking.openURL('https://aims.uw.edu/resource/phq-9-depression-scale/')
            }
          />
        </View>
      </Card>
      {!started ? (
        <>
          <Button
            label="원설문을 보며 응답 기록하기"
            icon="arrow"
            onPress={() => setStarted(true)}
          />
          <Button label="나중에 살펴보기" variant="ghost" onPress={() => router.back()} />
        </>
      ) : (
        <>
          <Text style={ui.body}>원설문의 0–3점 응답을 골라주세요.</Text>
          {answers.map((a, i) => (
            <View
              key={i}
              style={{
                gap: space.sm,
                paddingBottom: space.lg,
                borderBottomWidth: 1,
                borderBottomColor: colors.line,
              }}
            >
              <Text style={ui.label}>{i + 1}번 문항</Text>
              <ChoiceChips
                grow
                options={[0, 1, 2, 3].map((n) => ({
                  value: n,
                  label: `${n}`,
                  accessibilityLabel: `${i + 1}번 문항 ${n}점`,
                }))}
                value={a}
                onChange={(n) => setAnswers(answers.map((v, j) => (j === i ? n : v)))}
              />
            </View>
          ))}
          <Button
            label="응답 저장"
            disabled={unavailable || answers.some((a) => a === null)}
            onPress={() =>
              void assessment(answers as number[]).then((ok) => {
                if (ok) router.replace(answers[8]! > 0 ? '/support' : '/journal');
              })
            }
          />
        </>
      )}
    </Page>
  );
}
