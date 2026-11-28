import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fontFamily, radius, space, type } from '../../design';
import { ui } from '../../theme';
import { Icon, type IconName } from '../Icon';

// 카드. 기본은 흰 바탕에 얇은 선이고, 회색·검정·라벤더·새싹 면이 있습니다. 모서리는 20px.
export type CardVariant = 'outlined' | 'filled' | 'dark' | 'accent' | 'success' | 'plain';
export function Card({
  variant = 'outlined',
  children,
  style,
  testID,
  padding = space.xxl,
}: {
  variant?: CardVariant;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  padding?: number;
}) {
  return (
    <View testID={testID} style={[styles.card, cardVariants[variant], { padding }, style]}>
      {children}
    </View>
  );
}
const cardVariants: Record<CardVariant, ViewStyle> = {
  outlined: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  filled: { backgroundColor: colors.surfaceMuted },
  dark: { backgroundColor: colors.surfaceDark },
  accent: { backgroundColor: colors.accentSoft },
  success: { backgroundColor: colors.successSoft },
  plain: { backgroundColor: colors.surface },
};
// 어두운 카드 위의 글자색.
export const onDark = {
  strong: { color: colors.textOnDark },
  muted: { color: colors.textOnDarkMuted },
};

// 작은 분류 표식. lunit.io의 뉴스 카드 분류처럼 4px 모서리의 짧은 글자입니다.
export type TagTone =
  'neutral' | 'accent' | 'success' | 'warning' | 'error' | 'surface' | 'outline';
export function Tag({
  label,
  tone = 'neutral',
  icon,
}: {
  label: string;
  tone?: TagTone;
  icon?: IconName;
}) {
  const t = tagTones[tone];
  return (
    <View style={[styles.tag, { backgroundColor: t.bg, borderColor: t.border ?? t.bg }]}>
      {icon && <Icon name={icon} size={14} color={t.fg} />}
      <Text style={[type.caption, { fontFamily: fontFamily.medium, color: t.fg }]}>{label}</Text>
    </View>
  );
}
const tagTones: Record<TagTone, { bg: string; fg: string; border?: string }> = {
  neutral: { bg: colors.surfaceMuted, fg: colors.text },
  accent: { bg: colors.accentSoft, fg: colors.accentStrong },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  error: { bg: colors.errorSoft, fg: colors.error },
  surface: { bg: colors.surface, fg: colors.textStrong },
  outline: { bg: 'transparent', fg: colors.text, border: colors.line },
};

// 개수 표식. 검정 필 안의 흰 숫자입니다.
export function Badge({
  value,
  tone = 'primary',
}: {
  value: number | string;
  tone?: 'primary' | 'accent';
}) {
  const primary = tone === 'primary';
  return (
    <View
      accessibilityLabel={`${value}`}
      style={[styles.badge, { backgroundColor: primary ? colors.primary : colors.accentSoft }]}
    >
      <Text
        style={[
          type.caption,
          {
            fontFamily: fontFamily.medium,
            color: primary ? colors.onPrimary : colors.accentStrong,
          },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

// 원형 아바타. 글자 머리글이나 캐릭터를 넣습니다.
export function Avatar({
  size = 40,
  label,
  children,
  tone = 'accent',
}: {
  size?: number;
  label?: string;
  children?: ReactNode;
  tone?: 'accent' | 'muted' | 'dark';
}) {
  const bg =
    tone === 'dark'
      ? colors.surfaceDark
      : tone === 'muted'
        ? colors.surfaceMuted
        : colors.accentSoft;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.circle,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {children ??
        (label ? (
          <Text
            style={[
              type.label,
              { color: tone === 'dark' ? colors.textOnDark : colors.accentStrong },
            ]}
          >
            {label.slice(0, 2)}
          </Text>
        ) : null)}
    </View>
  );
}

// 통계 타일. lunit.io의 "10,000+ / Customer Sites"처럼 가는 큰 숫자, 짧은 선, 설명입니다.
export function StatTile({
  value,
  label,
  hint,
  onDarkSurface,
}: {
  value: string | number;
  label: string;
  hint?: string;
  onDarkSurface?: boolean;
}) {
  return (
    <View style={styles.stat}>
      <Text style={[ui.stat, onDarkSurface && onDark.strong]}>{value}</Text>
      <View
        style={{
          height: 1,
          backgroundColor: onDarkSurface ? colors.textOnDarkMuted : colors.lineStrong,
        }}
      />
      <Text style={[ui.body, onDarkSurface && onDark.strong]}>{label}</Text>
      {hint && <Text style={[ui.caption, onDarkSurface && onDark.muted]}>{hint}</Text>}
    </View>
  );
}

// 목록 한 줄. 왼쪽 아이콘, 제목·설명, 오른쪽 메타 글자와 채운 원 화살표. 줄 사이는 얇은 선입니다.
export function ListRow({
  title,
  description,
  leading,
  trailing = 'arrow',
  meta,
  badge,
  onPress,
  disabled,
  accessibilityLabel,
  testID,
  divider = true,
  tone,
}: {
  title: string;
  description?: string;
  leading?: IconName | ReactNode;
  trailing?: 'arrow' | 'chevron' | 'external' | 'none' | ReactNode;
  meta?: string;
  badge?: number | string;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  divider?: boolean;
  tone?: 'default' | 'success';
}) {
  const metaColor = tone === 'success' ? colors.success : colors.textMuted;
  const content = (
    <>
      {typeof leading === 'string' ? (
        <View style={styles.leading}>
          <Icon name={leading as IconName} size={20} />
        </View>
      ) : (
        leading
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {description && <Text style={ui.caption}>{description}</Text>}
      </View>
      {meta && (
        <Text style={[type.caption, { fontFamily: fontFamily.medium, color: metaColor }]}>
          {meta}
        </Text>
      )}
      {badge != null && <Badge value={badge} />}
      {trailing === 'arrow' ? (
        <Icon name="arrowCircle" size={22} color={colors.lineStrong} />
      ) : trailing === 'chevron' ? (
        <Icon name="chevronRight" size={18} color={colors.textMuted} />
      ) : trailing === 'external' ? (
        <Icon name="external" size={18} color={colors.textMuted} />
      ) : trailing === 'none' ? null : (
        trailing
      )}
    </>
  );
  const rowStyle = [styles.listRow, divider && styles.listDivider];
  if (!onPress)
    return (
      <View testID={testID} style={rowStyle}>
        {content}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [rowStyle, { opacity: disabled ? 0.45 : pressed ? 0.6 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

export function Divider({ strong, spacing = 0 }: { strong?: boolean; spacing?: number }) {
  return (
    <View
      style={{
        height: 1,
        marginVertical: spacing,
        backgroundColor: strong ? colors.lineStrong : colors.line,
      }}
    />
  );
}

// 구역 제목. lunit.io의 푸터 열 제목처럼 글자 아래 짧은 선을 둡니다.
export function SectionTitle({
  title,
  action,
  children,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
  children?: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={ui.between}>
        <Text accessibilityRole="header" style={[ui.subheading, { flexShrink: 1 }]}>
          {title}
        </Text>
        {action && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.label}
            onPress={action.onPress}
            hitSlop={8}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, flexDirection: 'row', gap: 4 })}
          >
            <Text style={type.label}>{action.label}</Text>
            <Icon name="arrow" size={16} />
          </Pressable>
        )}
        {children}
      </View>
      <View style={{ height: 1, backgroundColor: colors.lineStrong }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, gap: space.lg },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: space.sm,
    borderRadius: radius.xs,
    borderWidth: 1,
  },
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stat: { flex: 1, minWidth: 92, gap: space.sm },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingVertical: space.md,
  },
  listDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  leading: {
    width: 36,
    height: 36,
    borderRadius: radius.circle,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { ...type.body, fontFamily: fontFamily.medium, color: colors.textStrong },
  section: { gap: space.sm, paddingTop: space.sm },
});
