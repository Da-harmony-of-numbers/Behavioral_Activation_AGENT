import { useState } from 'react';
import { Text, View } from 'react-native';
import { Page } from '../../components/Page';
import { CatCompanion } from '../../components/CatCompanion';
import { Icon, type IconName } from '../../components/Icon';
import { Stage } from '../../components/Scene';
import { Avatar, Button, ListRow, SectionTitle, Sheet, StatTile } from '../../components/ui';
import { space } from '../../design';
import { useSession } from '../../state/SessionProvider';
import { colors, ui } from '../../theme';
const stages: { name: string; minimum: number; description: string; icon: IconName }[] = [
  { name: '첫 만남', minimum: 0, description: '서로의 속도를 알아가는 모습이에요.', icon: 'heart' },
  { name: '작은 동행', minimum: 5, description: '나눈 경험을 작은 잎으로 간직해요.', icon: 'leaf' },
  {
    name: '편안한 사이',
    minimum: 12,
    description: '곁에 쌓인 기억이 반짝이는 모습이에요.',
    icon: 'sparkle',
  },
];
export default function Collection() {
  const { state, settings } = useSession();
  const [selected, setSelected] = useState<number | null>(null);
  const growth = state?.growth ?? 0;
  const found = stages.filter((s) => growth >= s.minimum).length;
  return (
    <Page title="도감">
      <Text style={ui.body}>함께 보낸 시간이 우리만의 모습이 돼요.</Text>
      <Stage height={260} id="collection">
        <CatCompanion size={200} />
      </Stage>
      <View style={{ gap: space.xs }}>
        <Text style={ui.title}>{settings.pet_name}</Text>
        <Text style={ui.body}>조용히 곁을 지키는 라벤더 고양이</Text>
      </View>
      <View style={[ui.row, { gap: space.lg, alignItems: 'flex-start' }]}>
        <StatTile value={growth} label="함께 나눈 경험" hint="쉬어가는 날에도 그대로예요" />
        <StatTile value={found} label="발견한 모습" hint={`전체 ${stages.length}가지`} />
      </View>
      <Button
        label="느루에 대해 더 보기"
        variant="secondary"
        icon="arrow"
        inline
        onPress={() => setSelected(-1)}
      />
      <View>
        <SectionTitle title="함께 발견할 모습" />
        {stages.map((s, i) => {
          const unlocked = growth >= s.minimum;
          return (
            <ListRow
              key={s.name}
              title={s.name}
              description={unlocked ? '함께 발견한 모습' : `${s.minimum}개의 경험을 나누면 만나요`}
              leading={
                <Avatar size={40} tone={unlocked ? 'accent' : 'muted'}>
                  <Icon
                    name={s.icon}
                    size={20}
                    color={unlocked ? colors.accentStrong : colors.textMuted}
                  />
                </Avatar>
              }
              meta={unlocked ? '발견' : '아직'}
              tone={unlocked ? 'success' : 'default'}
              accessibilityLabel={`${s.name} 보기`}
              onPress={() => setSelected(i)}
            />
          );
        })}
      </View>
      <Sheet
        title={selected === -1 ? settings.pet_name : (stages[selected ?? 0]?.name ?? '')}
        visible={selected !== null}
        onClose={() => setSelected(null)}
      >
        <Stage height={200} id="sheet">
          <CatCompanion size={150} />
        </Stage>
        <Text style={ui.body}>
          {selected === -1
            ? '느루는 서두르지 않고 내 이야기를 들어줘요. 작게 해본 일과 쉬어간 경험을 함께 기억해요.'
            : stages[selected ?? 0]?.description}
        </Text>
        <Text style={ui.caption}>
          성장은 경험을 나눈 기록이에요. 쉬는 동안에도 줄어들지 않아요.
        </Text>
      </Sheet>
    </Page>
  );
}
