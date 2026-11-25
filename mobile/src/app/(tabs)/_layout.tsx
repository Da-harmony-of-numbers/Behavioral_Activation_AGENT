import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs } from 'expo-router';
import { Icon, type IconName } from '../../components/Icon';
import { fontFamily } from '../../design';
import { colors } from '../../theme';
import { useSession } from '../../state/SessionProvider';
const tabs: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: '홈', icon: 'home' },
  { name: 'chat', title: '대화', icon: 'chat' },
  { name: 'history', title: '기록장', icon: 'book' },
  { name: 'goals', title: '계획', icon: 'sparkle' },
  { name: 'growth', title: '성장', icon: 'leaf' },
];
// 하단 탭. 흰 바탕, 위쪽 얇은 선, 활성 탭은 검정.
export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { mode } = useSession();
  const api = mode === 'api';
  const entries = api ? [tabs[0], tabs[3], tabs[4], tabs[2], tabs[1]] : tabs;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.textStrong,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.line,
          paddingTop: 8,
          height: 64 + Math.max(12, insets.bottom),
          paddingBottom: Math.max(12, insets.bottom),
        },
        tabBarLabelStyle: { fontSize: 12, fontFamily: fontFamily.medium, paddingTop: 4 },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {entries.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            href: (api && t.name === 'chat') || (!api && t.name === 'growth') ? null : undefined,
            title:
              api && t.name === 'index' ? '세계' : api && t.name === 'goals' ? '오늘' : t.title,
            tabBarIcon: ({ color }) => (
              <Icon name={t.icon} color={typeof color === 'string' ? color : colors.textMuted} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
