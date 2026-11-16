import { expect, test } from '@playwright/test';
import type { RequestBody, SessionView } from '../src/api/client';
import { ApiError } from '../src/api/errors';
import { SessionEngine, type Workspace } from '../src/state/sessionEngine';
import type { Persistence } from '../src/storage/types';

const held = (): SessionView => ({
  session_id: 'user-1',
  mode: 'demo',
  profile: null,
  plan: null,
  active_plan: null,
  support_hold: true,
  support_reason: 'help',
  support_revision: 1,
  state_revision: 10,
  growth: 3,
  history: [],
  trace: [],
  message: 'support',
});
const released = (): SessionView => ({
  ...held(),
  support_hold: false,
  support_reason: null,
  support_revision: 2,
  state_revision: 20,
  message: 'fresh reply',
});
const body: RequestBody = {
  request_id: 'resume-1',
  support_revision: 1,
  message: '다시 이야기하고 싶어요',
};
const key = 'workspace:api:test:user-1';
class Memory implements Persistence {
  values = new Map<string, string>();
  failRelease = false;
  async read<T>(key: string) {
    return JSON.parse(this.values.get(key) ?? 'null') as T | null;
  }
  async write(key: string, value: unknown) {
    if (this.failRelease && key.startsWith('workspace:') && !(value as Workspace).held) {
      this.failRelease = false;
      throw new Error('disk full at release');
    }
    this.values.set(key, JSON.stringify(value));
  }
  async remove(key: string) {
    this.values.delete(key);
  }
}
function fixture() {
  const storage = new Memory();
  let remote = held();
  const sent: { path: string; body: RequestBody }[] = [];
  const transport = {
    mutate: async (_path: string, _body: RequestBody): Promise<SessionView> => released(),
  };
  const create = () =>
    new SessionEngine({
      storage,
      scope: 'test',
      initialMode: 'api',
      uid: () => 'auto-help',
      fresh: held,
      fixture: held,
      reduce: released,
      readCredentials: async () => ({ session_id: 'user-1', access_token: 'token' }),
      saveCredentials: async () => {},
      request: async <T>(path: string, _token?: string, body?: RequestBody): Promise<T> => {
        if (!body) return remote as T;
        const saved = await storage.read<Workspace>(key);
        expect(saved?.queue.some((q) => JSON.stringify(q.body) === JSON.stringify(body))).toBe(
          true,
        );
        sent.push({ path, body });
        remote = await transport.mutate(path, body);
        return remote as T;
      },
    });
  return { storage, sent, transport, create };
}

test('fresh re-entry clears support, retires old suspended input and survives restart', async () => {
  const f = fixture();
  const engine = f.create();
  await engine.start();
  const saved = (await f.storage.read<Workspace>(key))!;
  saved.queue.push({
    id: 'old-complete',
    path: '/api/events',
    body: {
      event_id: 'old-complete',
      kind: 'complete',
      source: 'app',
      plan_id: 'old',
      plan_version: 1,
    },
    sequence: 1,
    created_at: '',
    urgent: false,
    status: 'suspended',
  });
  saved.sequence = 1;
  await f.storage.write(key, saved);
  const restored = f.create();
  await restored.start();
  expect(await restored.submit('/api/chat', { request_id: 'blocked', message: 'ordinary' })).toBe(
    false,
  );
  expect(await restored.submit('/api/support/resume', body)).toBe(true);
  expect(restored.getSnapshot().state).toMatchObject({
    support_hold: false,
    growth: 3,
    plan: null,
  });
  expect(restored.getSnapshot().pendingCount).toBe(0);
  const next = f.create();
  await next.start();
  expect(next.getSnapshot().state?.support_hold).toBe(false);
  expect(f.sent.map((r) => r.path)).toEqual(['/api/support/resume']);
});

test('risk response preserves support while allowing a new edited request', async () => {
  const f = fixture();
  const engine = f.create();
  await engine.start();
  f.transport.mutate = async () => ({
    ...held(),
    support_revision: 2,
    state_revision: 11,
    operation: { request_id: 'resume-1', status: 'HELD', replayed: false },
  });
  expect(await engine.submit('/api/support/resume', body)).toBe(false);
  expect(engine.getSnapshot().retryableCount).toBe(0);
  expect(engine.getSnapshot().state?.support_hold).toBe(true);
  f.transport.mutate = async () => released();
  expect(
    await engine.submit('/api/support/resume', {
      ...body,
      request_id: 'resume-2',
      support_revision: 2,
    }),
  ).toBe(true);
});

test('offline re-entry retries the original ID and revision after restart', async () => {
  const f = fixture();
  const engine = f.create();
  await engine.start();
  f.transport.mutate = async () => {
    throw new ApiError(0, 'OFFLINE', 'offline');
  };
  expect(await engine.submit('/api/support/resume', body)).toBe(false);
  expect(engine.getSnapshot().state?.support_hold).toBe(true);
  f.transport.mutate = async () => released();
  const next = f.create();
  await next.start();
  expect(f.sent).toHaveLength(2);
  expect(f.sent[0]).toEqual(f.sent[1]);
  expect(next.getSnapshot().state?.support_hold).toBe(false);
});

test('crash between receipt and hold release retries without inventing a new help request', async () => {
  const f = fixture();
  const engine = f.create();
  await engine.start();
  f.storage.failRelease = true;
  expect(await engine.submit('/api/support/resume', body)).toBe(false);
  expect(engine.getSnapshot().state?.support_hold).toBe(true);
  const next = f.create();
  await next.start();
  expect(next.getSnapshot().state?.support_hold).toBe(false);
  expect(f.sent.map((r) => r.path)).toEqual(['/api/support/resume', '/api/support/resume']);
});

test('new help supersedes an in-flight re-entry even if its response arrives later', async () => {
  const f = fixture();
  const engine = f.create();
  await engine.start();
  let resolve!: (s: SessionView) => void;
  const pending = new Promise<SessionView>((r) => {
    resolve = r;
  });
  f.transport.mutate = async (path) =>
    path === '/api/support/resume'
      ? pending
      : { ...held(), support_revision: 3, state_revision: 30 };
  const resume = engine.submit('/api/support/resume', body);
  await expect.poll(() => f.sent.length).toBe(1);
  await engine.submit('/api/events', { event_id: 'help-new', kind: 'help', source: 'app' }, true);
  resolve(released());
  await resume;
  expect(engine.getSnapshot().state).toMatchObject({
    support_hold: true,
    support_revision: 3,
    state_revision: 30,
  });
  expect((await f.storage.read<Workspace>(key))?.held).toBe(true);
});
