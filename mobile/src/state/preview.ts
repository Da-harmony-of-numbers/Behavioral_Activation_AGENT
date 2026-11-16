import * as Crypto from 'expo-crypto';
import type { Profile, RequestBody, Schema, SessionView } from '../api/client';

export type Settings = Required<Schema['Preferences']>;
export type Experience = Required<Schema['ExperienceView']> & { settings: Settings };
export type Scenario =
  | 'draft'
  | 'confirmed'
  | 'completed'
  | 'rest'
  | 'reentry'
  | 'support'
  | 'empty'
  | 'loading'
  | 'error'
  | 'offline';
export const valueAreas: { value: Profile['values'][number]; label: string; symbol: string }[] = [
  { value: 'relationships', label: '관계', symbol: '♡' },
  { value: 'health', label: '몸 돌보기', symbol: '◡' },
  { value: 'space', label: '내 공간', symbol: '⌂' },
  { value: 'enjoyment', label: '즐거움', symbol: '✧' },
  { value: 'learning', label: '배움·일', symbol: '≡' },
  { value: 'mind', label: '마음', symbol: '☁' },
];
export const defaults: Settings = {
  pet_name: '느루',
  tone: 'calm',
  reduced_motion: false,
  haptics: true,
  notification_enabled: false,
  reminder_time: '18:00',
  quiet_start: '21:00',
  quiet_end: '09:00',
  timezone: 'Asia/Seoul',
  onboarding_complete: false,
};
export function experienceOf(state: SessionView | null): Experience {
  return {
    checkins: [],
    assessments: [],
    conversations: [],
    notifications: [],
    device_issues: [],
    weekly: null,
    barrier_plan_id: null,
    resting: false,
    days_away: 0,
    skip_count: 0,
    phq9_due: true,
    ...state?.experience,
    settings: { ...defaults, ...state?.experience?.settings },
  };
}
const now = () => new Date().toISOString();
const id = () => Crypto.randomUUID();
const titles: Record<Profile['values'][number], string[]> = {
  health: ['창문 열고 바람 쐬기', '물 한 잔 준비하기', '앉아서 어깨 펴기'],
  relationships: ['안부 한 줄 보내기', '함께할 사람 떠올리기', '고마운 일 하나 적기'],
  space: ['눈앞의 물건 하나 정리하기', '책상 한 부분 닦기', '창문 근처 정돈하기'],
  enjoyment: ['좋아하는 음악 한 곡 듣기', '사진 한 장 꺼내 보기', '좋아하는 색으로 선 그리기'],
  learning: ['자료 한 쪽 펼쳐보기', '궁금한 것 하나 적기', '다음 할 일 하나 고르기'],
  mind: ['창밖을 잠깐 바라보기', '지금 기분 한 단어 적기', '편한 자세로 잠깐 앉기'],
};
export function makePlan(profile?: Profile | null): Schema['PlanView'] {
  const value = profile?.values[0] ?? 'health';
  const options: Schema['ActivityOption'][] = titles[value].map((title, i) => ({
    title,
    value,
    place: profile?.place || '집',
    duration_minutes: Math.min(profile?.available_minutes ?? 5, [5, 2, 1][i]),
    description:
      i === 0
        ? '잠깐 멈춰서, 나를 위한 작은 시간을 가져볼까요?'
        : '지금 더 편한 활동을 골라도 좋아요.',
    burden: i === 0 ? 2 : 1,
    rationale: `내가 고른 ‘${valueAreas.find((a) => a.value === value)?.label}’와 이어지는 활동이에요.`,
  }));
  return {
    ...options[0],
    alternatives: options.slice(1),
    plan_id: id(),
    plan_version: 1,
    status: 'DRAFT',
    created_at: now(),
    review: null,
  };
}
export function createPreview(scenario: Scenario = 'draft'): SessionView {
  const profile: Profile = {
    values: ['health'],
    goal: '내 몸을 조금 돌보고 싶어요',
    available_minutes: 5,
    place: '집',
    energy: null,
  };
  const plan = makePlan(profile);
  const exp = experienceOf(null);
  exp.settings.onboarding_complete = true;
  const history: Schema['HistoryItem'][] = [0, 1, 2].map((n) => {
    const date = new Date();
    date.setDate(date.getDate() - n - 1);
    date.setHours(18, 10, 0, 0);
    return {
      event_id: id(),
      plan_id: id(),
      plan_version: 1,
      title: ['좋아하는 음악 한 곡 듣기', '물 한 잔 준비하기', '눈앞의 물건 하나 정리하기'][n],
      outcome: n === 2 ? 'PARTIAL' : 'COMPLETED',
      source: 'app',
      created_at: date.toISOString(),
      details: {
        pleasure: [4, 3, 4][n],
        importance: 4,
        mood_before: 2,
        mood_after: [4, 3, 3][n],
        actual_minutes: 3,
        barrier: '',
      },
    };
  });
  exp.checkins = history.map((h, i) => ({
    id: id(),
    local_date: h.created_at.slice(0, 10),
    energy: 3,
    mood: [4, 3, 3][i],
    note: '',
    created_at: h.created_at,
  }));
  exp.conversations = [
    {
      id: id(),
      role: 'assistant',
      content: '안녕하세요, 느루예요. 오늘은 어떤 작은 일을 함께해 볼까요?',
      created_at: now(),
    },
  ];
  let state: SessionView = {
    session_id: 'preview-session',
    state_revision: 0,
    support_revision: 0,
    mode: 'demo',
    profile,
    plan,
    active_plan: null,
    support_hold: false,
    support_reason: null,
    message: '오늘은 잠깐, 바람을 쐬어 볼까요?',
    growth: 3,
    history,
    trace: [],
    experience: exp,
  };
  if (scenario === 'confirmed' || scenario === 'completed') {
    plan.status = 'CONFIRMED';
    state.active_plan = plan;
  }
  if (scenario === 'completed')
    state = previewRequest(state, '/api/events', {
      event_id: id(),
      kind: 'complete',
      source: 'app',
      plan_id: plan.plan_id,
      plan_version: 1,
    });
  if (scenario === 'rest' || scenario === 'reentry') {
    exp.resting = true;
    exp.days_away = scenario === 'reentry' ? 3 : 0;
    state.message =
      scenario === 'reentry'
        ? '다시 만나 반가워요. 오늘은 어떤가요?'
        : '서두르지 않아도 괜찮아요. 같이 쉬어요.';
  }
  if (scenario === 'support') {
    state.support_hold = true;
    state.support_reason = 'help_requested';
  }
  if (scenario === 'empty') {
    state.history = [];
    state.growth = 0;
    exp.checkins = [];
    exp.assessments = [];
  }
  return state;
}

export function createFreshPreview(): SessionView {
  const state = createPreview('empty');
  state.profile = null;
  state.plan = null;
  state.active_plan = null;
  state.experience = experienceOf(null);
  state.message = '반가워요. 느루와 천천히 알아가요.';
  return state;
}

/** Synthetic adapter mirrors the existing HTTP contract; it never calls a model or a server. */
export function previewRequest(current: SessionView, path: string, body: RequestBody): SessionView {
  const state: SessionView = JSON.parse(JSON.stringify(current));
  const exp = experienceOf(state);
  state.experience = exp;
  state.state_revision = (current.state_revision ?? 0) + 1;
  const trace = (node: string, detail: string) => {
    state.trace.unshift({ node, detail, created_at: now() });
  };
  const support = () => {
    state.support_revision = (state.support_revision ?? 0) + 1;
    state.support_hold = true;
    state.support_reason = 'help_requested';
    state.message = '지금은 필요한 도움부터 살펴봐요.';
    trace('Support', '사용자가 지원 화면을 선택했습니다.');
  };
  if (path === '/api/preferences') {
    exp.settings = { ...(body as Schema['PreferencesRequest']).settings } as Settings;
    return state;
  }
  if (path === '/api/events' && (body as Schema['EventRequest']).kind === 'help') {
    support();
    return state;
  }
  if (path === '/api/support/resume') {
    const b = body as Schema['SupportResumeRequest'];
    if (!state.support_hold || b.support_revision !== (current.support_revision ?? 0))
      return current;
    // Synthetic safety feedback for GUI review; live decisions belong to the server.
    if (/자살|자해|죽고\s*싶|죽을\s*계획/.test(b.message)) {
      support();
      return state;
    }
    state.support_hold = false;
    state.support_revision = (state.support_revision ?? 0) + 1;
    state.support_reason = null;
    state.plan = null;
    state.active_plan = null;
    exp.barrier_plan_id = null;
    const reply = '지금의 이야기를 들려줘서 고마워요. 천천히 이어가요.';
    exp.conversations.push(
      { id: id(), role: 'user', content: b.message, created_at: now() },
      { id: id(), role: 'assistant', content: reply, created_at: now() },
    );
    state.message = reply;
    trace('SafetyGuardNode', '새 입력 확인 후 일반 흐름으로 복귀했습니다.');
    trace('StageRouterNode', '새 대화 요청으로 연결했습니다.');
    return state;
  }
  if (state.support_hold && path !== '/api/records') return state;
  if (path === '/api/intake') {
    state.profile = (body as Schema['IntakeRequest']).profile;
    state.plan = makePlan(state.profile);
    exp.resting = false;
    state.message = '지금의 여건에 맞게 작은 부탁을 골라봤어요.';
    trace('Coach', '활동 초안과 대안 두 개를 준비했습니다.');
  } else if (path === '/api/decisions' && state.plan) {
    const b = body as Schema['DecisionRequest'];
    const p = state.plan;
    if (b.plan_id !== p.plan_id || b.plan_version !== p.plan_version || p.status !== 'DRAFT')
      return state;
    if (b.decision === 'approve') {
      p.status = 'CONFIRMED';
      state.active_plan = p;
      state.message = '좋아요. 편한 때에 해보고, 마치면 알려주세요.';
    }
    if (b.decision === 'cancel') {
      p.status = 'CANCELLED';
      if (state.active_plan && state.active_plan.plan_id !== p.plan_id)
        state.plan = state.active_plan;
      state.message = '조금 뒤에 다시 골라도 괜찮아요.';
    }
    if (b.decision === 'revise') {
      const option =
        b.alternative_index != null ? p.alternatives?.[b.alternative_index] : undefined;
      if (option) Object.assign(p, option);
      else if (b.adjustment === 'SCALE_DOWN')
        p.duration_minutes = Math.max(1, Math.floor(p.duration_minutes / 2));
      else {
        const other = makePlan(state.profile);
        Object.assign(p, other.alternatives?.[0]);
      }
      p.plan_version += 1;
      state.message = '이 정도 크기는 어떤가요? 다시 골라주세요.';
    }
    trace('UserConfirmation', `사용자 선택: ${b.decision}`);
  } else if (path === '/api/events') {
    const b = body as Schema['EventRequest'];
    const p = state.active_plan;
    if (b.kind === 'pet') {
      state.message = '여기 함께 있어요.';
      return state;
    }
    if (
      !p ||
      p.status !== 'CONFIRMED' ||
      p.plan_id !== b.plan_id ||
      p.plan_version !== b.plan_version
    )
      return state;
    if (b.kind === 'skip') {
      exp.barrier_plan_id = p.plan_id;
      state.message = '지금은 어떤 쪽이 편할까요?';
      return state;
    }
    if (!state.history.some((h) => h.plan_id === p.plan_id)) {
      state.history.unshift({
        event_id: b.event_id,
        plan_id: p.plan_id,
        plan_version: p.plan_version,
        title: p.title,
        outcome: 'COMPLETED',
        source: b.source ?? 'app',
        created_at: now(),
        details: { barrier: '' },
      });
      state.growth += 1;
    }
    p.status = 'COMPLETED';
    state.plan = p;
    state.active_plan = null;
    state.message = '오늘의 작은 경험을 잘 남겨뒀어요.';
    exp.barrier_plan_id = null;
    trace('Record', '완료 기록과 성장 반영');
  } else if (path === '/api/adjustments') {
    const b = body as Schema['AdjustmentRequest'];
    const p = state.active_plan;
    if (!p || p.plan_id !== b.plan_id || p.plan_version !== b.plan_version) return state;
    exp.barrier_plan_id = null;
    if (b.choice === 'REST') {
      if (!state.history.some((h) => h.plan_id === p.plan_id)) {
        state.history.unshift({
          event_id: id(),
          plan_id: p.plan_id,
          plan_version: p.plan_version,
          title: p.title,
          outcome: 'PAUSED',
          source: 'app',
          created_at: now(),
          details: { barrier: b.barrier ?? '' },
        });
        state.growth += 1;
      }
      p.status = 'PAUSED';
      state.plan = p;
      state.active_plan = null;
      exp.resting = true;
      exp.skip_count += 1;
      state.message = '오늘은 같이 쉬어요. 지금까지의 경험은 그대로예요.';
    } else {
      const draft = makePlan(state.profile);
      if (b.choice === 'SCALE_DOWN') {
        draft.title = p.title;
        draft.duration_minutes = Math.max(1, Math.floor(p.duration_minutes / 2));
      } else Object.assign(draft, draft.alternatives?.[0]);
      state.plan = draft;
      state.message = '조금 다르게 해볼까요? 원하는 활동을 골라주세요.';
    }
  } else if (path === '/api/reviews') {
    const b = body as Schema['ReviewRequest'];
    const adjustment = /부담|어려|힘들/.test(b.experience ?? '') ? 'SCALE_DOWN' : 'MAINTAIN';
    if (state.plan)
      state.plan.review = {
        adjustment,
        barrier: b.experience,
        summary:
          adjustment === 'SCALE_DOWN'
            ? '다음에는 시간을 조금 줄여볼까요?'
            : '이번에 편했던 방식을 다음에도 이어가 봐요.',
      };
    if (b.create_next_plan) {
      const old = state.plan;
      state.plan = makePlan(state.profile);
      if (old && adjustment === 'SCALE_DOWN')
        state.plan.duration_minutes = Math.max(1, Math.floor(old.duration_minutes / 2));
    }
  } else if (path === '/api/records') {
    const b = body as Schema['RecordEditRequest'];
    const record = state.history.find((h) => h.event_id === b.event_id);
    if (record) {
      record.outcome = b.outcome;
      record.details = b.details;
      if (state.plan?.plan_id === record.plan_id) state.plan.status = b.outcome;
    }
    state.message = '경험을 수정했어요. 성장 기록은 그대로 유지돼요.';
  } else if (path === '/api/checkins') {
    const b = body as Schema['CheckinRequest'];
    const date = now();
    exp.checkins.unshift({
      id: b.request_id,
      local_date: new Date(date).toLocaleDateString('en-CA'),
      mood: b.mood ?? null,
      energy: b.energy ?? null,
      note: b.note ?? '',
      created_at: date,
    });
    if (state.profile) state.profile.energy = b.energy;
  } else if (path === '/api/visits') {
    exp.days_away = 0;
    exp.resting = (body as Schema['VisitRequest']).choice === 'rest';
    state.message = exp.resting ? '오늘은 조용히 같이 쉬어요.' : '반가워요. 지금 편한 걸 골라봐요.';
    if (!exp.resting && state.plan?.status !== 'CONFIRMED') state.plan = makePlan(state.profile);
  } else if (path === '/api/chat') {
    const b = body as Schema['ChatRequest'];
    exp.conversations.push({ id: id(), role: 'user', content: b.message, created_at: now() });
    const hard = /힘들|어려|부담/.test(b.message);
    if (hard && state.active_plan) exp.barrier_plan_id = state.active_plan.plan_id;
    exp.conversations.push({
      id: id(),
      role: 'assistant',
      content: hard
        ? '지금의 부담을 알려줘서 고마워요. 쉬거나, 더 작은 활동을 골라도 괜찮아요.'
        : '지금의 마음을 들려줘서 고마워요. 오늘 가능한 작은 일부터 함께 골라볼까요?',
      created_at: now(),
    });
  } else if (path === '/api/weekly') {
    exp.weekly = {
      summary: `이번 주에는 ${state.history.filter((h) => h.outcome === 'COMPLETED').length}번의 완료 경험을 남겼어요. 편했던 활동과 여건을 함께 살펴봐요.`,
      adjustment: 'MAINTAIN',
      reason: '즐거움과 중요도를 돌아보고 다음 활동을 골라요.',
    };
    if ((body as Schema['WeeklyRequest']).action !== 'summary')
      state.plan = makePlan(state.profile);
  } else if (path === '/api/assessments') {
    const answers = (body as Schema['AssessmentRequest']).answers;
    exp.assessments.unshift({
      id: id(),
      total: answers.reduce((a, b) => a + b, 0),
      item9: answers[8],
      created_at: now(),
    });
    exp.phq9_due = false;
    if (answers[8] > 0) {
      support();
      state.support_reason = 'assessment_followup';
    }
  }
  return state;
}
