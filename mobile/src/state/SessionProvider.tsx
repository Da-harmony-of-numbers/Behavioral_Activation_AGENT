import * as Crypto from 'expo-crypto';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';
import {
  api,
  ApiError,
  type Credentials,
  type EventKind,
  type Profile,
  type RequestBody,
  type Schema,
  type SessionView,
} from '../api/client';
import { readSession, saveSession } from '../api/sessionStorage';
import {
  createPreview,
  experienceOf,
  previewRequest,
  type Scenario,
  type Settings,
} from './preview';

type Mode = 'preview' | 'api';
const uid = () => Crypto.randomUUID();
function initialMode(): Mode {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const saved = window.sessionStorage.getItem('ba-gui-mode');
    if (saved === 'api' || saved === 'preview') return saved;
  }
  return process.env.EXPO_PUBLIC_UI_MODE === 'api' ? 'api' : 'preview';
}
function useSessionController() {
  const [mode, updateMode] = useState<Mode>(initialMode);
  const [state, setState] = useState<SessionView | null>(() =>
    initialMode() === 'preview' ? createPreview() : null,
  );
  const [busy, setBusy] = useState(initialMode() === 'api');
  const [helpBusy, setHelpBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scenario, setScenario] = useState<Scenario>('draft');
  const [device, setDevice] = useState(false);
  const credentials = useRef<Credentials | null>(null);
  const pending = useRef<{ path: string; body: RequestBody } | null>(null);
  const generation = useRef(0);
  const inFlight = useRef(false);
  const supportRequested = useRef(false);
  const experience = experienceOf(state);
  const settings = experience.settings;
  const applyState = useCallback((next: SessionView) => {
    if (credentials.current?.session_id !== next.session_id) return;
    setState((previous) =>
      previous?.session_id === next.session_id && previous.support_hold && !next.support_hold
        ? previous
        : next,
    );
  }, []);
  const connect = useCallback(async (fresh = false, epoch = generation.current) => {
    try {
      let saved = fresh ? null : await readSession();
      if (!saved) {
        saved = await api<Credentials>('/api/sessions');
        if (epoch !== generation.current) return;
        await saveSession(saved);
      }
      const next = await api<SessionView>('/api/state', saved.access_token);
      if (epoch !== generation.current) return;
      credentials.current = saved;
      pending.current = null;
      setState(
        supportRequested.current
          ? { ...next, support_hold: true, support_reason: 'help_requested' }
          : next,
      );
    } catch (err) {
      if (epoch === generation.current) setError((err as Error).message);
    } finally {
      if (epoch === generation.current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    const epoch = ++generation.current;
    // External session hydration updates React state after the awaited API response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (mode === 'api') void connect(false, epoch);
    return () => {
      generation.current += 1;
    };
  }, [mode, connect]);
  const run = async (path: string, body: RequestBody, urgent = false): Promise<boolean> => {
    if (inFlight.current && !urgent) return false;
    if (mode === 'preview') {
      if (['offline', 'error', 'loading'].includes(scenario) && !urgent) return false;
      setState((previous) => previewRequest(previous ?? createPreview(), path, body));
      return true;
    }
    const token = credentials.current?.access_token;
    if (!token) {
      setError('서버 연결을 확인한 뒤 다시 시도해 주세요.');
      return false;
    }
    const epoch = generation.current;
    if (urgent) setHelpBusy(true);
    else {
      setBusy(true);
      inFlight.current = true;
    }
    setError(null);
    try {
      const next = await api<SessionView>(path, token, body);
      if (epoch !== generation.current) return false;
      applyState(next);
      if (!supportRequested.current || urgent) pending.current = null;
      return true;
    } catch (err) {
      if (epoch !== generation.current) return false;
      const failure = err as ApiError;
      if (!supportRequested.current || urgent)
        pending.current = failure.status === 0 || failure.status >= 500 ? { path, body } : null;
      if (failure.status === 409) {
        const next = await api<SessionView>('/api/state', token).catch(() => null);
        if (next && epoch === generation.current) applyState(next);
      }
      if (!supportRequested.current || urgent) setError(failure.message);
      return false;
    } finally {
      if (epoch === generation.current) {
        if (urgent) setHelpBusy(false);
        else {
          setBusy(false);
          inFlight.current = false;
        }
      }
    }
  };
  const refresh = async () => {
    if (mode === 'preview') {
      setScenario('draft');
      setError(null);
      setBusy(false);
      return;
    }
    if (!credentials.current) {
      setBusy(true);
      setError(null);
      await connect();
      return;
    }
    const epoch = generation.current;
    try {
      const next = await api<SessionView>('/api/state', credentials.current.access_token);
      if (epoch === generation.current) {
        applyState(next);
        setError(null);
      }
    } catch (err) {
      if (epoch === generation.current) setError((err as Error).message);
    }
  };
  const setMode = (next: Mode) => {
    if (next === mode) return;
    generation.current += 1;
    credentials.current = null;
    pending.current = null;
    inFlight.current = false;
    supportRequested.current = false;
    if (Platform.OS === 'web') window.sessionStorage.setItem('ba-gui-mode', next);
    setState(next === 'preview' ? createPreview() : null);
    setError(null);
    setBusy(next === 'api');
    setHelpBusy(false);
    setScenario('draft');
    setDevice(false);
    updateMode(next);
  };
  const showScenario = (next: Scenario) => {
    if (mode !== 'preview') return;
    supportRequested.current = next === 'support';
    setScenario(next);
    setState(createPreview(next));
    setBusy(next === 'loading');
    setError(next === 'error' ? '연결을 마치지 못했어요. 잠시 후 다시 시도해 주세요.' : null);
  };
  const reset = async () => {
    supportRequested.current = false;
    if (mode === 'preview') showScenario('draft');
    else {
      generation.current += 1;
      setState(null);
      setBusy(true);
      setError(null);
      await connect(true);
    }
  };
  const intake = (profile: Profile) => run('/api/intake', { request_id: uid(), profile });
  const decide = async (
    decision: Schema['DecisionRequest']['decision'],
    adjustment: Schema['DecisionRequest']['adjustment'] = 'SCALE_DOWN',
    alternative_index?: number,
  ) => {
    if (!state?.plan) return false;
    return run('/api/decisions', {
      request_id: uid(),
      plan_id: state.plan.plan_id,
      plan_version: state.plan.plan_version,
      decision,
      adjustment,
      alternative_index,
      note: '',
    });
  };
  const event = async (kind: EventKind, source: 'app' | 'simulator' = 'app') => {
    const body: Schema['EventRequest'] = { event_id: uid(), kind, source };
    if (kind === 'help') {
      supportRequested.current = true;
      setState((previous) => ({
        ...(previous ?? {
          ...createPreview('empty'),
          session_id: credentials.current?.session_id ?? 'local-support',
        }),
        support_hold: true,
        support_reason: 'help_requested',
      }));
    }
    if (kind === 'complete' || kind === 'skip') {
      const p = state?.active_plan ?? state?.plan;
      if (!p || p.status !== 'CONFIRMED') return false;
      body.plan_id = p.plan_id;
      body.plan_version = p.plan_version;
    }
    return run('/api/events', body, kind === 'help');
  };
  const review = async (text: string, next: boolean) => {
    if (!state?.plan) return false;
    return run('/api/reviews', {
      request_id: uid(),
      plan_id: state.plan.plan_id,
      plan_version: state.plan.plan_version,
      experience: text,
      create_next_plan: next,
    });
  };
  const adjust = async (choice: Schema['AdjustmentRequest']['choice'], barrier = '') => {
    const plan = state?.active_plan ?? state?.plan;
    if (!plan) return false;
    return run('/api/adjustments', {
      request_id: uid(),
      plan_id: plan.plan_id,
      plan_version: plan.plan_version,
      choice,
      barrier,
    });
  };
  return {
    state,
    busy,
    helpBusy,
    error,
    mode,
    setMode,
    scenario,
    showScenario,
    device,
    setDevice,
    settings,
    experience,
    unavailable: busy || scenario === 'offline' || !!error || !!state?.support_hold,
    retry: async () => {
      const request = pending.current;
      if (request)
        await run(
          request.path,
          request.body,
          'kind' in request.body && request.body.kind === 'help',
        );
      else await refresh();
    },
    refresh,
    reset,
    intake,
    decide,
    event,
    review,
    adjust,
    updateSettings: (patch: Partial<Settings>) =>
      run('/api/preferences', { request_id: uid(), settings: { ...settings, ...patch } }),
    checkin: (mood: number | null, energy: number | null, note = '') =>
      run('/api/checkins', { request_id: uid(), mood, energy, note }),
    editRecord: (
      event_id: string,
      outcome: Schema['HistoryItem']['outcome'],
      details: Schema['RecordDetails'],
    ) => run('/api/records', { request_id: uid(), event_id, outcome, details }),
    chat: (message: string) => run('/api/chat', { request_id: uid(), message }),
    visit: (choice: 'return' | 'rest') => run('/api/visits', { request_id: uid(), choice }),
    weekly: (action: Schema['WeeklyRequest']['action'] = 'summary') =>
      run('/api/weekly', { request_id: uid(), action }),
    assessment: (answers: number[]) => run('/api/assessments', { request_id: uid(), answers }),
  };
}
const SessionContext = createContext<ReturnType<typeof useSessionController> | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const value = useSessionController();
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('SessionProvider is required');
  return context;
}
