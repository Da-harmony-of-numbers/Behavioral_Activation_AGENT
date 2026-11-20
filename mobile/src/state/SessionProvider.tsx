import * as Crypto from 'expo-crypto';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { AppState, Platform } from 'react-native';
import { api, API_URL, type EventKind, type Profile, type Schema } from '../api/client';
import { readSession, saveSession } from '../api/sessionStorage';
import { persistence } from '../storage/persistence';
import { SessionEngine } from './sessionEngine';
import {
  createPreview,
  createFreshPreview,
  experienceOf,
  previewRequest,
  type Settings,
} from './preview';

const uid = () => Crypto.randomUUID();
function useSessionController() {
  const [engine] = useState(
    () =>
      new SessionEngine({
        storage: persistence,
        scope: API_URL,
        initialMode: process.env.EXPO_PUBLIC_UI_MODE === 'api' ? 'api' : 'preview',
        fresh: createFreshPreview,
        fixture: createPreview,
        reduce: previewRequest,
        request: api,
        readCredentials: readSession,
        saveCredentials: saveSession,
        uid,
      }),
  );
  const snapshot = useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);
  const { state, ready, busy, pendingCount, storageError } = snapshot;
  const experience = experienceOf(state);
  const settings = experience.settings;
  const [difficultyRequested, setDifficultyRequested] = useState(false);
  useEffect(() => {
    void engine.start();
  }, [engine]);
  useEffect(() => {
    const retry = () => {
      void engine.retry();
    };
    if (Platform.OS === 'web') {
      window.addEventListener('online', retry);
      return () => window.removeEventListener('online', retry);
    }
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') retry();
    });
    return () => subscription.remove();
  }, [engine]);
  useEffect(() => {
    if (
      !ready ||
      busy ||
      !snapshot.retryableCount ||
      storageError ||
      snapshot.rejectedCount ||
      snapshot.scenario === 'offline'
    )
      return;
    const timer = setTimeout(() => void engine.retry(), 15_000);
    return () => clearTimeout(timer);
  }, [
    engine,
    ready,
    busy,
    snapshot.retryableCount,
    storageError,
    snapshot.rejectedCount,
    snapshot.scenario,
    state?.support_hold,
  ]);
  const run = engine.submit;
  const event = async (kind: EventKind, source: 'app' | 'simulator' = 'app') => {
    const body: Schema['EventRequest'] = {
      event_id: uid(),
      kind,
      source,
      occurred_at: new Date().toISOString(),
    };
    if (kind === 'complete' || kind === 'skip') {
      const plan = state?.active_plan ?? state?.plan;
      if (!plan || plan.status !== 'CONFIRMED') {
        if (kind === 'skip' && !state?.support_hold) {
          setDifficultyRequested(true);
          return true;
        }
        return false;
      }
      body.plan_id = plan.plan_id;
      body.plan_version = plan.plan_version;
    }
    return run('/api/events', body, kind === 'help');
  };
  const frontClick = () =>
    event(
      (state?.active_plan ?? state?.plan)?.status === 'CONFIRMED' ? 'complete' : 'pet',
      'simulator',
    );
  const unavailable =
    !ready || !state || busy || pendingCount > 0 || storageError || !!state?.support_hold;
  return {
    ...snapshot,
    settings,
    experience,
    unavailable,
    engine,
    goalStart: (body: Schema['GoalRequest']) => run('/api/goals/start', body),
    goalResume: (body: Schema['GoalResumeRequest']) => run('/api/goals/resume', body),
    goalComplete: (
      plan: Schema['GoalPlan'],
      step_id: string,
      source: 'app' | 'simulator' | 'clicker',
    ) =>
      run('/api/goals/complete', {
        event_id: uid(),
        plan_id: plan.id,
        version: plan.version,
        step_id,
        occurred_at: new Date().toISOString(),
        source,
      }),
    returnFromSupport: (message: string) =>
      run('/api/goals/support-return', {
        request_id: uid(),
        support_epoch: state?.goal_workspace?.support_epoch ?? 0,
        message,
      }),
    event,
    frontClick,
    difficultyRequested,
    dismissDifficulty: () => setDifficultyRequested(false),
    canPlan: !unavailable && !['offline', 'error', 'loading'].includes(snapshot.scenario),
    setMode: engine.setMode,
    setDevice: engine.setDevice,
    showScenario: engine.showScenario,
    retry: engine.retry,
    refresh: engine.retry,
    reset: engine.reset,
    discardRejected: engine.discardRejected,
    intake: (profile: Profile) => run('/api/intake', { request_id: uid(), profile }),
    decide: (
      decision: Schema['DecisionRequest']['decision'],
      adjustment: Schema['DecisionRequest']['adjustment'] = 'SCALE_DOWN',
      alternative_index?: number,
    ) => {
      if (!state?.plan) return Promise.resolve(false);
      return run('/api/decisions', {
        request_id: uid(),
        plan_id: state.plan.plan_id,
        plan_version: state.plan.plan_version,
        decision,
        adjustment,
        alternative_index,
        note: '',
      });
    },
    review: (text: string, next: boolean) => {
      if (!state?.plan) return Promise.resolve(false);
      return run('/api/reviews', {
        request_id: uid(),
        plan_id: state.plan.plan_id,
        plan_version: state.plan.plan_version,
        experience: text,
        create_next_plan: next,
      });
    },
    adjust: (choice: Schema['AdjustmentRequest']['choice'], barrier = '') => {
      const plan = state?.active_plan ?? state?.plan;
      if (!plan)
        return run('/api/visits', {
          request_id: uid(),
          choice: choice === 'REST' ? 'rest' : 'return',
        });
      return run('/api/adjustments', {
        request_id: uid(),
        scope: 'plan',
        plan_id: plan.plan_id,
        plan_version: plan.plan_version,
        choice,
        barrier,
      });
    },
    updateSettings: (patch: Partial<Settings>) =>
      run('/api/preferences', { request_id: uid(), settings: { ...settings, ...patch } }),
    checkin: (mood: number | null, energy: number | null, note = '') =>
      run('/api/checkins', { request_id: uid(), mood, energy, note, suggest_activity: false }),
    editRecord: (
      event_id: string,
      outcome: Schema['HistoryItem']['outcome'],
      details: Schema['RecordDetails'],
    ) => run('/api/records', { request_id: uid(), event_id, outcome, details }),
    chat: (message: string) =>
      snapshot.mode === 'api'
        ? run('/api/goals/start', {
            ...(state?.goal_workspace?.request ?? {}),
            request_id: uid(),
            intent: 'CHAT',
            message,
          })
        : run('/api/chat', { request_id: uid(), message }),
    visit: (choice: 'return' | 'rest') => run('/api/visits', { request_id: uid(), choice }),
    weekly: (action: Schema['WeeklyRequest']['action'] = 'summary') =>
      snapshot.mode === 'api' && state?.goal_workspace
        ? run('/api/goals/start', {
            request_id: uid(),
            intent: 'REVIEW',
            profile: state.goal_workspace.request?.profile ?? {
              values: [],
              preferences: [],
              routines: [],
            },
            windows: [],
            tasks: [],
            message: '이번 주의 활동을 돌아보고 싶어요.',
          })
        : run('/api/weekly', { request_id: uid(), action }),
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
