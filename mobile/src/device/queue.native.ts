import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import type { Schema } from '../api/client';

export type QueuedEvent = { session_id: string; body: Schema['EventRequest'] };
let opening: Promise<SQLite.SQLiteDatabase> | undefined;
async function database() {
  opening ??= (async () => {
    let key = await SecureStore.getItemAsync('ba-offline-key');
    if (!key) {
      key = Array.from(await Crypto.getRandomBytesAsync(32), (x) =>
        x.toString(16).padStart(2, '0'),
      ).join('');
      await SecureStore.setItemAsync('ba-offline-key', key);
    }
    if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('로컬 저장 키를 확인해 주세요.');
    const db = await SQLite.openDatabaseAsync('ba-events.db');
    await db.execAsync(`PRAGMA key = "x'${key}'";`);
    await db.execAsync(
      'CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, session_id TEXT NOT NULL, body TEXT NOT NULL)',
    );
    return db;
  })();
  return opening;
}
export async function queuedEvents(): Promise<QueuedEvent[]> {
  const rows = await (
    await database()
  ).getAllAsync<{ session_id: string; body: string }>(
    'SELECT session_id,body FROM events ORDER BY rowid',
  );
  return rows.map((x) => ({ session_id: x.session_id, body: JSON.parse(x.body) }));
}
export async function enqueue(event: QueuedEvent) {
  await (
    await database()
  ).runAsync(
    'INSERT OR IGNORE INTO events VALUES(?,?,?)',
    event.body.event_id,
    event.session_id,
    JSON.stringify(event.body),
  );
}
export async function removeQueued(id: string) {
  await (await database()).runAsync('DELETE FROM events WHERE id=?', id);
}
export async function clearQueue(session: string) {
  await (await database()).runAsync('DELETE FROM events WHERE session_id=?', session);
}
