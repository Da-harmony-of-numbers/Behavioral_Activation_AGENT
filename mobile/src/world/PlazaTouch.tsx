import { useMemo, useRef } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';

export default function PlazaTouch({
  onTap,
  onSwipe,
}: {
  onTap: (x: number, y: number) => void;
  onSwipe: () => void;
}) {
  const size = useRef({ width: 1, height: 1 });
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => g.dx < -12 && -g.dx > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_, g) => {
          if (g.dx < -48) onSwipe();
        },
      }),
    [onSwipe],
  );
  return (
    <View
      style={StyleSheet.absoluteFill}
      {...swipe.panHandlers}
      onLayout={(e) => {
        size.current = e.nativeEvent.layout;
      }}
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        accessible={false}
        onPress={(e) => {
          onTap(
            e.nativeEvent.locationX / size.current.width,
            e.nativeEvent.locationY / size.current.height,
          );
        }}
      />
    </View>
  );
}
