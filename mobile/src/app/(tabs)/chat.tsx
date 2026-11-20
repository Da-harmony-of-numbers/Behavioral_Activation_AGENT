import { useState } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Page } from '../../components/Page';
import { ProgressMark } from '../../components/ProgressMark';
import { Stage, Voice } from '../../components/Scene';
import { Avatar, Button, ListRow, TextField, onDark } from '../../components/ui';
import { radius, space } from '../../design';
import { useSession } from '../../state/SessionProvider';
import { colors, ui } from '../../theme';
const quickReplies = [
  '오늘의 활동을 골라볼래요',
  '지금은 조금 부담스러워요',
  '그냥 이야기하고 싶어요',
];
export default function Chat() {
  const { experience, chat, unavailable, state } = useSession();
  const [message, setMessage] = useState('');
  const send = async (text: string) => {
    if (text.trim() && (await chat(text.trim()))) setMessage('');
  };
  return (
    <Page title="대화">
      <Stage height={140} id="chat">
        <ProgressMark size={96} />
      </Stage>
      <View style={{ gap: space.lg }}>
        {experience.conversations.length ? (
          experience.conversations.map((m) =>
            m.role === 'user' ? (
              <View
                key={m.id}
                style={{
                  maxWidth: '86%',
                  alignSelf: 'flex-end',
                  backgroundColor: colors.surfaceDark,
                  borderRadius: radius.lg,
                  borderBottomRightRadius: radius.xs,
                  paddingVertical: space.md,
                  paddingHorizontal: space.lg,
                }}
              >
                <Text style={[ui.body, onDark.strong]}>{m.content}</Text>
              </View>
            ) : (
              <View
                key={m.id}
                style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}
              >
                <Avatar size={36}>
                  <ProgressMark size={30} quiet />
                </Avatar>
                <Voice style={{ flex: 1 }}>{m.content}</Voice>
              </View>
            ),
          )
        ) : (
          <Voice>오늘의 여건은 어떤가요? 편한 만큼 들려주세요.</Voice>
        )}
      </View>
      <View>
        {quickReplies.map((t) => (
          <ListRow key={t} title={t} disabled={unavailable} onPress={() => void send(t)} />
        ))}
      </View>
      {!!experience.barrier_plan_id && (
        <Button label="활동 조정하러 가기" icon="arrow" onPress={() => router.navigate('/')} />
      )}
      {!state?.profile && (
        <Button
          label="먼저 나의 취향 알려주기"
          variant="secondary"
          onPress={() => router.navigate('/onboarding')}
        />
      )}
      <View style={{ gap: space.md }}>
        <TextField
          label="직접 이야기하기"
          accessibilityLabel="느루에게 보내는 메시지"
          placeholder="지금 떠오르는 말을 적어주세요"
          multiline
          maxLength={1000}
          value={message}
          onChangeText={setMessage}
        />
        <View style={{ alignItems: 'flex-end' }}>
          <Button
            label="보내기"
            icon="arrow"
            inline
            disabled={unavailable || !message.trim()}
            onPress={() => void send(message)}
          />
        </View>
      </View>
    </Page>
  );
}
