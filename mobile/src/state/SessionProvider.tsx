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
import { usePersistentDraft } from './usePersistentDraft';
import { localDay } from './lifeAreas';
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
        initialMode: process.env.EXPO_PUBLIC_UI_MODE === 'preview' ? 'preview' : 'api',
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
  const world = state?.goal_workspace?.world;
  const earth = state?.goal_workspace?.earth;
  const change = earth ? 'earth-' + earth.number + '-' + earth.stage : world?.change_id;
  const observed = usePersistentDraft(world && state ? 'world-seen:' + state.session_id : null, {
    change: '',
  });
  const { update: updateSeen } = observed;
  useEffect(() => {
    // First connection establishes a baseline. Restoring an older account opens on its saved pose.
    if (change && observed.ready && !observed.draft.change) updateSeen({ change });
  }, [change, observed.ready, observed.draft.change, updateSeen]);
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
  const event = async (kind: EventKind) => {
    const body: Schema['EventRequest'] = {
      event_id: uid(),
      kind,
      source: 'app',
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
  const unavailable =
    !ready || !state || busy || pendingCount > 0 || storageError || !!state?.support_hold;
  return {
    ...snapshot,
    seenWorldChange: observed.ready ? observed.draft.change || null : null,
    updateSeenWorld: updateSeen,
    settings,
    experience,
    unavailable,
    engine,
    goalStart: (body: Schema['GoalRequest']) => run('/api/goals/start', body),
    worldDecision: (body: Omit<Schema['EarthRequest'], 'request_id'>) =>
      run('/api/goals/world', { ...body, request_id: uid() }),
    goalCalendar: (body: Schema['GoalCalendarRequest']) => run('/api/goals/calendar', body),
    goalResume: (body: Schema['GoalResumeRequest']) => run('/api/goals/resume', body),
    goalExperience: (body: Schema['GoalExperienceRequest']) => run('/api/goals/experience', body),
    goalDepart: () => run('/api/goals/depart', { request_id: uid(), local_day: localDay() }),
    goalComplete: (plan: Schema['GoalPlan'], step_id: string) =>
      run('/api/goals/complete', {
        event_id: uid(),
        plan_id: plan.id,
        version: plan.version,
        step_id,
        occurred_at: new Date().toISOString(),
        source: 'app',
      }),
    returnFromSupport: (message: string) =>
      run('/api/goals/support-return', {
        request_id: uid(),
        support_epoch: state?.goal_workspace?.support_epoch ?? 0,
        message,
      }),
    event,
    difficultyRequested,
    dismissDifficulty: () => setDifficultyRequested(false),
    canPlan: !unavailable && !['offline', 'error', 'loading'].includes(snapshot.scenario),
    setMode: engine.setMode,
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
      run('/api/preferences', {
        request_id: uid(),
        settings: { ...settings, ...patch },
      }),
    checkin: (mood: number | null, energy: number | null, note = '') =>
      run('/api/checkins', {
        request_id: uid(),
        mood,
        energy,
        note,
        suggest_activity: false,
      }),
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
            intent: state?.goal_workspace?.habit ? 'HABIT_CHAT' : 'CHAT',
            message,
          })
        : run('/api/chat', { request_id: uid(), message }),
    visit: (choice: 'return' | 'rest') => run('/api/visits', { request_id: uid(), choice }),
    weekly: (action: Schema['WeeklyRequest']['action'] = 'summary') =>
      snapshot.mode === 'api' && state?.goal_workspace
        ? run('/api/goals/start', {
            request_id: uid(),
            intent: state.goal_workspace.habit ? 'HABIT_REVIEW' : 'REVIEW',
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
