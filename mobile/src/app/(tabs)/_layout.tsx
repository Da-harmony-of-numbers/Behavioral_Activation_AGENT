import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs } from 'expo-router';
import { Icon, type IconName } from '../../components/Icon';
import { fontFamily } from '../../design';
import { colors } from '../../theme';
const tabs: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: '홈', icon: 'home' },
  { name: 'chat', title: '대화', icon: 'chat' },
  { name: 'history', title: '기록장', icon: 'book' },
  { name: 'collection', title: '도감', icon: 'sparkle' },
];
// 하단 탭. 흰 바탕, 위쪽 얇은 선, 활성 탭은 검정.
export default function TabLayout() {
  const insets = useSafeAreaInsets();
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
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarAccessibilityLabel: t.title,
            tabBarIcon: ({ color }) => (
              <Icon name={t.icon} color={typeof color === 'string' ? color : colors.textMuted} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
