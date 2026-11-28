import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { colors, radius, space, touch, type } from '../../design';
import { ui } from '../../theme';
import { Icon, type IconName } from '../Icon';

// 체크박스 한 줄. 상자는 4px 모서리, 선택하면 검정으로 채웁니다.
export function Checkbox({
  label,
  description,
  checked,
  onChange,
  disabled,
  accessibilityLabel,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => [styles.row, { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.box, checked && styles.boxChecked]}>
        {checked && <Icon name="check" size={16} color={colors.onPrimary} />}
      </View>
      <View style={styles.text}>
        <Text style={ui.body}>{label}</Text>
        {description && <Text style={ui.caption}>{description}</Text>}
      </View>
    </Pressable>
  );
}
// 라디오 한 줄과 묶음. 한 번에 하나만 고르는 선택에 씁니다.
export function Radio({
  label,
  description,
  selected,
  symbol,
  onPress,
  disabled,
}: {
  label: string;
  description?: string;
  selected: boolean;
  symbol?: IconName;
  onPress: () => void;
  disabled?: boolean;
}) {
  const indicator = (
    <View style={[styles.radio, selected && { borderColor: colors.primary }]}>
      {selected && <View style={styles.radioDot} />}
    </View>
  );
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        symbol && styles.symbolRow,
        symbol && selected && styles.chosen,
        { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 },
      ]}
    >
      {symbol ? (
        <View style={styles.symbol}>
          <Icon name={symbol} size={26} color="#111111" />
        </View>
      ) : (
        indicator
      )}
      <View style={styles.text}>
        <Text style={symbol ? ui.bodyStrong : ui.body}>{label}</Text>
        {description && <Text style={ui.caption}>{description}</Text>}
      </View>
      {symbol && indicator}
    </Pressable>
  );
}
export function RadioGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label?: string;
  options: { value: T; label: string; description?: string; symbol?: IconName }[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ gap: options.some((o) => o.symbol) ? 12 : 0 }}
    >
      {label && <Text style={[ui.label, { marginBottom: space.xs }]}>{label}</Text>}
      {options.map((o, i) => (
        <View key={o.value} style={!o.symbol && i > 0 && styles.divider}>
          <Radio
            label={o.label}
            description={o.description}
            symbol={o.symbol}
            selected={o.value === value}
            disabled={disabled}
            onPress={() => onChange(o.value)}
          />
        </View>
      ))}
    </View>
  );
}
// 토글 스위치 한 줄. 글자가 왼쪽, 스위치가 오른쪽입니다.
export function SwitchRow({
  label,
  description,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <View style={styles.text}>
        <Text style={ui.body}>{label}</Text>
        {description && <Text style={ui.caption}>{description}</Text>}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ true: colors.primary, false: colors.line }}
        thumbColor={colors.surface}
        ios_backgroundColor={colors.line}
      />
    </View>
  );
}
// 선택 칩. 회색 선의 필이고, 고르면 검정으로 채웁니다. 여러 개를 나란히 둘 때 씁니다.
export function Chip({
  label,
  selected,
  onPress,
  disabled,
  icon,
  accessibilityLabel,
  grow,
  children,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  disabled?: boolean;
  icon?: IconName;
  accessibilityLabel?: string;
  grow?: boolean;
  children?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        grow && { flexGrow: 1, flexBasis: 'auto' },
        selected
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : pressed && { backgroundColor: colors.surfaceMuted },
        { opacity: disabled ? 0.45 : 1 },
      ]}
    >
      {icon && <Icon name={icon} size={16} color={selected ? colors.onPrimary : colors.text} />}
      {children}
      <Text
        style={[type.button, { color: selected ? colors.onPrimary : colors.text, flexShrink: 1 }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function ChoiceChips<T extends string | number>({
  options,
  value,
  values,
  onChange,
  disabled,
  grow,
}: {
  options: { value: T; label: string; icon?: IconName; accessibilityLabel?: string }[];
  value?: T | null;
  values?: T[];
  onChange: (value: T) => void;
  disabled?: boolean;
  grow?: boolean;
}) {
  return (
    <View style={ui.row}>
      {options.map((o) => (
        <Chip
          key={String(o.value)}
          label={o.label}
          icon={o.icon}
          accessibilityLabel={o.accessibilityLabel}
          selected={values ? values.includes(o.value) : o.value === value}
          disabled={disabled}
          grow={grow}
          onPress={() => onChange(o.value)}
        />
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch.comfortable },
  text: { flex: 1, gap: 2 },
  symbolRow: {
    minHeight: 76,
    paddingVertical: 13,
    paddingHorizontal: 15,
    gap: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
  },
  symbol: {
    height: 42,
    width: 42,
    borderRadius: 14,
    backgroundColor: '#F2F1EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chosen: { borderColor: colors.primary, backgroundColor: '#F9F8F5' },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.xs,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  radio: {
    width: 22,
    height: 22,
    borderRadius: radius.circle,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: radius.circle, backgroundColor: colors.primary },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: touch.min,
    maxWidth: '100%',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
});
