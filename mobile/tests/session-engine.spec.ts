import { test, expect } from '@playwright/test';
import type { Credentials, RequestBody, SessionView } from '../src/api/client';
import { ApiError } from '../src/api/errors';
import { SessionEngine, type Workspace } from '../src/state/sessionEngine';
import type { Persistence } from '../src/storage/types';

class MemoryStorage implements Persistence {
  values = new Map<string, string>();
  fail = false;
  async read<T>(key: string) {
    return JSON.parse(this.values.get(key) ?? 'null') as T | null;
  }
  async write(key: string, value: unknown) {
    if (this.fail) throw new Error('disk full');
    this.values.set(key, JSON.stringify(value));
  }
  async remove(key: string) {
    this.values.delete(key);
  }
}
const state = (session_id = 'user-1'): SessionView => ({
  session_id,
  state_revision: 0,
  mode: 'demo',
  profile: null,
  plan: null,
  active_plan: null,
  support_hold: false,
  support_reason: null,
  growth: 0,
  history: [],
  trace: [],
  message: '',
});
const complete: RequestBody = {
  event_id: 'event-1',
  kind: 'complete',
  source: 'app',
  plan_id: 'plan-at-input',
  plan_version: 2,
};
const help: RequestBody = { event_id: 'help-1', kind: 'help', source: 'app' };
function setup(mode: 'api' | 'preview' = 'api', storage = new MemoryStorage()) {
  let credentials: Credentials = { session_id: 'user-1', access_token: 'test-token' };
  let remote = state();
  const sent: { path: string; body?: RequestBody }[] = [];
  const testTransport = {
    mutate: async (_path: string, body: RequestBody) => {
      remote = {
        ...remote,
        growth: remote.growth + 1,
        support_hold: 'kind' in body && body.kind === 'help',
      };
      return remote;
    },
  };
  const create = () =>
    new SessionEngine({
      storage,
      initialMode: mode,
      scope: 'test-server',
      uid: () => 'generated-help',
      fresh: () => state('preview-session'),
      fixture: () => state('preview-session'),
      reduce: (current, _path, body) => ({
        ...current,
        growth: current.growth + 1,
        support_hold: 'kind' in body && body.kind === 'help',
      }),
      readCredentials: async () => credentials,
      saveCredentials: async (value) => {
        credentials = value;
      },
      request: async <T>(path: string, _token?: string, body?: RequestBody): Promise<T> => {
        if (body) {
          const saved = await storage.read<Workspace>(
            `workspace:api:test-server:${credentials.session_id}`,
          );
          expect(
            saved?.queue.some((item) => JSON.stringify(item.body) === JSON.stringify(body)),
          ).toBe(true);
          sent.push({ path, body });
          return (await testTransport.mutate(path, body)) as T;
        }
        return (path === '/api/sessions' ? credentials : remote) as T;
      },
    });
  return {
    create,
    storage,
    sent,
    testTransport,
    setRemote: (next: SessionView) => {
      remote = next;
    },
    setUser: (id: string) => {
      credentials = { ...credentials, session_id: id };
      remote = state(id);
    },
  };
}

test('persist before sending; restart retries the same event and original plan version', async () => {
  const f = setup();
  f.testTransport.mutate = async () => {
    throw new ApiError(0, 'OFFLINE', 'offline');
  };
  const first = f.create();
  await first.start();
  expect(await first.submit('/api/events', complete)).toBe(false);
  expect(first.getSnapshot().pendingCount).toBe(1);
  f.testTransport.mutate = async () => {
    const result = { ...state(), growth: 1 };
    f.setRemote(result);
    return result;
  };
  const restarted = f.create();
  await restarted.start();
  expect(f.sent).toHaveLength(2);
  expect(f.sent[0]).toEqual(f.sent[1]);
  expect(restarted.getSnapshot().state?.growth).toBe(1);
  expect(restarted.getSnapshot().pendingCount).toBe(0);
});

test('preview applies a queued completion exactly once across restarts', async () => {
  const f = setup('preview');
  const first = f.create();
  await first.start();
  await first.showScenario('offline');
  expect(await first.submit('/api/events', complete)).toBe(false);
  expect(first.getSnapshot().state?.growth).toBe(0);
  const second = f.create();
  await second.start();
  expect(second.getSnapshot().state?.growth).toBe(1);
  const third = f.create();
  await third.start();
  expect(third.getSnapshot().state?.growth).toBe(1);
  expect(third.getSnapshot().pendingCount).toBe(0);
});

test('storage failure prevents transport; help still immediately opens support', async () => {
  const f = setup();
  const engine = f.create();
  await engine.start();
  f.storage.fail = true;
  expect(await engine.submit('/api/events', complete)).toBe(false);
  expect(f.sent).toHaveLength(0);
  const result = engine.submit('/api/events', help, true);
  expect(engine.getSnapshot().state?.support_hold).toBe(true);
  await result;
  expect(engine.getSnapshot().storageError).toBe(true);
  expect(f.sent).toHaveLength(0);
  f.storage.fail = false;
  await engine.retry();
  expect(f.sent).toHaveLength(1);
  expect(f.sent[0].body).toMatchObject({ kind: 'help' });
  expect(engine.getSnapshot().state?.support_hold).toBe(true);
});

test('help preempts an in-flight request and suppresses its late normal result', async () => {
  const f = setup();
  let resolveNormal!: (value: SessionView) => void;
  const normalResponse = new Promise<SessionView>((resolve) => {
    resolveNormal = resolve;
  });
  f.testTransport.mutate = async (_path, body) =>
    'kind' in body && body.kind === 'help'
      ? { ...state(), support_hold: true, message: 'support' }
      : normalResponse;
  const engine = f.create();
  await engine.start();
  const normal = engine.submit('/api/events', complete);
  await expect.poll(() => f.sent.length).toBe(1);
  await engine.submit('/api/events', help, true);
  expect(f.sent).toHaveLength(2);
  resolveNormal({ ...state(), growth: 99, message: 'late celebration' });
  await normal;
  expect(engine.getSnapshot().state).toMatchObject({
    support_hold: true,
    message: 'support',
    growth: 0,
  });
  expect(await engine.submit('/api/events', { ...complete, event_id: 'event-2' })).toBe(false);
  const restarted = f.create();
  await restarted.start();
  expect(restarted.getSnapshot().state?.support_hold).toBe(true);
  expect(f.sent).toHaveLength(2);
});

test('offline support suspends normal entries and retries help first after restart', async () => {
  const f = setup('preview');
  const engine = f.create();
  await engine.start();
  await engine.showScenario('offline');
  await engine.submit('/api/events', complete);
  await engine.submit('/api/events', help, true);
  const second = f.create();
  await second.start();
  expect(second.getSnapshot().state).toMatchObject({ support_hold: true, growth: 1 });
  const saved = await f.storage.read<Workspace>('workspace:preview');
  expect(saved?.queue).toHaveLength(1);
  expect(saved?.queue[0]).toMatchObject({ id: 'event-1', status: 'suspended' });
});

test('409 preserves the original input and requires an explicit fresh selection', async () => {
  const f = setup();
  const engine = f.create();
  await engine.start();
  f.testTransport.mutate = async () => {
    throw new ApiError(409, 'STALE_PLAN', 'plan changed');
  };
  await engine.submit('/api/events', complete);
  await engine.retry();
  expect(engine.getSnapshot().rejectedCount).toBe(1);
  expect(f.sent).toHaveLength(1);
  expect(await engine.submit('/api/events', { ...complete, event_id: 'event-2' })).toBe(false);
  await engine.discardRejected();
  expect(engine.getSnapshot().pendingCount).toBe(0);
});

test('preview and separate API users retain separate pending operations', async () => {
  const f = setup();
  const engine = f.create();
  await engine.start();
  f.testTransport.mutate = async () => {
    throw new ApiError(0, 'OFFLINE', 'offline');
  };
  await engine.submit('/api/events', complete);
  await engine.setMode('preview');
  expect(engine.getSnapshot().pendingCount).toBe(0);
  f.setUser('user-2');
  await engine.setMode('api');
  expect(engine.getSnapshot().state?.session_id).toBe('user-2');
  expect(engine.getSnapshot().pendingCount).toBe(0);
  expect(f.sent).toHaveLength(1);
  expect((await f.storage.read<Workspace>('workspace:api:test-server:user-1'))?.queue).toHaveLength(
    1,
  );
});

test('rapid duplicate taps and retry calls never race the same request', async () => {
  const f = setup();
  const engine = f.create();
  await engine.start();
  let resolve!: (value: SessionView) => void;
  f.testTransport.mutate = () =>
    new Promise((done) => {
      resolve = done;
    });
  const one = engine.submit('/api/events', complete);
  expect(await engine.submit('/api/events', { ...complete, event_id: 'second-tap' })).toBe(false);
  await expect.poll(() => f.sent.length).toBe(1);
  await engine.retry();
  expect(f.sent).toHaveLength(1);
  resolve(state());
  expect(await one).toBe(true);
});

test('goal completion retains step, version and original timestamp on restart', async () => {
  const h = setup();
  const engine = h.create();
  await engine.start();
  h.testTransport.mutate = async () => {
    throw new ApiError(0, 'OFFLINE', 'offline');
  };
  const body: RequestBody = {
    event_id: 'step-event',
    plan_id: 'goal-plan',
    version: 3,
    step_id: 'step-2',
    occurred_at: '2026-11-20T10:00:00+09:00',
    source: 'simulator',
  };
  await engine.submit('/api/goals/complete', body);
  h.testTransport.mutate = async () => {
    const next = state();
    h.setRemote(next);
    return next;
  };
  const restored = h.create();
  await restored.start();
  expect(h.sent.map((r) => r.body)).toEqual([body, body]);
  expect(restored.getSnapshot().pendingCount).toBe(0);
});

test('explicit support return clears hold and discards pre-support suspended work', async () => {
  const h = setup();
  const engine = h.create();
  await engine.start();
  await engine.submit('/api/events', help, true);
  expect(engine.getSnapshot().state?.support_hold).toBe(true);
  h.testTransport.mutate = async () => {
    const next = state();
    h.setRemote(next);
    return next;
  };
  await engine.submit('/api/goals/support-return', {
    request_id: 'return-1',
    support_epoch: 1,
    message: '다시 시작할게요',
  });
  expect(engine.getSnapshot().state?.support_hold).toBe(false);
  const restored = h.create();
  await restored.start();
  expect(restored.getSnapshot().state?.support_hold).toBe(false);
});
