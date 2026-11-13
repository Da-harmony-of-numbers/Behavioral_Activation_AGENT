import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import type { Persistence } from './types';

let opening: Promise<SQLite.SQLiteDatabase> | undefined;
function database() {
  opening ??= (async () => {
    let key = await SecureStore.getItemAsync('ba-client-key-v1');
    if (!key) {
      key = Array.from(await Crypto.getRandomBytesAsync(32), (x) =>
        x.toString(16).padStart(2, '0'),
      ).join('');
      await SecureStore.setItemAsync('ba-client-key-v1', key);
    }
    if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('저장 키를 확인해 주세요.');
    const db = await SQLite.openDatabaseAsync('ba-client-v1.db');
    try {
      const cipher = await db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
      if (!cipher?.cipher_version)
        throw new Error('암호화 저장소를 포함한 개발 빌드로 실행해 주세요.');
      await db.execAsync(`PRAGMA key = "x'${key}'";`);
      await db.execAsync(
        'PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS records(key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      );
      return db;
    } catch (error) {
      await db.closeAsync();
      throw error;
    }
  })().catch((error) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

export const persistence: Persistence = {
  async read<T>(key: string) {
    const row = await (
      await database()
    ).getFirstAsync<{ value: string }>('SELECT value FROM records WHERE key=?', key);
    return row ? (JSON.parse(row.value) as T) : null;
  },
  async write(key, value) {
    await (
      await database()
    ).runAsync(
      'INSERT INTO records(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
      key,
      JSON.stringify(value),
    );
  },
  async remove(key) {
    await (await database()).runAsync('DELETE FROM records WHERE key=?', key);
  },
};
