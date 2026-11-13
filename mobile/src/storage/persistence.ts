import type { Persistence } from './types';

let opening: Promise<IDBDatabase> | undefined;
function database() {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('ba-client-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('records');
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('다른 창을 닫고 저장소를 다시 열어주세요.'));
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close();
          opening = undefined;
        };
        resolve(request.result);
      };
    }).catch((error) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}

async function transaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('records', mode);
    const request = operation(tx.objectStore('records'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('로컬 저장이 중단됐어요.'));
  });
}

export const persistence: Persistence = {
  async read<T>(key: string) {
    const value = await transaction('readonly', (store) => store.get(key));
    return value === undefined ? null : (JSON.parse(value as string) as T);
  },
  async write(key, value) {
    await transaction('readwrite', (store) => store.put(JSON.stringify(value), key));
  },
  async remove(key) {
    await transaction('readwrite', (store) => store.delete(key));
  },
};
