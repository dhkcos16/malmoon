import { useCallback, useRef, useState } from 'react';
import { KEYS, load, save } from './storage';
import type { TypeId } from '../types';

function usePersisted<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => load(key, fallback));
  const current = useRef(value);
  // 바로 저장해요. setState 업데이터 안에서 저장하면, 저장 직후 화면을 떠날 때(예: 테스트 → 결과 화면)
  // 컴포넌트가 다시 그려지지 않아 저장이 빠질 수 있어요.
  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      const v = typeof next === 'function' ? (next as (p: T) => T)(current.current) : next;
      current.current = v;
      save(key, v);
      setValue(v);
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
