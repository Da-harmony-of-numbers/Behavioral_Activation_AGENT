import { useFocusEffect } from 'expo-router';
import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, AppState, Image, StyleSheet, Text, View } from 'react-native';
import PlazaTouch from './PlazaTouch';
import { Button } from '../components/ui';
import type { World, Destination, Motion, Pick } from './types';

const Canvas = lazy(() => import('./PlazaCanvas'));
class SceneBoundary extends Component<
  { children: ReactNode; onFailure: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
export function PlazaPanel({
  world,
  active,
  reduceMotion,
  seen,
  acknowledge,
  onPick,
}: {
  world?: World | null;
  active: boolean;
  reduceMotion: boolean;
  seen: string | null;
  acknowledge: (id: string) => void;
  onPick: (name: Destination) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(
    AppState.currentState !== 'background' && AppState.currentState !== 'inactive',
  );
  const [osReduced, setOsReduced] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [animation, setAnimation] = useState<Motion>(0);
  const lastPlayed = useRef('');
  const picker = useRef<Pick | null>(null);
  const [staticView, setStaticView] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    let mounted = true;
    const app = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setOsReduced);
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (mounted) setOsReduced(v);
      })
      .catch(() => {
        if (mounted) setOsReduced(true);
      });
    return () => {
      mounted = false;
      app.remove();
      motion.remove();
    };
  }, []);
  const show = active && focused && foreground && !failed && !staticView;
  useEffect(() => {
    if (!show || ready) return;
    const timeout = setTimeout(() => setFailed(true), 12000);
    return () => clearTimeout(timeout);
  }, [show, ready]);
  const motion = show && !reduceMotion && osReduced === false;
  useEffect(() => {
    if (show) return;
    const frame = requestAnimationFrame(() => {
      setReady(false);
      setAnimation(0);
    });
    return () => cancelAnimationFrame(frame);
  }, [show]);
  useEffect(() => {
    if (!world || !focused || !foreground || !active || seen === null || osReduced === null) return;
    if (seen === world.change_id || lastPlayed.current === world.change_id) return;
    if (show && !ready) return;
    const frame = requestAnimationFrame(() => {
      lastPlayed.current = world.change_id;
      if (motion && ready) setAnimation(world.departed_on ? 4 : world.stage);
      acknowledge(world.change_id);
    });
    return () => cancelAnimationFrame(frame);
  }, [world, focused, foreground, active, seen, osReduced, show, ready, motion, acknowledge]);
  const loaded = useCallback(() => setReady(true), []);
  const failure = useCallback(() => {
    setFailed(true);
    setReady(false);
  }, []);
  const stage = world?.stage ?? 0;
  return (
    <View>
      <View style={styles.frame}>
        <Image
          source={require('../../assets/world/reference-world.jpg')}
          resizeMode="cover"
          style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
          accessible={false}
        />
        {show && (
          <View
            pointerEvents="none"
            testID={ready ? 'plaza-rendered' : 'plaza-loading'}
            style={StyleSheet.absoluteFill}
          >
            <SceneBoundary onFailure={failure}>
              <Suspense fallback={null}>
                <Canvas
                  stage={stage}
                  animation={motion ? animation : 0}
                  departed={!!world?.departed_on}
                  picker={picker}
                  onReady={loaded}
                  onFailure={failure}
                />
              </Suspense>
            </SceneBoundary>
          </View>
        )}
        <PlazaTouch
          onSwipe={() => onPick('stop')}
          onTap={(x, y) => {
            if (ready && show) {
              const target = picker.current?.(x, y);
              if (target) onPick(target);
            }
          }}
        />
        <View pointerEvents="none" style={styles.tag}>
          <Text style={styles.eyebrow}>
            세계 {String(world?.voyage ?? 1).padStart(2, '0')}
            {world?.departed_on ? ' · 출발 준비 중' : ''}
          </Text>
          <Text style={styles.name}>불빛이 연결된 도시</Text>
        </View>
        <View pointerEvents="none" style={styles.day}>
          <Text style={styles.count}>실천 {world?.practice_days ?? 0}일</Text>
        </View>
      </View>
      <View style={styles.controls}>
        <Button inline variant="ghost" label="광장의 집" onPress={() => onPick('house')} />
        <Button inline variant="ghost" label="전체 일정 보기" onPress={() => onPick('stop')} />
        {stage >= 1 && (
          <Button inline variant="ghost" label="고양이 보기" onPress={() => onPick('cat')} />
        )}
        {stage >= 3 && (
          <Button inline variant="ghost" label="다음 여정 표지" onPress={() => onPick('marker')} />
        )}
        {!failed && (
          <Button
            inline
            variant="ghost"
            label={staticView ? '3D 보기' : '정지 화면'}
            onPress={() => setStaticView((v) => !v)}
          />
        )}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: 1.37,
    maxHeight: 510,
    overflow: 'hidden',
    borderRadius: 20,
    backgroundColor: '#e7e8d9',
  },
  tag: {
    position: 'absolute',
    top: 12,
    left: 14,
    backgroundColor: '#fbf8eeed',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  eyebrow: { fontSize: 11, color: '#52655a', fontWeight: '600' },
  name: { fontSize: 17, fontWeight: '700', color: '#273b34' },
  day: {
    position: 'absolute',
    bottom: 10,
    right: 12,
    borderRadius: 9,
    backgroundColor: '#fbf8eeed',
    paddingVertical: 4,
    paddingHorizontal: 9,
  },
  count: { fontSize: 13, color: '#31493c' },
  controls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
});
