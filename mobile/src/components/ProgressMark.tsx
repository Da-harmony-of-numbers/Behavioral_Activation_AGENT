import { Text, View } from 'react-native';
import { colors, ui } from '../theme';

/** Theme-neutral placeholder until the digging/universe direction is selected. */
export function ProgressMark({ size = 160, quiet = false }: { size?: number; quiet?: boolean }) {
  return (
    <View
      accessibilityLabel={quiet ? '잠시 쉬어가기' : '작은 한 걸음'}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1,
        borderColor: colors.line,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
      }}
    >
      <Text style={ui.subheading}>{quiet ? '잠시 쉬기' : '한 걸음'}</Text>
    </View>
  );
}
