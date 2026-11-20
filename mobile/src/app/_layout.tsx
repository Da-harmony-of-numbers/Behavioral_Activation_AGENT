import { useFonts } from 'expo-font';
import { Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '../components/ui';
import { SessionProvider, useSession } from '../state/SessionProvider';
import { colors } from '../theme';
function Navigator() {
  const { state, settings, ready } = useSession();
  const pathname = usePathname();
  useEffect(() => {
    if (state?.support_hold && !['/support', '/settings', '/workflow'].includes(pathname))
      router.replace('/support');
    else if (
      ready &&
      state &&
      !state.support_hold &&
      ((!state.profile && !state.goal_workspace) || !settings.onboarding_complete) &&
      !['/onboarding', '/support', '/settings', '/workflow'].includes(pathname)
    )
      router.replace('/onboarding');
  }, [state, settings.onboarding_complete, ready, pathname]);
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: settings.reduced_motion ? 'none' : 'default',
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="support" options={{ gestureEnabled: false }} />
      </Stack>
    </>
  );
}
export default function Layout() {
  // 본문·제목 서체 Pretendard(OFL). 로드에 실패하면 시스템 서체로 표시합니다.
  const [fontsReady, fontError] = useFonts({
    'Pretendard-Light': require('pretendard/dist/public/static/Pretendard-Light.otf'),
    'Pretendard-Regular': require('pretendard/dist/public/static/Pretendard-Regular.otf'),
    'Pretendard-Medium': require('pretendard/dist/public/static/Pretendard-Medium.otf'),
    'Pretendard-SemiBold': require('pretendard/dist/public/static/Pretendard-SemiBold.otf'),
  });
  if (!fontsReady && !fontError)
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <SessionProvider>
          <Navigator />
        </SessionProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
