import { useCallback, useEffect, useRef, useState } from 'react';
import { persistence } from '../storage/persistence';

/** Small form drafts share the encrypted/native or browser persistence adapter. */
export function usePersistentDraft<T extends object>(key: string | null, initial: T) {
  const initialRef = useRef(initial);
  useEffect(() => {
    initialRef.current = initial;
  }, [initial]);
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const [draft, setDraft] = useState(initial);
  const draftRef = useRef(initial);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!key) return;
    void persistence
      .read<T>(key)
      .then((saved) => {
        if (cancelled) return;
        draftRef.current = { ...initialRef.current, ...saved };
        setDraft(draftRef.current);
        setLoadedKey(key);
      })
      .catch(() => {
        if (!cancelled) setError('입력한 내용을 불러오지 못했어요. 연결 상태를 확인해 주세요.');
      });
    return () => {
      cancelled = true;
    };
  }, [key]);
  const update = useCallback(
    (patch: Partial<T>) => {
      if (!key || loadedKey !== key) return;
      const next = { ...draftRef.current, ...patch };
      draftRef.current = next;
      setDraft(next);
      writes.current = writes.current.catch(() => {}).then(() => persistence.write(key, next));
      void writes.current
        .then(() => setError(null))
        .catch(() => {
          setError('입력 내용을 보관하지 못했어요. 화면을 닫기 전에 다시 확인해 주세요.');
        });
    },
    [key, loadedKey],
  );
  const clear = async () => {
    await writes.current.catch(() => {});
    try {
      if (key) await persistence.remove(key);
    } catch {
      setError('입력 초안을 정리하지 못했어요. 저장된 설정은 유지돼요.');
    }
  };
  return { draft, update, clear, ready: !!key && loadedKey === key, error };
}
