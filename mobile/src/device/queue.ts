import type { Schema } from '../api/client';

export type QueuedEvent = { session_id: string; body: Schema['EventRequest'] };
const KEY = 'ba-device-events';
export async function queuedEvents(): Promise<QueuedEvent[]> {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}
export async function enqueue(event: QueuedEvent) {
  const items = await queuedEvents();
  if (!items.some((x) => x.body.event_id === event.body.event_id)) items.push(event);
  window.sessionStorage.setItem(KEY, JSON.stringify(items));
}
export async function removeQueued(id: string) {
  window.sessionStorage.setItem(
    KEY,
    JSON.stringify((await queuedEvents()).filter((x) => x.body.event_id !== id)),
  );
}
export async function clearQueue(session: string) {
  window.sessionStorage.setItem(
    KEY,
    JSON.stringify((await queuedEvents()).filter((x) => x.session_id !== session)),
  );
}
