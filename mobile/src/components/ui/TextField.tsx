import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import { colors, radius, space, touch, type } from '../../design';
import { ui } from '../../theme';
import { Icon } from '../Icon';
import { RadioGroup } from './Choice';
import { Sheet } from './Feedback';

// 글 입력. 8px 모서리의 얇은 선 상자이고, 초점이 오면 선이 진해집니다. 오류는 붉은 선과 설명으로 알립니다.
export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  helper,
  error,
  multiline,
  maxLength,
  accessibilityLabel,
  keyboardType,
  testID,
  disabled,
  autoFocus,
}: {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  helper?: string;
  error?: string;
  multiline?: boolean;
  maxLength?: number;
  accessibilityLabel?: string;
  keyboardType?: KeyboardTypeOptions;
  testID?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={ui.label}>{label}</Text>}
      <TextInput
        accessibilityLabel={accessibilityLabel ?? label}
        testID={testID}
        autoFocus={autoFocus}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        maxLength={maxLength}
        keyboardType={keyboardType}
        editable={!disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          multiline && styles.multiline,
          focused && styles.focused,
          !!error && styles.error,
          disabled && { opacity: 0.45 },
        ]}
      />
      {(error || helper) && (
        <Text style={[ui.caption, !!error && { color: colors.error }]}>{error ?? helper}</Text>
      )}
    </View>
  );
}

// 드롭다운 선택. 상자를 누르면 바닥 시트에 선택지가 라디오로 열립니다.
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = '선택',
  helper,
  accessibilityLabel,
  disabled,
}: {
  label?: string;
  value: T | null | undefined;
  options: { value: T; label: string; description?: string }[];
  onChange: (value: T) => void;
  placeholder?: string;
  helper?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={ui.label}>{label}</Text>}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label ?? placeholder}
        accessibilityValue={{ text: current?.label ?? placeholder }}
        accessibilityState={{ disabled: !!disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.input,
          styles.select,
          pressed && { backgroundColor: colors.surfaceMuted },
          disabled && { opacity: 0.45 },
        ]}
      >
        <Text style={[ui.body, !current && { color: colors.textMuted }]}>
          {current?.label ?? placeholder}
        </Text>
        <Icon name="chevronDown" size={20} color={colors.textMuted} />
      </Pressable>
      {helper && <Text style={ui.caption}>{helper}</Text>}
      <Sheet title={label ?? placeholder} visible={open} onClose={() => setOpen(false)}>
        <RadioGroup
          options={options}
          value={value}
          onChange={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      </Sheet>
    </View>
  );
}

// 시간 선택. 30분 간격의 선택지를 드롭다운으로 보여 줍니다. 값은 'HH:MM'입니다.
export function TimePicker({
  label,
  value,
  onChange,
  step = 30,
  helper,
  accessibilityLabel,
  disabled,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  step?: 30 | 60;
  helper?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  const options = Array.from({ length: (24 * 60) / step }, (_, i) => {
    const minutes = i * step;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const hh = `${h}`.padStart(2, '0');
    const mm = `${m}`.padStart(2, '0');
    const period = h < 12 ? '오전' : '오후';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return { value: `${hh}:${mm}`, label: `${period} ${hour12}:${mm}` };
  });
  const known = options.some((o) => o.value === value);
  return (
    <Select
      label={label}
      accessibilityLabel={accessibilityLabel}
      value={known ? value : null}
      options={known ? options : [{ value, label: value }, ...options]}
      onChange={onChange}
      helper={helper}
      disabled={disabled}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: touch.comfortable,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    ...type.body,
    color: colors.text,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  focused: { borderColor: colors.lineStrong, borderWidth: 1.5 },
  error: { borderColor: colors.error, borderWidth: 1.5 },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
});
