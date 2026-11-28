import { Children, createContext, useContext, type ReactNode } from 'react';
import {
  useWindowDimensions,
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, radius, space, touch, type } from '../../design';
import { Icon, type IconName } from '../Icon';

// lunit.io의 버튼: 필(pill) 모양, 검정 채움이 주요 행동, 흰 바탕에 검정 1px 선이 보조 행동, 글자만 있는 것이 조용한 행동.
export type ButtonVariant =
  'primary' | 'secondary' | 'ghost' | 'inverse' | 'ghostInverse' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';
type Props = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  iconLeading?: boolean;
  selected?: boolean;
  inline?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};
const heights: Record<ButtonSize, number> = { sm: touch.min, md: touch.comfortable, lg: 56 };
const paddings: Record<ButtonSize, number> = { sm: 14, md: 20, lg: 24 };
function tone(variant: ButtonVariant, filled: boolean, pressed: boolean) {
  if (filled)
    return {
      bg: pressed ? colors.primaryPressed : colors.primary,
      fg: colors.onPrimary,
      border: 'transparent',
    };
  switch (variant) {
    case 'secondary':
      return {
        bg: pressed ? colors.surfaceMuted : colors.surface,
        fg: colors.text,
        border: colors.lineStrong,
      };
    case 'inverse':
      return {
        bg: pressed ? '#E6EAEA' : colors.surface,
        fg: colors.textStrong,
        border: 'transparent',
      };
    case 'ghostInverse':
      return {
        bg: pressed ? 'rgba(255,255,255,0.12)' : 'transparent',
        fg: colors.textOnDark,
        border: 'transparent',
      };
    case 'danger':
      return {
        bg: pressed ? colors.errorSoft : 'transparent',
        fg: colors.error,
        border: colors.error,
      };
    default:
      return {
        bg: pressed ? colors.surfaceMuted : 'transparent',
        fg: colors.text,
        border: 'transparent',
      };
  }
}
const Grouped = createContext(false);

export function ActionRow({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  if (!Children.toArray(children).length) return null;
  return (
    <Grouped.Provider value>
      <View
        style={[
          styles.actions,
          dark && { backgroundColor: colors.surfaceDark, borderColor: colors.textOnDarkMuted },
        ]}
      >
        {children}
      </View>
    </Grouped.Provider>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  icon,
  iconLeading,
  selected,
  inline,
  testID,
  accessibilityLabel,
  style,
}: Props) {
  const grouped = useContext(Grouped);
  const { fontScale } = useWindowDimensions();
  const filled = variant === 'primary' || (!!selected && variant !== 'inverse');
  const blocked = !!disabled || !!loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: blocked, selected, busy: loading }}
      disabled={blocked}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => {
        const t = tone(variant, filled, pressed);
        return [
          styles.base,
          {
            minHeight: heights[size],
            paddingHorizontal: variant.startsWith('ghost') ? paddings[size] - 6 : paddings[size],
            backgroundColor: t.bg,
            borderColor: t.border,
            opacity: disabled ? 0.45 : 1,
          },
          inline && { alignSelf: 'flex-start' },
          grouped && {
            flexGrow: 1,
            flexBasis: fontScale >= 1.4 ? '100%' : '46%',
            minWidth: Math.min(210, 110 * fontScale),
            maxWidth: '100%',
            alignSelf: 'stretch',
            paddingHorizontal: 10,
            borderRadius: 14,
            minHeight: 44,
          },
          style,
        ];
      }}
    >
      {({ pressed }) => {
        const t = tone(variant, filled, pressed);
        const iconSize = size === 'sm' ? 16 : 18;
        return (
          <View style={[styles.content, iconLeading && { flexDirection: 'row-reverse' }]}>
            {loading ? (
              <ActivityIndicator size="small" color={t.fg} />
            ) : (
              <Text
                style={[
                  size === 'lg' ? type.buttonLarge : type.button,
                  { color: t.fg, flexShrink: 1, textAlign: 'center' },
                ]}
              >
                {label}
              </Text>
            )}
            {icon && !loading && <Icon name={icon} size={iconSize} color={t.fg} />}
          </View>
        );
      }}
    </Pressable>
  );
}
// 아이콘만 있는 둥근 버튼. label은 접근성 이름으로만 쓰입니다.
export function IconButton({
  name,
  label,
  onPress,
  variant = 'plain',
  size = 'md',
  disabled,
  color,
  testID,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  variant?: 'plain' | 'outlined' | 'filled';
  size?: 'sm' | 'md';
  disabled?: boolean;
  color?: string;
  testID?: string;
}) {
  const side = touch.min;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconButton,
        { width: side, height: side, opacity: disabled ? 0.45 : 1 },
        variant === 'outlined' && { borderWidth: 1, borderColor: colors.lineStrong },
        variant === 'filled' && { backgroundColor: colors.surfaceMuted },
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Icon name={name} size={size === 'sm' ? 18 : 22} color={color ?? colors.text} />
    </Pressable>
  );
}
const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: space.sm,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    borderRadius: 21,
    padding: space.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#F6F5F3',
  },
  content: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: space.sm },
  iconButton: { borderRadius: radius.circle, alignItems: 'center', justifyContent: 'center' },
});
