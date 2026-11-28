import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button } from '../components/ui';
const orbit = require('../../assets/world/earth/orbit.jpg');

export function Arrival({ world, reduced }: { world: number; reduced: boolean }) {
  const previous = useRef(world);
  const [flying, setFlying] = useState(false);
  const [osReduced, setOsReduced] = useState(true);
  const [active, setActive] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setActive(true);
      return () => setActive(false);
    }, []),
  );
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (mounted) setOsReduced(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setOsReduced);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  useEffect(() => {
    const departed = world > previous.current;
    previous.current = world;
    if (!departed || reduced || osReduced || !active) return;
    const frame = requestAnimationFrame(() => {
      setFlying(true);
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: 2000,
        useNativeDriver: Platform.OS !== 'web',
      }).start(({ finished }) => {
        if (finished) setFlying(false);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      progress.stopAnimation();
      setFlying(false);
    };
  }, [world, reduced, osReduced, active, progress]);
  if (!active || reduced || osReduced || !flying) return null;
  return (
    <View style={style.orbit}>
      <Text accessibilityRole="header" style={style.title}>
        다음 행성으로 비행 중
      </Text>
      <Animated.View
        style={{
          opacity: progress,
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) },
          ],
        }}
      >
        <Image source={orbit} resizeMode="contain" style={style.planet} />
      </Animated.View>
      <Button
        inline
        variant="inverse"
        label="착륙 장면으로"
        onPress={() => {
          progress.stopAnimation();
          setFlying(false);
        }}
      />
    </View>
  );
}
const style = StyleSheet.create({
  orbit: {
    borderRadius: 18,
    padding: 18,
    backgroundColor: '#292d41',
    alignItems: 'center',
    gap: 10,
  },
  title: { fontSize: 19, fontWeight: '700', color: '#faf6ef' },
  planet: { width: 250, height: 132, borderRadius: 10 },
});
