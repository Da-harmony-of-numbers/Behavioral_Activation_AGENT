import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { useSession } from '../state/SessionProvider';
import { usePersistentDraft } from '../state/usePersistentDraft';
import { ui } from '../theme';
import { Button, Card, TextField } from './ui';

export function SupportReentry() {
  const { state, mode, ready, busy, helpBusy, retryableCount, storageError, resumeSupport } =
    useSession();
  const [expanded, setExpanded] = useState(false);
  const [sent, setSent] = useState(false);
  const wasHeld = useRef(false);
  const form = usePersistentDraft(state ? `support-reentry:${mode}:${state.session_id}` : null, {
    message: '',
  });
  useEffect(() => {
    if (state?.support_hold) wasHeld.current = true;
    else if (ready && state && wasHeld.current) {
      wasHeld.current = false;
      void form.clear();
      router.replace('/chat');
    }
  }, [state, ready, form]);
  if (!state?.support_hold) return null;
  const waiting = busy || helpBusy || retryableCount > 0;
  return (
    <Card>
      {!expanded ? (
        <Button label="다시 이야기할게요" variant="secondary" onPress={() => setExpanded(true)} />
      ) : (
        <>
          <Text style={ui.subheading}>지금의 상태를 알려주세요</Text>
          <TextField
            label="지금의 이야기"
            value={form.draft.message}
            onChangeText={(message) => {
              setSent(false);
              form.update({ message });
            }}
            placeholder="지금 어떤 상태인지, 어떤 도움이 필요한지 적어주세요."
            multiline
            maxLength={1000}
            disabled={!form.ready || waiting}
            error={form.error ?? undefined}
          />
          {sent && !waiting && (
            <Text style={ui.body}>지원 안내를 유지하고 있어요. 지금의 상태를 다시 알려주세요.</Text>
          )}
          <Button
            label={waiting ? '입력 확인 중' : '입력 보내기'}
            disabled={
              !ready || !form.ready || waiting || storageError || !form.draft.message.trim()
            }
            onPress={async () => {
              setSent(true);
              await resumeSupport(form.draft.message);
            }}
          />
        </>
      )}
    </Card>
  );
}
