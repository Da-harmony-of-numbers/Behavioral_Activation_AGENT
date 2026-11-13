import { StyleSheet } from 'react-native';
import { colors, fontFamily, space, type } from './design';

export { colors };
export const fonts = fontFamily;

// 글자 스타일. 역할 이름으로만 사용하고 크기를 화면에서 직접 적지 않습니다.
export const ui = StyleSheet.create({
  display: { ...type.display, color: colors.textStrong },
  title: { ...type.title, color: colors.textStrong },
  heading: { ...type.heading, color: colors.textStrong },
  subheading: { ...type.subheading, color: colors.textStrong },
  voice: { ...type.voice, color: colors.text },
  body: { ...type.body, color: colors.text },
  bodyStrong: { ...type.bodyStrong, color: colors.text },
  label: { ...type.label, color: colors.text },
  caption: { ...type.caption, color: colors.textMuted },
  small: { ...type.caption, color: colors.textMuted },
  stat: { ...type.stat, color: colors.textStrong },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  stack: { gap: space.lg },
});
