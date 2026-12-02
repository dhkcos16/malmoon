/**
 * 기기 저장(localStorage). SDK 3.1 이상에서 앱인토스 웹뷰의 localStorage가 유지돼요.
 * 사생활 보호 모드 등에서 실패해도 앱이 멈추지 않도록 모두 try/catch로 감싸요.
 */
const PREFIX = 'malmoon:';

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // 저장이 안 돼도 화면 동작에는 영향이 없어요.
  }
}

export const KEYS = {
  bookmarks: 'bookmarks',
  recent: 'recent',
  unlocked: 'unlocked',
  fills: 'fills',
  testResult: 'testResult',
} as const;
