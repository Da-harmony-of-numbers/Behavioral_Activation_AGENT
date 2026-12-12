import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontFamily, radius, space, type } from '../../design';
import { ui } from '../../theme';
import { Icon } from '../Icon';
import { IconButton } from './Button';

// 화면 머리. lunit.io의 헤더처럼 왼쪽에 이름(또는 뒤로·제목), 오른쪽에 행동을 둡니다.
export function TopBar({
  title,
  subtitle,
  brand = false,
  identity,
  back = false,
  onBack,
  actions,
  onSubtitlePress,
  subtitleLabel,
}: {
  title: string;
  subtitle?: string;
  brand?: boolean;
  identity?: ReactNode;
  back?: boolean;
  onBack?: () => void;
  actions?: ReactNode;
  onSubtitlePress?: () => void;
  subtitleLabel?: string;
}) {
  return (
    <View style={styles.bar}>
      {back && onBack && <IconButton name="back" label="뒤로" onPress={onBack} />}
      <View style={{ flex: 1, gap: 2, justifyContent: 'center' }}>
        {identity ?? (
          <Text accessibilityRole="header" style={brand ? ui.title : ui.heading}>
            {title}
          </Text>
        )}
        {subtitle &&
          (onSubtitlePress ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={subtitleLabel ?? subtitle}
              onPress={onSubtitlePress}
              hitSlop={6}
              style={({ pressed }) => ({ alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={ui.caption}>{subtitle}</Text>
            </Pressable>
          ) : (
            <Text style={ui.caption}>{subtitle}</Text>
          ))}
      </View>
      {actions && <View style={styles.actions}>{actions}</View>}
    </View>
  );
}

// 화면 안의 탭. 글자와 밑줄로만 구분합니다.
export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {items.map((item) => {
        const selected = item.key === value;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(item.key)}
            style={[styles.tab, selected && styles.tabSelected]}
          >
            <Text style={[type.label, { color: selected ? colors.textStrong : colors.textMuted }]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// 단계 표시. 짧은 막대와 "1 / 3" 설명입니다.
export function StepIndicator({
  step,
  total,
  caption,
}: {
  step: number;
  total: number;
  caption?: string;
}) {
  return (
    <View style={{ gap: space.sm }} accessibilityLabel={`${total}단계 중 ${step}단계`}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 3,
              borderRadius: 2,
              backgroundColor: i < step ? colors.primary : colors.line,
            }}
          />
        ))}
      </View>
      <Text style={ui.caption}>
        {step} / {total}
        {caption ? `. ${caption}` : ''}
      </Text>
    </View>
  );
}

// 경로 표시. 마지막 항목이 현재 화면입니다.
export function Breadcrumbs({ items }: { items: { label: string; onPress?: () => void }[] }) {
  return (
    <View style={styles.crumbs} accessibilityRole="header">
      {items.map((item, i) => {
        const last = i === items.length - 1;
        return (
          <View key={item.label} style={styles.crumb}>
            {item.onPress && !last ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.label}
                onPress={item.onPress}
                hitSlop={6}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <Text style={ui.caption}>{item.label}</Text>
              </Pressable>
            ) : (
              <Text
                style={[type.caption, { fontFamily: fontFamily.medium, color: colors.textStrong }]}
              >
                {item.label}
              </Text>
            )}
            {!last && <Icon name="chevronRight" size={14} color={colors.textMuted} />}
          </View>
        );
      })}
    </View>
  );
}

// 페이지 넘김. 한 쪽일 때는 그리지 않습니다.
export function Pagination({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <View style={ui.between}>
      <IconButton
        name="back"
        label="이전 페이지"
        variant="outlined"
        size="sm"
        disabled={page <= 1}
        onPress={() => onChange(page - 1)}
      />
      <Text style={ui.label}>
        {page} / {pageCount}
      </Text>
      <IconButton
        name="chevronRight"
        label="다음 페이지"
        variant="outlined"
        size="sm"
        disabled={page >= pageCount}
        onPress={() => onChange(page + 1)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 56 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tabs: {
    flexDirection: 'row',
    gap: space.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tab: {
    paddingVertical: space.md,
    marginBottom: -1,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabSelected: { borderBottomColor: colors.lineStrong },
  crumbs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  crumb: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.xs },
});
