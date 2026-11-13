import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import Svg, { Circle, Defs, Line, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors, radius } from '../design';
import { ui } from '../theme';
export { josa } from '../design';

// 느루의 자리. lunit.io의 흐릿한 그러데이션 배경과 원 사슬 무늬를 느루의 라벤더·복숭아·금빛으로 옮겼습니다.
export function Stage({
  children,
  height = 240,
  id = 'stage',
}: {
  children: ReactNode;
  height?: number;
  id?: string;
}) {
  const circles = Array.from({ length: 18 }, (_, i) => 18 + i * 34);
  return (
    <View
      style={{
        width: '100%',
        height,
        borderRadius: radius.lg,
        overflow: 'hidden',
        backgroundColor: colors.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        viewBox="0 0 400 240"
        preserveAspectRatio="none"
      >
        <Defs>
          <RadialGradient id={`${id}-a`} cx="22%" cy="30%" r="60%">
            <Stop offset="0" stopColor={colors.accent} stopOpacity={0.75} />
            <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}-b`} cx="84%" cy="22%" r="55%">
            <Stop offset="0" stopColor={colors.peach} stopOpacity={0.7} />
            <Stop offset="1" stopColor={colors.peach} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}-c`} cx="60%" cy="104%" r="62%">
            <Stop offset="0" stopColor={colors.gold} stopOpacity={0.6} />
            <Stop offset="1" stopColor={colors.gold} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="400" height="240" fill={colors.surface} />
        <Rect width="400" height="240" fill={`url(#${id}-a)`} />
        <Rect width="400" height="240" fill={`url(#${id}-b)`} />
        <Rect width="400" height="240" fill={`url(#${id}-c)`} />
      </Svg>
      <Svg
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
        width="100%"
        height={36}
        viewBox="0 0 620 36"
        preserveAspectRatio="xMinYMid slice"
      >
        {circles.map((cx, i) => (
          <Circle
            key={cx}
            cx={cx}
            cy={i % 2 === 0 ? 20 : 16}
            r={13}
            fill="none"
            stroke={colors.lineStrong}
            strokeOpacity={0.18}
            strokeWidth={1}
          />
        ))}
        {circles
          .slice(0, -1)
          .map((cx, i) =>
            i % 3 === 2 ? null : (
              <Line
                key={`l${cx}`}
                x1={cx + 13}
                y1={i % 2 === 0 ? 20 : 16}
                x2={cx + 21}
                y2={i % 2 === 0 ? 16 : 20}
                stroke={colors.lineStrong}
                strokeOpacity={0.18}
                strokeWidth={1}
              />
            ),
          )}
      </Svg>
      {children}
    </View>
  );
}

// 느루의 말. 말풍선 없이 가는 글자로 적습니다. lunit.io의 인용문 스타일(20/30, 가는 굵기)입니다.
export function Voice({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <Text style={[ui.voice, style]}>{children}</Text>;
}
