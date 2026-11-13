import { Text, View } from 'react-native';
import { josa, space } from '../../design';
import { ui } from '../../theme';
import { Chip } from './Choice';

// 1부터 maximum까지의 점수 선택. 각 칩의 접근성 이름은 `${label} ${n}점`입니다.
export function Rating({
  label,
  value,
  onChange,
  maximum = 5,
  low = '낮음',
  high = '높음',
  disabled,
}: {
  label: string;
  value?: number | null;
  onChange: (n: number) => void;
  maximum?: number;
  low?: string;
  high?: string;
  disabled?: boolean;
}) {
  const max = String(maximum);
  return (
    <View style={{ gap: space.sm }}>
      <View style={ui.between}>
        <Text style={ui.label}>{label}</Text>
        <Text style={ui.caption}>{value != null ? `${value}점` : '아직 고르지 않았어요'}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {Array.from({ length: maximum }, (_, i) => i + 1).map((n) => (
          <Chip
            key={n}
            grow
            label={`${n}`}
            accessibilityLabel={`${label} ${n}점`}
            selected={n === value}
            disabled={disabled}
            onPress={() => onChange(n)}
          />
        ))}
      </View>
      <Text style={ui.caption}>
        1은 {low}, {max}
        {josa(max, '는', '은')} {high}
      </Text>
    </View>
  );
}
