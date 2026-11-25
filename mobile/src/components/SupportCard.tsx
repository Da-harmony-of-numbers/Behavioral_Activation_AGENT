import { Linking, Text, View } from 'react-native';
import { ui } from '../theme';
import { useSession } from '../state/SessionProvider';
import { ActionRow, Button, Card, StatTile, Tag } from './ui';

// Lookup verified 2026-11-10; actual contact is always a user choice.
export function SupportCard() {
  const { state } = useSession();
  return (
    <View testID="support-card">
      <Card variant="accent">
        <Tag label="지원 안내" tone="surface" />
        <Text style={ui.heading}>지금 필요한 도움을 선택해 주세요.</Text>
        <Text style={ui.body}>
          {state?.support_hold ? '활동 제안은 잠시 멈췄어요. ' : ''}혼자 감당하기 어렵다면 가까운
          사람이나 전문 상담에 연락해 보세요.
        </Text>
        <StatTile value="109" label="자살예방상담전화" hint="24시간, 전국 어디서나" />
        <ActionRow>
          <Button
            label="109 전화 연결"
            onPress={() =>
              void Linking.openURL('tel:+82109?oai_link_source=model_response_hotline')
            }
          />
          <Button
            label="상담 안내 보기"
            variant="secondary"
            icon="external"
            onPress={() =>
              void Linking.openURL(
                'https://www.129.go.kr/109?oai_link_source=model_response_hotline',
              )
            }
          />
        </ActionRow>
      </Card>
    </View>
  );
}
