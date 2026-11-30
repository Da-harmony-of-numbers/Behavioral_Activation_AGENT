import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, space } from '../design';
import { localDay } from '../state/lifeAreas';
import { ui } from '../theme';
import { Icon, type IconName } from './Icon';
import { Button, Card, IconButton } from './ui';

export function Agenda({
  selected,
  shiftDay,
  hasEntries,
  onBook,
  disabled,
  children,
  empty,
}: {
  selected: Date;
  shiftDay: (by: number) => void;
  hasEntries: (day: Date) => boolean;
  onBook: () => void;
  disabled: boolean;
  children: ReactNode;
  empty: boolean;
}) {
  const today = localDay();
  const weekday = (selected.getDay() + 6) % 7;
  const { fontScale } = useWindowDimensions();
  const dates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(selected);
    d.setDate(d.getDate() + i - weekday);
    return d;
  });
  return (
    <Card style={s.frame} padding={16}>
      <View style={ui.between}>
        <View style={s.titleGroup}>
          <Icon name="agenda" color={colors.primary} />
          <Text accessibilityRole="header" style={ui.heading}>
            나의 일정
          </Text>
        </View>
        {!empty && (
          <IconButton
            name="plus"
            label="바쁜 시간 등록"
            variant="outlined"
            disabled={disabled}
            onPress={onBook}
          />
        )}
      </View>
      <View style={ui.between}>
        <Text style={ui.subheading}>
          {selected.getFullYear()}년 {selected.getMonth() + 1}월
        </Text>
        <View style={s.arrows}>
          <IconButton name="back" label="이전 날" onPress={() => shiftDay(-1)} />
          <IconButton name="chevronRight" label="다음 날" onPress={() => shiftDay(1)} />
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.week}>
        {dates.map((d, i) => {
          const active = i === weekday;
          const isToday = localDay(d) === today;
          const marked = hasEntries(d);
          return (
            <Pressable
              key={localDay(d)}
              accessibilityRole="button"
              accessibilityLabel={[
                d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }),
                isToday && '오늘',
                marked && '일정 있음',
              ]
                .filter(Boolean)
                .join(', ')}
              accessibilityState={{ selected: active }}
              onPress={() => shiftDay(i - weekday)}
              style={({ pressed }) => [
                s.day,
                { minWidth: Math.max(44, 32 * fontScale) },
                active && s.selected,
                pressed && s.pressed,
              ]}
            >
              <Text style={[ui.caption, active && s.onBlack]}>{'월화수목금토일'[i]}</Text>
              <Text style={[ui.bodyStrong, active && s.onBlack]}>{d.getDate()}</Text>
              <View
                style={[s.dot, marked && { backgroundColor: active ? 'white' : colors.primary }]}
              />
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={s.rule} />
      <Text style={ui.label}>
        {selected.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })}
        {localDay(selected) === today ? ' · 오늘' : ''}
      </Text>
      {empty ? (
        <View style={s.empty}>
          <View style={s.disc}>
            <Icon name="sunrise" size={25} color={colors.primary} />
          </View>
          <Text style={ui.bodyStrong}>등록된 일정이 없어요</Text>
          <Text style={[ui.caption, s.center]}>
            수업이나 약속 시간을 등록하면 다른 시간에 행동을 계획할 수 있어요.
          </Text>
          <Button
            variant="secondary"
            inline
            size="sm"
            icon="plus"
            label="바쁜 시간 등록"
            disabled={disabled}
            onPress={onBook}
            style={s.emptyButton}
          />
        </View>
      ) : (
        children
      )}
    </Card>
  );
}

export function AgendaItem({
  icon,
  title,
  detail,
  children,
}: {
  icon: IconName;
  title: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <View style={s.entry}>
      <View style={s.disc}>
        <Icon name={icon} size={20} color={colors.primary} />
      </View>
      <View style={s.entryContent}>
        <Text style={ui.caption}>{detail}</Text>
        <Text style={ui.bodyStrong}>{title}</Text>
        {children}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  frame: { borderRadius: 26, gap: space.md },
  titleGroup: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  arrows: { flexDirection: 'row' },
  week: { flexGrow: 1, gap: 2 },
  day: {
    flexGrow: 1,
    flexBasis: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 2,
    borderRadius: 14,
  },
  selected: { backgroundColor: colors.primary },
  onBlack: { color: 'white' },
  pressed: { opacity: 0.7 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  rule: { height: 1, backgroundColor: colors.line },
  empty: {
    alignItems: 'center',
    backgroundColor: '#F5F4F1',
    borderRadius: 18,
    padding: space.lg,
    gap: space.sm,
  },
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F1F0ED',
  },
  emptyButton: { alignSelf: 'center' },
  center: { textAlign: 'center' },
  entry: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: space.md,
  },
  entryContent: { flex: 1, gap: space.xs },
});
