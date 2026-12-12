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

import { landscape, type Earth } from './earthArt';
const EarthCanvas = lazy(() => import('./EarthCanvas'));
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
  earth,
  active,
  reduceMotion,
  actionInDock = false,
  seen,
  acknowledge,
  onPick,
}: {
  world?: World | null;
  earth?: Earth | null;
  active: boolean;
  reduceMotion: boolean;
  actionInDock?: boolean;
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
  const [animatedChange, setAnimatedChange] = useState('');
  const change = earth ? 'earth-' + earth.number + '-' + earth.stage : world?.change_id;
  const art = earth ? landscape(earth.number, earth.stage) : null;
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
  const show =
    active &&
    focused &&
    foreground &&
    !failed &&
    !staticView &&
    (!earth || (!reduceMotion && osReduced === false));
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
    if (!change || !focused || !foreground || !active || seen === null || osReduced === null)
      return;
    if (seen === change || lastPlayed.current === change) return;
    if (show && !ready) return;
    const frame = requestAnimationFrame(() => {
      lastPlayed.current = change;
      if (motion && ready) {
        setAnimation(!earth && world?.departed_on ? 4 : (world?.stage ?? 0));
        setAnimatedChange(change);
      }
      acknowledge(change);
    });
    return () => cancelAnimationFrame(frame);
  }, [
    change,
    world?.stage,
    world?.departed_on,
    earth,
    focused,
    foreground,
    active,
    seen,
    osReduced,
    show,
    ready,
    motion,
    acknowledge,
  ]);
  const loaded = useCallback(() => setReady(true), []);
  const failure = useCallback(() => {
    setFailed(true);
    setReady(false);
  }, []);
  const stage = world?.stage ?? 0;
  return (
    <View>
      <View
        style={[
          styles.frame,
          earth && {
            backgroundColor: earth.number === 1 ? '#e8dfd1' : '#dfdbe3',
            aspectRatio: 1.38,
          },
        ]}
      >
        <Image
          source={art?.art ?? require('../../assets/world/reference-world.jpg')}
          resizeMode={earth ? 'contain' : 'cover'}
          style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
          accessible={false}
        />
        {show && (
          <View
            pointerEvents="none"
            testID={
              earth
                ? ready
                  ? 'earth-rendered'
                  : 'earth-loading'
                : ready
                  ? 'plaza-rendered'
                  : 'plaza-loading'
            }
            style={StyleSheet.absoluteFill}
          >
            <SceneBoundary onFailure={failure}>
              <Suspense fallback={null}>
                {earth ? (
                  <EarthCanvas
                    stage={earth.stage}
                    landing={earth.number > 1}
                    animate={motion && animatedChange === change}
                    picker={picker}
                    onReady={loaded}
                    onFailure={failure}
                  />
                ) : (
                  <Canvas
                    stage={stage}
                    animation={motion ? animation : 0}
                    departed={!!world?.departed_on}
                    picker={picker}
                    onReady={loaded}
                    onFailure={failure}
                  />
                )}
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
            } else if (earth) onPick('house');
          }}
        />
        <View pointerEvents="none" style={styles.tag}>
          <Text style={styles.eyebrow}>
            {earth ? (earth.number === 1 ? '원시 지구' : '다음 행성') : '세계'}{' '}
            {String(earth?.number ?? world?.voyage ?? 1).padStart(2, '0')}
            {!earth && world?.departed_on ? ' · 출발 준비 중' : ''}
          </Text>
          <Text style={styles.name}>{art?.name ?? '불빛이 연결된 도시'}</Text>
        </View>
        {!failed && (!earth || (!reduceMotion && osReduced === false)) && (
          <View style={styles.sceneControl}>
            <Button
              inline
              size="sm"
              variant="inverse"
              label={staticView ? '3D 보기' : '정지 화면'}
              onPress={() => setStaticView((v) => !v)}
            />
          </View>
        )}
        <View pointerEvents="none" style={styles.day}>
          <Text style={styles.count}>
            실천 {earth?.practice_days ?? world?.practice_days ?? 0}일
          </Text>
        </View>
      </View>
      {!actionInDock && (
        <View style={styles.controls}>
          <Button
            inline
            variant="ghost"
            label={earth ? '오늘의 행동' : '광장의 집'}
            onPress={() => onPick('house')}
          />
          <Button inline variant="ghost" label="전체 일정 보기" onPress={() => onPick('stop')} />
          {(earth ? !!earth.companion_day && earth.number === 1 : stage >= 1) && (
            <Button
              inline
              variant="ghost"
              label={earth ? '탐사 동료 보기' : '고양이 보기'}
              onPress={() => onPick('cat')}
            />
          )}
          {!earth && stage >= 3 && (
            <Button
              inline
              variant="ghost"
              label="다음 여정 표지"
              onPress={() => onPick('marker')}
            />
          )}
        </View>
      )}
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
  sceneControl: { position: 'absolute', left: 12, bottom: 8 },
  controls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
});
