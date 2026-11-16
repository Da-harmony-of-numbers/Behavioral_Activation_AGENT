import type { Credentials, RequestBody, SessionView } from '../api/client';
import { ApiError } from '../api/errors';
import type { Persistence } from '../storage/types';
import type { Scenario } from './preview';

export type Mode = 'preview' | 'api';
export type PendingRequest = {
  id: string;
  path: string;
  body: RequestBody;
  sequence: number;
  created_at: string;
  urgent: boolean;
  supportGeneration?: number;
  status: 'pending' | 'rejected' | 'suspended';
};
export type Workspace = {
  version: 1;
  state: SessionView;
  queue: PendingRequest[];
  sequence: number;
  held: boolean;
  device: boolean;
  processed: string[];
  supportGeneration?: number;
};
type Context = {
  key: string;
  mode: Mode;
  credentials: Credentials | null;
  doc: Workspace;
  emergencyHold: boolean;
  supportGeneration: number;
};
type Dependencies = {
  storage: Persistence;
  scope: string;
  initialMode: Mode;
  fresh: () => SessionView;
  fixture: (scenario: Scenario) => SessionView;
  reduce: (state: SessionView, path: string, body: RequestBody) => SessionView;
  request: <T>(path: string, token?: string, body?: RequestBody) => Promise<T>;
  readCredentials: () => Promise<Credentials | null>;
  saveCredentials: (credentials: Credentials) => Promise<void>;
  uid: () => string;
};
export type ClientSnapshot = {
  mode: Mode;
  state: SessionView | null;
  ready: boolean;
  busy: boolean;
  helpBusy: boolean;
  error: string | null;
  storageError: boolean;
  scenario: Scenario;
  device: boolean;
  pendingCount: number;
  retryableCount: number;
  rejectedCount: number;
};
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const workspace = (state: SessionView): Workspace => ({
  version: 1,
  state,
  queue: [],
  sequence: 0,
  held: state.support_hold,
  device: false,
  processed: [],
});

/** Owns durable client operations; API plan authority stays on the server. */
export class SessionEngine {
  private snapshot: ClientSnapshot;
  private listeners = new Set<() => void>();
  private context: Context | null = null;
  private contexts = new Map<string, Context>();
  private writes: Promise<unknown> = Promise.resolve();
  private active = new Set<string>();
  private starting: Promise<void> | undefined;
  private epoch = 0;
  private regularInput = false;
  private retrying = false;
  private earlyHold = false;

  constructor(private deps: Dependencies) {
    this.snapshot = {
      mode: deps.initialMode,
      state: null,
      ready: false,
      busy: true,
      helpBusy: false,
      error: null,
      storageError: false,
      scenario: 'draft',
      device: false,
      pendingCount: 0,
      retryableCount: 0,
      rejectedCount: 0,
    };
  }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private notify(patch: Partial<ClientSnapshot> = {}) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }
  private publish(ctx: Context) {
    if (this.context !== ctx) return;
    const held = ctx.doc.held || ctx.emergencyHold;
    this.notify({
      state: held ? { ...ctx.doc.state, support_hold: true } : ctx.doc.state,
      device: ctx.doc.device,
      pendingCount: ctx.doc.queue.length,
      retryableCount: ctx.doc.queue.filter((q) => q.status === 'pending').length,
      rejectedCount: ctx.doc.queue.filter((q) => q.status === 'rejected').length,
    });
  }
  private commit(ctx: Context, update: (doc: Workspace) => void) {
    const work = this.writes.then(async () => {
      const next = clone(ctx.doc);
      update(next);
      next.held ||= ctx.emergencyHold;
      await this.deps.storage.write(ctx.key, next);
      ctx.doc = next;
      this.publish(ctx);
    });
    this.writes = work.catch(() => {});
    return work;
  }
  private storageFailure(error: unknown) {
    this.notify({
      storageError: true,
      error:
        error instanceof Error
          ? `기기에 저장하지 못했어요. ${error.message}`
          : '기기에 저장하지 못했어요. 다시 시도해 주세요.',
    });
  }
  private holdKey(mode: Mode) {
    return `support:${mode}:${this.deps.scope}`;
  }
  start = () => {
    this.starting ??= (async () => {
      try {
        const saved = await this.deps.storage.read<Mode>('ui-mode');
        await this.load(saved === 'api' || saved === 'preview' ? saved : this.snapshot.mode);
      } catch (error) {
        this.storageFailure(error);
        this.notify({ ready: true, busy: false });
      }
    })();
    return this.starting;
  };
  private async load(mode: Mode, fresh = false) {
    const epoch = ++this.epoch;
    this.context = null;
    this.notify({
      mode,
      state: null,
      ready: false,
      busy: true,
      error: null,
      storageError: false,
      scenario: 'draft',
      device: false,
      pendingCount: 0,
      retryableCount: 0,
      rejectedCount: 0,
    });
    try {
      this.earlyHold =
        !!(await this.deps.storage.read<boolean>(this.holdKey(mode))) || this.earlyHold;
      if (this.earlyHold) this.notify({ state: { ...this.deps.fresh(), support_hold: true } });
      let credentials: Credentials | null = null;
      if (mode === 'api') {
        credentials = fresh ? null : await this.deps.readCredentials();
        if (!credentials) {
          credentials = await this.deps.request<Credentials>('/api/sessions');
          await this.deps.saveCredentials(credentials);
        }
      }
      if (epoch !== this.epoch) return;
      const key =
        mode === 'preview'
          ? 'workspace:preview'
          : `workspace:api:${this.deps.scope}:${credentials!.session_id}`;
      let ctx = fresh ? undefined : this.contexts.get(key);
      if (!ctx) {
        const saved = fresh ? null : await this.deps.storage.read<Workspace>(key);
        if (
          saved &&
          (saved.version !== 1 || !Array.isArray(saved.queue) || !saved.state?.session_id)
        )
          throw new Error('저장된 데이터의 형식을 확인해 주세요.');
        const state =
          saved?.state ??
          (mode === 'preview'
            ? this.deps.fresh()
            : await this.deps.request<SessionView>('/api/state', credentials!.access_token));
        if (credentials && state.session_id !== credentials.session_id)
          throw new Error('현재 사용자와 저장된 기록을 확인해 주세요.');
        ctx = {
          key,
          mode,
          credentials,
          doc: saved ?? workspace(state),
          emergencyHold: this.earlyHold,
          supportGeneration: saved?.supportGeneration ?? 0,
        };
        this.contexts.set(key, ctx);
      }
      if (epoch !== this.epoch) return;
      this.context = ctx;
      await this.commit(ctx, (doc) => {
        doc.held ||= this.earlyHold;
      });
      this.notify({ ready: true, busy: false });
      if (
        this.earlyHold &&
        !ctx.doc.state.support_hold &&
        !ctx.doc.queue.some(
          (q) => q.urgent || (q.path === '/api/support/resume' && q.status === 'pending'),
        )
      ) {
        await this.submit(
          '/api/events',
          { event_id: this.deps.uid(), kind: 'help', source: 'app' },
          true,
        );
      } else await this.retry();
    } catch (error) {
      if (epoch !== this.epoch) return;
      if (error instanceof ApiError) this.notify({ error: error.message });
      else this.storageFailure(error);
      this.notify({ ready: true, busy: false });
    }
  }
  setMode = async (mode: Mode) => {
    if (
      mode === this.snapshot.mode ||
      this.active.size ||
      this.regularInput ||
      this.retrying ||
      this.snapshot.helpBusy
    )
      return;
    this.earlyHold = false;
    try {
      await this.deps.storage.write('ui-mode', mode);
      await this.load(mode);
    } catch (error) {
      this.storageFailure(error);
    }
  };
  submit = async (path: string, body: RequestBody, urgent = false): Promise<boolean> => {
    const ctx = this.context;
    const resume = path === '/api/support/resume';
    if (urgent) {
      this.earlyHold = true;
      if (ctx) {
        ctx.emergencyHold = true;
        ctx.supportGeneration += 1;
        this.publish(ctx);
      } else
        this.notify({
          state: { ...(this.snapshot.state ?? this.deps.fresh()), support_hold: true },
        });
      this.notify({ helpBusy: true });
    } else if (
      !ctx ||
      !this.snapshot.ready ||
      this.regularInput ||
      this.retrying ||
      (!resume && (ctx.doc.held || ctx.emergencyHold || ctx.doc.queue.length > 0)) ||
      (resume &&
        (!this.snapshot.state?.support_hold ||
          ctx.doc.queue.some((q) => q.status === 'pending'))) ||
      this.snapshot.scenario === 'loading'
    )
      return false;
    else {
      this.regularInput = true;
      this.notify({ busy: true });
    }
    const id =
      'event_id' in body && path === '/api/events'
        ? body.event_id
        : 'request_id' in body
          ? body.request_id
          : '';
    try {
      if (urgent) await this.deps.storage.write(this.holdKey(this.snapshot.mode), true);
      if (!ctx) return false;
      await this.commit(ctx, (doc) => {
        if (urgent) {
          doc.held = true;
          doc.supportGeneration = ctx.supportGeneration;
          doc.queue.forEach((q) => {
            if (!q.urgent) q.status = 'suspended';
          });
        }
        if (!doc.queue.some((q) => q.id === id) && !doc.processed.includes(id)) {
          doc.queue.push({
            id,
            path,
            body: clone(body),
            sequence: ++doc.sequence,
            created_at: new Date().toISOString(),
            urgent,
            supportGeneration: resume ? ctx.supportGeneration : undefined,
            status: 'pending',
          });
        }
      });
      this.notify({ error: null, storageError: false });
      if (this.snapshot.scenario === 'offline') return false;
      if (this.snapshot.scenario === 'error') {
        this.notify({ error: '연결을 마치지 못했어요. 저장된 입력으로 다시 시도할 수 있어요.' });
        return false;
      }
      await this.deliver(ctx, id);
      return ctx.doc.processed.includes(id) && (!resume || !this.snapshot.state?.support_hold);
    } catch (error) {
      this.storageFailure(error);
      return false;
    } finally {
      if (urgent) this.notify({ helpBusy: false });
      else {
        this.regularInput = false;
        this.notify({ busy: false });
      }
    }
  };
  private async deliver(ctx: Context, id: string) {
    const key = `${ctx.key}:${id}`;
    const item = ctx.doc.queue.find((q) => q.id === id);
    if (!item || item.status !== 'pending' || this.active.has(key)) return;
    const resume = item.path === '/api/support/resume';
    if (resume && item.supportGeneration !== ctx.supportGeneration) {
      await this.commit(ctx, (doc) => {
        const q = doc.queue.find((entry) => entry.id === id);
        if (q) q.status = 'suspended';
      });
      return;
    }
    if ((ctx.doc.held || ctx.emergencyHold) && !item.urgent && !resume) return;
    this.active.add(key);
    try {
      const next =
        ctx.mode === 'preview'
          ? this.deps.reduce(ctx.doc.state, item.path, item.body)
          : await this.deps.request<SessionView>(
              item.path,
              ctx.credentials!.access_token,
              item.body,
            );
      if (next.session_id !== ctx.doc.state.session_id)
        throw new ApiError(409, 'SESSION_MISMATCH', '사용자 정보를 확인해 주세요.');
      if (resume && !next.support_hold) {
        await this.finishSupportResume(ctx, item, next);
        return;
      }
      await this.commit(ctx, (doc) => {
        // A help request may have arrived while an ordinary request was in flight.
        if (
          ((!doc.held && !ctx.emergencyHold) || item.urgent || resume) &&
          (next.state_revision ?? 0) >= (doc.state.state_revision ?? 0)
        )
          doc.state = next;
        doc.held ||= next.support_hold;
        doc.processed = [...doc.processed.filter((x) => x !== id), id].slice(-256);
        doc.queue = doc.queue.filter((q) => q.id !== id);
      });
      if (this.context === ctx) this.notify({ error: null, storageError: false });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if ([400, 403, 404, 409, 422].includes(error.status))
        await this.commit(ctx, (doc) => {
          const entry = doc.queue.find((q) => q.id === id);
          if (entry) entry.status = 'rejected';
        });
      if (this.context === ctx) this.notify({ error: error.message });
      if (error.status === 409) await this.fetchState(ctx);
    } finally {
      this.active.delete(key);
    }
  }
  private finishSupportResume(ctx: Context, item: PendingRequest, next: SessionView) {
    const work = this.writes.then(async () => {
      const isCurrent = () =>
        item.supportGeneration === ctx.supportGeneration &&
        (next.state_revision ?? 0) >= (ctx.doc.state.state_revision ?? 0);
      if (!isCurrent()) return;
      const receipt = clone(ctx.doc);
      receipt.state = next;
      // Keep the request pending through a crash between the two storage writes.
      receipt.held = true;
      await this.deps.storage.write(ctx.key, receipt);
      ctx.doc = receipt;
      await this.deps.storage.remove(this.holdKey(ctx.mode));
      if (!isCurrent()) {
        await this.deps.storage.write(this.holdKey(ctx.mode), true);
        this.publish(ctx);
        return;
      }
      const released = clone(receipt);
      released.held = false;
      released.processed = [...released.processed.filter((id) => id !== item.id), item.id].slice(
        -256,
      );
      released.queue = released.queue.filter((q) => q.sequence > item.sequence || q.urgent);
      try {
        await this.deps.storage.write(ctx.key, released);
      } catch (error) {
        await this.deps.storage.write(this.holdKey(ctx.mode), true);
        throw error;
      }
      ctx.doc = released;
      if (isCurrent()) {
        ctx.emergencyHold = false;
        if (this.context === ctx) this.earlyHold = false;
      } else {
        ctx.doc.held = true;
        await this.deps.storage.write(this.holdKey(ctx.mode), true);
        await this.deps.storage.write(ctx.key, ctx.doc);
      }
      this.publish(ctx);
      if (this.context === ctx) this.notify({ error: null, storageError: false });
    });
    this.writes = work.catch(() => {});
    return work;
  }
  private async fetchState(ctx: Context) {
    if (ctx.mode !== 'api') return;
    try {
      const next = await this.deps.request<SessionView>(
        '/api/state',
        ctx.credentials!.access_token,
      );
      if (next.session_id !== ctx.doc.state.session_id) return;
      await this.commit(ctx, (doc) => {
        if ((next.state_revision ?? 0) >= (doc.state.state_revision ?? 0)) doc.state = next;
        doc.held ||= next.support_hold;
      });
    } catch (error) {
      if (this.context !== ctx) return;
      if (error instanceof ApiError) this.notify({ error: error.message });
      else this.storageFailure(error);
    }
  }
  retry = async () => {
    const ctx = this.context;
    if (!ctx) {
      await this.load(this.snapshot.mode);
      return;
    }
    if (this.active.size || this.regularInput || this.retrying) return;
    this.retrying = true;
    this.notify({ busy: true, scenario: 'draft', error: null });
    try {
      await this.commit(ctx, () => {});
      this.notify({ storageError: false });
      if (
        ctx.emergencyHold &&
        !ctx.doc.state.support_hold &&
        !ctx.doc.queue.some(
          (q) => q.urgent || (q.path === '/api/support/resume' && q.status === 'pending'),
        )
      ) {
        await this.submit(
          '/api/events',
          { event_id: this.deps.uid(), kind: 'help', source: 'app' },
          true,
        );
      }
      const items = [...ctx.doc.queue].sort(
        (a, b) => Number(b.urgent) - Number(a.urgent) || a.sequence - b.sequence,
      );
      for (const item of items) {
        if (this.context !== ctx) break;
        if (item.status !== 'pending') continue;
        await this.deliver(ctx, item.id);
        if (ctx.doc.queue.some((q) => q.id === item.id)) break;
      }
      // Replayed responses describe the original operation. Refresh the current view afterwards.
      if (ctx.doc.queue.length === 0) await this.fetchState(ctx);
    } catch (error) {
      this.storageFailure(error);
    } finally {
      this.retrying = false;
      this.notify({ busy: false });
    }
  };
  discardRejected = async () => {
    const ctx = this.context;
    if (!ctx) return;
    try {
      await this.commit(ctx, (doc) => {
        doc.queue = doc.queue.filter((q) => q.status !== 'rejected');
      });
      this.notify({ error: null });
      await this.retry();
    } catch (error) {
      this.storageFailure(error);
    }
  };
  setDevice = async (device: boolean) => {
    if (!this.context || this.context.mode !== 'preview') return;
    try {
      await this.commit(this.context, (doc) => {
        doc.device = device;
      });
    } catch (error) {
      this.storageFailure(error);
    }
  };
  showScenario = async (scenario: Scenario) => {
    const ctx = this.context;
    if (
      !ctx ||
      ctx.mode !== 'preview' ||
      this.active.size ||
      this.regularInput ||
      this.retrying ||
      this.snapshot.helpBusy
    )
      return;
    try {
      if (!['offline', 'error', 'loading'].includes(scenario)) {
        ctx.emergencyHold = scenario === 'support';
        this.earlyHold = ctx.emergencyHold;
        await this.deps.storage.write(this.holdKey('preview'), this.earlyHold);
        await this.commit(ctx, (doc) => Object.assign(doc, workspace(this.deps.fixture(scenario))));
      }
      this.notify({
        scenario,
        busy: scenario === 'loading',
        error: scenario === 'error' ? '연결을 마치지 못했어요. 다시 시도해 주세요.' : null,
      });
    } catch (error) {
      this.storageFailure(error);
    }
  };
  reset = async () => {
    if (this.active.size || this.regularInput || this.retrying || this.snapshot.helpBusy) return;
    if (this.snapshot.mode === 'api' && this.snapshot.pendingCount) return;
    if (this.snapshot.mode === 'api' && this.snapshot.state?.support_hold) return;
    try {
      this.earlyHold = false;
      await this.deps.storage.remove(this.holdKey(this.snapshot.mode));
      await this.load(this.snapshot.mode, true);
    } catch (error) {
      this.storageFailure(error);
    }
  };
}
