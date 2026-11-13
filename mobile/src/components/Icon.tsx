import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { colors, icon } from '../design';
export type IconName =
  | 'home'
  | 'chat'
  | 'book'
  | 'sparkle'
  | 'settings'
  | 'back'
  | 'arrow'
  | 'arrowCircle'
  | 'chevronDown'
  | 'chevronRight'
  | 'heart'
  | 'device'
  | 'check'
  | 'close'
  | 'leaf'
  | 'info'
  | 'alert'
  | 'clock'
  | 'external'
  | 'refresh';
const paths: Partial<Record<IconName, string>> = {
  home: 'M3 10 12 3 21 10v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  chat: 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-2 2V11.5a9.5 9.5 0 0 1 19 0ZM7 11h10M7 15h6',
  book: 'M12 5c-4-3-8-2-10-1v16c4-2 7-1 10 1 3-2 6-3 10-1V4c-2-1-6-2-10 1Zm0 0v16',
  sparkle: 'm12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8Z',
  back: 'm15 5-7 7 7 7',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  chevronDown: 'm6 9 6 6 6-6',
  chevronRight: 'm9 5 7 7-7 7',
  close: 'm6 6 12 12M18 6 6 18',
  heart:
    'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
  check: 'm5 12 4 4L19 6',
  leaf: 'M20 3C7 1 1 11 7 17c6 6 16-1 13-14ZM5 21 16 8',
  info: 'M12 16v-5m0-3h.01',
  alert:
    'M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
  clock: 'M12 7v5l3 2',
  external: 'M14 4h6v6m0-6L10 14M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5',
  refresh: 'M21 12a9 9 0 1 1-3-6.7M21 3v6h-6',
  settings:
    'm10 2-.8 3-2 .8-2.6-1.5-2.3 4 2.3 2v3.4l-2.3 2 2.3 4 2.6-1.5 2 .8.8 3h4l.8-3 2-.8 2.6 1.5 2.3-4-2.3-2v-3.4l2.3-2-2.3-4-2.6 1.5-2-.8L14 2Z',
};
// 24 격자, 선 두께 1.5, 둥근 끝. arrowCircle은 lunit.io의 목록 화살표처럼 채운 원 안의 화살표입니다.
export function Icon({
  name,
  size = icon.size.lg,
  color = colors.text,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  if (name === 'arrowCircle')
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="12" r="11" fill={color} />
        <Path
          d="M7.5 12h9m-3.5-3.5L16.5 12 13 15.5"
          stroke={colors.onPrimary}
          strokeWidth={icon.stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={icon.stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name] && <Path d={paths[name]} />}
      {name === 'settings' && <Circle cx="12" cy="12" r="3" />}
      {(name === 'info' || name === 'clock') && <Circle cx="12" cy="12" r="9" />}
      {name === 'device' && (
        <>
          <Rect x="6" y="3" width="12" height="18" rx="5" />
          <Circle cx="12" cy="11" r="3" />
          <Path d="M11 18h2" />
        </>
      )}
    </Svg>
  );
}
