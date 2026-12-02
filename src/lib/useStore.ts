import { useCallback, useState } from 'react';
import { KEYS, load, save } from './storage';
import type { TypeId } from '../types';

function usePersisted<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => load(key, fallback));
  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const v = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        save(key, v);
        return v;
      });
    },
    [key],
  );
  return [value, update] as const;
}

export function useBookmarks() {
  const [list, setList] = usePersisted<string[]>(KEYS.bookmarks, []);
  const toggle = useCallback(
    (id: string) => setList((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev])),
    [setList],
  );
  return { bookmarks: list, toggleBookmark: toggle };
}

export function useRecent() {
  const [list, setList] = usePersisted<string[]>(KEYS.recent, []);
  const push = useCallback((id: string) => setList((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 5)), [setList]);
  return { recent: list, pushRecent: push };
}

export function useUnlocked() {
  const [list, setList] = usePersisted<string[]>(KEYS.unlocked, []);
  const unlock = useCallback((id: string) => setList((prev) => (prev.includes(id) ? prev : [...prev, id])), [setList]);
  return { unlocked: list, unlock };
}

/** 빈칸 값. 같은 key(예: 이름)는 다른 대본에서도 다시 채워져요. */
export function useFills() {
  const [fills, setFills] = usePersisted<Record<string, string>>(KEYS.fills, {});
  const setFill = useCallback((key: string, value: string) => setFills((prev) => ({ ...prev, [key]: value })), [setFills]);
  return { fills, setFill };
}

export function useTestResult() {
  return usePersisted<TypeId | null>(KEYS.testResult, null);
}
