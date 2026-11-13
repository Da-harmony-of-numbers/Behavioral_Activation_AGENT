import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SvgXml } from 'react-native-svg';
import { neuruSvg } from '../assets/neuru';
import { useSession } from '../state/SessionProvider';
export function CatCompanion({ size = 220, quiet = false }: { size?: number; quiet?: boolean }) {
  const { settings, state } = useSession();
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const [systemReduced, setSystemReduced] = useState(true);
  const [acknowledge] = useState(() => new Animated.Value(1));
  const previousGrowth = useRef(state?.growth);
  const [breathe] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (alive) setSystemReduced(value);
    });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduced);
    return () => {
      alive = false;
      listener.remove();
    };
  }, []);
  const still =
    quiet || settings.reduced_motion || systemReduced || state?.support_hold || !focused;
  useEffect(() => {
    if (still) {
      breathe.setValue(0);
      return;
    }
    const motion = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 2400,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 2400,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    motion.start();
    return () => motion.stop();
  }, [still, breathe]);
  useEffect(() => {
    const grew = previousGrowth.current != null && (state?.growth ?? 0) > previousGrowth.current;
    previousGrowth.current = state?.growth;
    if (still || !grew || state?.plan?.status !== 'COMPLETED') {
      acknowledge.setValue(1);
      return;
    }
    const reaction = Animated.sequence([
      Animated.timing(acknowledge, {
        toValue: 1.035,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(acknowledge, {
        toValue: 1,
        duration: 260,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]);
    reaction.start();
    return () => reaction.stop();
  }, [state?.growth, state?.plan?.status, still, acknowledge]);
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`${settings.pet_name}, 편안히 눈을 감은 라벤더 고양이`}
      style={{ width: size, height: size }}
    >
      <Animated.View
        style={{
          transform: [
            { translateY: breathe.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
            { scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.015] }) },
          ],
        }}
      >
        <Animated.View style={{ transform: [{ scale: acknowledge }] }}>
          <SvgXml xml={neuruSvg} width={size} height={size} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}
