import { Text, View } from 'react-native';
import { ui } from '../theme';
import { Select } from './ui';
const timeUnits = (count: number, unit: string) =>
  Array.from({ length: count }, (_, i) => {
    const value = String(i).padStart(2, '0');
    return { value, label: value + unit };
  });
const hours = timeUnits(24, '시');
const minutes = timeUnits(60, '분');

export function ClockPicker({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
}) {
  const [hour, minute] = value.split(':');
  return (
    <View>
      <Text style={ui.label}>{label}</Text>{' '}
      <View style={ui.row}>
        <View style={{ flex: 1 }}>
          <Select
            label="시"
            accessibilityLabel={label + '의 시'}
            placeholder="시 선택"
            value={hour || null}
            options={hours}
            onChange={(h) => change(h + ':' + (minute || '00'))}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Select
            label="분"
            accessibilityLabel={label + '의 분'}
            placeholder="분 선택"
            value={minute || null}
            disabled={!hour}
            options={minutes}
            onChange={(m) => change(hour + ':' + m)}
          />
        </View>
      </View>
    </View>
  );
}
