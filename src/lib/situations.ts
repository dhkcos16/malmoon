/**
 * 매일 상황 열기. 처음엔 쉬운 상황 5개만 열려 있고, 날짜(한국 시간)가 바뀐 뒤 처음 들어올 때마다 1개씩 열려요.
 * 기다리기 싫으면 잠긴 상황을 보상형 광고로 바로 열 수 있어요.
 * - 이 기능 전에 쓰던 사용자는 이미 본·저장한·예상 질문을 연 상황을 그대로 열어 둬요.
 * - 며칠 쉬었다 와도 하루 1개만 열려요(티켓 출석과 같은 규칙).
 * - AI 맞춤 대본은 잠그지 않아요(정적 대본 30종만).
 * 로그인이 없어서 기기(localStorage)에만 저장해요.
 */
import { load, save, KEYS } from './storage';

/** 처음부터 열려 있는 쉬운 상황(카테고리마다 하나씩) */
export const STARTER_IDS = [
  'restaurant-reserve',
  'order-cancel',
  'late-notice',
  'sales-call-decline',
  'community-center',
] as const;

/** 출석할 때마다 이 순서대로 하나씩 열려요. 카테고리를 섞고 쉬운 것부터. */
export const DAILY_ORDER = [
  'hair-reserve',
  'refund-request',
  'repair-request',
  'invite-decline',
  'sick-leave',
  'lost-item',
  'hospital-reserve',
  'reservation-cancel',
  'noise-report',
  'plan-postpone',
  'leave-request',
  'health-center',
  'stay-reserve',
  'exchange-request',
  'move-out',
  'favor-decline',
  'client-call',
  'utility-bill',
  'hospital-change',
  'subscription-cancel',
  'contract-renew',
  'plan-upsell-decline',
  'interview-reschedule',
  'tax-question',
  'rent-delay',
] as const;

const LOCKABLE = new Set<string>([...STARTER_IDS, ...DAILY_ORDER]);

const KEY = 'situations';

export interface SituationState {
  /** 열린 상황 id */
  opened: string[];
  /** 마지막으로 출석 처리한 날(한국 시간 YYYY-MM-DD). 빈 문자열이면 아직 처음 */
  lastDay: string;
  /** 오늘 출석으로 새로 열린 상황(홈 '오늘 열린 상황' 카드) */
  today: { day: string; id: string } | null;
}

export interface OpenEvent {
  id: string;
  via: 'daily';
}

/** 잠금 대상인 정적 대본인지. AI 대본이나 모르는 id는 늘 열려 있어요. */
export function isLockable(id: string): boolean {
  return LOCKABLE.has(id);
}

export function isOpen(state: SituationState, id: string): boolean {
  return !isLockable(id) || state.opened.includes(id);
}

/** 다음 출석 때 열릴 상황. 다 열렸으면 null */
export function nextDailyId(state: SituationState): string | null {
  return DAILY_ORDER.find((id) => !state.opened.includes(id)) ?? null;
}

export function openedCount(state: SituationState): number {
  return state.opened.filter(isLockable).length;
}

export const TOTAL_SITUATIONS = LOCKABLE.size;

/**
 * 처음 이 기능을 만난 사용자. 기존에 쓰던 기록(본·저장한·예상 질문을 연 상황)은 잠그지 않아요.
 * 첫날은 기본 5개 + 기존 기록만, 출석 1개는 다음 날부터예요.
 */
export function initialState(today: string, used: string[]): SituationState {
  const opened = [...STARTER_IDS] as string[];
  for (const id of used) if (isLockable(id) && !opened.includes(id)) opened.push(id);
  return { opened, lastDay: today, today: null };
}

/** 날짜가 바뀐 뒤 처음 들어오면 다음 상황 1개를 열어요. */
export function applyDaily(state: SituationState, today: string): { state: SituationState; event: OpenEvent | null } {
  if (state.lastDay === today) return { state, event: null };
  const id = nextDailyId(state);
  if (!id) return { state: { ...state, lastDay: today }, event: null };
  return {
    state: { opened: [...state.opened, id], lastDay: today, today: { day: today, id } },
    event: { id, via: 'daily' },
  };
}

/** 광고를 보고(또는 광고를 못 띄워서) 바로 열어요. */
export function openNow(state: SituationState, id: string): SituationState {
  if (isOpen(state, id)) return state;
  return { ...state, opened: [...state.opened, id] };
}

/** 이 기능 전부터 기기에 남아 있던 사용 기록 */
function legacyUsed(): string[] {
  const lists = [KEYS.recent, KEYS.bookmarks, KEYS.unlocked].map((k) => load<unknown>(k, []));
  return lists.flatMap((l) => (Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []));
}

export function loadSituations(today: string): { state: SituationState; fresh: boolean } {
  const s = load<Partial<SituationState> | null>(KEY, null);
  if (!s || !Array.isArray(s.opened) || typeof s.lastDay !== 'string') {
    return { state: initialState(today, legacyUsed()), fresh: true };
  }
  const t = s.today;
  return {
    state: {
      opened: s.opened.filter((x): x is string => typeof x === 'string'),
      lastDay: s.lastDay,
      today: t && typeof t.day === 'string' && typeof t.id === 'string' ? t : null,
    },
    fresh: false,
  };
}

export function saveSituations(s: SituationState) {
  save(KEY, s);
}
