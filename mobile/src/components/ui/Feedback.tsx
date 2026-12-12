import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, elevation, radius, space, type } from '../../design';
import { ui } from '../../theme';
import { Icon, type IconName } from '../Icon';
import { Button, IconButton, type ButtonVariant } from './Button';

// 알림 배너. 상태 색의 옅은 면에 아이콘과 글, 필요하면 행동 하나를 둡니다.
export type AlertTone = 'info' | 'success' | 'warning' | 'error';
const alertTones: Record<AlertTone, { bg: string; fg: string; icon: IconName }> = {
  info: { bg: colors.accentSoft, fg: colors.accentStrong, icon: 'info' },
  success: { bg: colors.successSoft, fg: colors.success, icon: 'check' },
  warning: { bg: colors.warningSoft, fg: colors.warning, icon: 'alert' },
  error: { bg: colors.errorSoft, fg: colors.error, icon: 'alert' },
};
export function Alert({
  tone = 'info',
  title,
  message,
  action,
  testID,
  children,
}: {
  tone?: AlertTone;
  title?: string;
  message?: string;
  action?: { label: string; onPress: () => void; variant?: ButtonVariant };
  testID?: string;
  children?: ReactNode;
}) {
  const t = alertTones[tone];
  const urgent = tone === 'error' || tone === 'warning';
  return (
    <View
      testID={testID}
      accessibilityRole={urgent ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.alert, { backgroundColor: t.bg }]}
    >
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ paddingTop: 2 }}>
          <Icon name={t.icon} size={20} color={t.fg} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          {title && <Text style={[ui.bodyStrong, { color: t.fg }]}>{title}</Text>}
          {message && <Text style={ui.body}>{message}</Text>}
          {children}
        </View>
      </View>
      {action && (
        <Button
          label={action.label}
          size="sm"
          inline
          variant={action.variant ?? 'secondary'}
          onPress={action.onPress}
        />
      )}
    </View>
  );
}

// 토스트. 화면 아래에 잠시 떠 있다가 사라지는 짧은 알림입니다.
type ToastTone = 'neutral' | 'success' | 'error';
type ToastState = { id: number; message: string; tone: ToastTone };
const ToastContext = createContext<{
  show: (message: string, options?: { tone?: ToastTone; duration?: number }) => void;
}>({ show: () => {} });
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((message: string, options?: { tone?: ToastTone; duration?: number }) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message, tone: options?.tone ?? 'neutral' });
    timer.current = setTimeout(() => setToast(null), options?.duration ?? 3200);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {toast && <ToastView key={toast.id} toast={toast} />}
    </ToastContext.Provider>
  );
}
function ToastView({ toast }: { toast: ToastState }) {
  const insets = useSafeAreaInsets();
  const icon: IconName | null =
    toast.tone === 'success' ? 'check' : toast.tone === 'error' ? 'alert' : null;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.toastHost, { bottom: insets.bottom + 88 }]}
      testID="toast"
    >
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.toast}>
        {icon && (
          <Icon
            name={icon}
            size={18}
            color={toast.tone === 'error' ? colors.errorSoft : colors.successFill}
          />
        )}
        <Text style={[type.body, { color: colors.textOnDark, flexShrink: 1 }]}>
          {toast.message}
        </Text>
      </View>
    </View>
  );
}
export const useToast = () => useContext(ToastContext);

// 대화상자. 가운데 떠 있는 카드에 제목·설명·행동을 둡니다. 되돌리기 어려운 일을 묻는 데 씁니다.
export function Dialog({
  visible,
  title,
  message,
  actions,
  onClose,
}: {
  visible: boolean;
  title: string;
  message?: string;
  actions: { label: string; onPress: () => void; variant?: ButtonVariant }[];
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.center}>
        <Pressable
          accessibilityLabel="대화상자 닫기"
          accessibilityRole="button"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text style={ui.heading}>{title}</Text>
          {message && <Text style={ui.body}>{message}</Text>}
          <View style={{ gap: space.sm, marginTop: space.sm }}>
            {actions.map((a) => (
              <Button key={a.label} label={a.label} variant={a.variant} onPress={a.onPress} />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

// 바닥 시트. 선택지가 여럿일 때 아래에서 올라옵니다.
export function Sheet({
  title,
  visible,
  onClose,
  children,
}: {
  title: string;
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.bottom}>
        <Pressable
          accessibilityLabel="선택창 닫기"
          accessibilityRole="button"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.xxl) }]}
        >
          <View style={styles.handle} />
          <View style={[ui.between, { marginBottom: space.lg }]}>
            <Text accessibilityRole="header" style={[ui.heading, { flex: 1 }]}>
              {title}
            </Text>
            <IconButton name="close" label="닫기" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.md }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// 툴팁. 웹에서는 마우스를 올리면, 기기에서는 길게 누르면 짧은 설명이 뜹니다. 설명은 보조이며 접근성 이름을 대신하지 않습니다.
export function Tooltip({
  label,
  children,
  align = 'end',
  placement = 'top',
}: {
  label: string;
  children: ReactNode;
  align?: 'start' | 'end';
  placement?: 'top' | 'bottom';
}) {
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reveal = (ms?: number) => {
    setVisible(true);
    if (timer.current) clearTimeout(timer.current);
    if (ms) timer.current = setTimeout(() => setVisible(false), ms);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <Pressable
      onHoverIn={() => reveal()}
      onHoverOut={() => setVisible(false)}
      onLongPress={() => reveal(1800)}
      style={{ position: 'relative' }}
    >
      {children}
      {visible && (
        <View
          pointerEvents="none"
          style={[
            styles.tooltip,
            align === 'end' ? { right: 0 } : { left: 0 },
            placement === 'top'
              ? { bottom: '100%', marginBottom: 6 }
              : { top: '100%', marginTop: 6 },
          ]}
        >
          <Text style={[type.caption, { color: colors.textOnDark }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

// 로딩 표시. 짧은 설명과 함께 씁니다.
export function Spinner({ label, size = 'small' }: { label?: string; size?: 'small' | 'large' }) {
  return (
    <View style={[ui.row, { flexWrap: 'nowrap' }]} accessibilityLiveRegion="polite">
      <ActivityIndicator size={size} color={colors.text} />
      {label && <Text style={ui.caption}>{label}</Text>}
    </View>
  );
}

// 스켈레톤. 내용이 오기 전 자리 표시입니다. 움직임 줄이기 설정에서는 깜빡이지 않습니다.
export function Skeleton({
  width = '100%',
  height = 16,
  rounded = radius.sm,
  animated = true,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  rounded?: number;
  animated?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!animated) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 900,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 900,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animated, opacity]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        { width, height, borderRadius: rounded, backgroundColor: colors.surfaceMuted, opacity },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  alert: { borderRadius: radius.md, padding: space.lg, gap: space.md },
  toastHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    maxWidth: 440,
    backgroundColor: colors.surfaceDark,
    borderRadius: radius.pill,
    paddingVertical: space.md,
    paddingHorizontal: space.xl,
    boxShadow: elevation.floating,
  },
  center: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.xxl,
    gap: space.md,
    boxShadow: elevation.floating,
  },
  bottom: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: space.xxl,
    maxHeight: '85%',
    width: '100%',
    maxWidth: 600,
    boxShadow: elevation.floating,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    backgroundColor: colors.line,
    borderRadius: 2,
    marginBottom: space.lg,
  },
  tooltip: {
    position: 'absolute',
    zIndex: 10,
    backgroundColor: colors.surfaceDark,
    borderRadius: radius.sm,
    paddingVertical: 6,
    paddingHorizontal: space.md,
    width: 200,
  },
});
