import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { palette, space, useLayout } from '../design';
import { useSession } from '../state/SessionProvider';
import { colors } from '../theme';
import { Alert, Breadcrumbs, Button, IconButton, Skeleton, Spinner, Tooltip, TopBar } from './ui';
export function Page({
  children,
  title,
  back = false,
  home = false,
  bottom,
  breadcrumbs,
  brandHeader = false,
}: {
  children: ReactNode;
  title?: string;
  back?: boolean;
  home?: boolean;
  bottom?: ReactNode;
  brandHeader?: boolean;
  breadcrumbs?: { label: string; onPress?: () => void }[];
}) {
  const {
    settings,
    state,
    error,
    busy,
    retry,
    event,
    helpBusy,
    scenario,
    mode,
    pendingCount,
    rejectedCount,
    discardRejected,
  } = useSession();
  const { gutter, maxWidth } = useLayout();
  const connection =
    scenario === 'offline'
      ? '연결을 기다리고 있어요'
      : mode === 'preview'
        ? '예시 모드로 둘러보는 중이에요'
        : '앱에서 기록 중이에요';
  const wordmark = (
    <Image
      accessible
      accessibilityLabel="Activator"
      source={require('../../assets/world/activator.png')}
      resizeMode="contain"
      style={{ width: 152, maxWidth: '100%', height: 30, alignSelf: 'flex-start' }}
    />
  );
  return (
    <SafeAreaView
      edges={back ? ['top', 'bottom', 'left', 'right'] : ['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: mode === 'api' ? palette.canvas : colors.background }}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: gutter,
            paddingTop: space.sm,
            paddingBottom: space.xxxl,
          }}
        >
          <View style={{ width: '100%', maxWidth, alignSelf: 'center', gap: space.xl }}>
            {mode === 'api' && !brandHeader && wordmark}
            <TopBar
              identity={brandHeader && mode === 'api' ? wordmark : undefined}
              brand={home}
              title={title ?? (home ? settings.pet_name : '한 걸음')}
              subtitle={home ? connection : undefined}
              subtitleLabel="설정 열기"
              onSubtitlePress={home ? () => router.navigate('/settings') : undefined}
              back={back}
              onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              actions={
                <>
                  {(home || (mode === 'api' && !back && !state?.support_hold)) && (
                    <Tooltip label="지원 안내 열기" placement="bottom">
                      <Button
                        label="도움"
                        accessibilityLabel="도움이 필요해요"
                        variant="secondary"
                        size="sm"
                        icon="heart"
                        iconLeading
                        disabled={helpBusy}
                        onPress={() => {
                          void event('help');
                        }}
                      />
                    </Tooltip>
                  )}
                  {!back && (
                    <IconButton
                      name="settings"
                      label="설정"
                      onPress={() => router.navigate('/settings')}
                    />
                  )}
                </>
              }
            />
            {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
            {error && (
              <Alert
                tone="error"
                message={error}
                action={
                  rejectedCount
                    ? { label: '현재 상태에서 다시 선택', onPress: () => void discardRejected() }
                    : { label: '다시 시도', onPress: () => void retry() }
                }
              />
            )}
            {pendingCount > 0 && (
              <Alert
                tone="warning"
                message={
                  state?.support_hold
                    ? '지원 화면을 유지하며 연결을 기다리고 있어요.'
                    : rejectedCount
                      ? '입력한 활동이 바뀌었어요. 현재 상태를 확인해 주세요.'
                      : `입력 ${pendingCount}개를 보관했어요. 동기화 뒤 기록에 반영돼요.`
                }
                action={
                  !error && scenario !== 'offline' && !state?.support_hold
                    ? { label: '저장한 입력 다시 보내기', onPress: () => void retry() }
                    : undefined
                }
              />
            )}
            {scenario === 'offline' && mode === 'preview' && (
              <Alert
                tone="warning"
                message="연결을 기다리고 있어요. 기록은 그대로예요."
                action={{ label: '다시 연결', onPress: () => void retry() }}
              />
            )}
            {busy && (
              <View style={{ gap: space.md }}>
                <Spinner label="잠시만 기다려 주세요" />
                {scenario === 'loading' && (
                  <Button
                    label="예시 로딩 마치기"
                    variant="ghost"
                    size="sm"
                    inline
                    onPress={() => void retry()}
                  />
                )}
              </View>
            )}
            {busy && !state ? (
              <View style={{ gap: space.lg }} accessibilityLabel="불러오는 중">
                <Skeleton height={200} rounded={20} animated={!settings.reduced_motion} />
                <Skeleton height={24} width="70%" animated={!settings.reduced_motion} />
                <Skeleton height={160} rounded={20} animated={!settings.reduced_motion} />
              </View>
            ) : (
              children
            )}
          </View>
        </ScrollView>
        {bottom}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
