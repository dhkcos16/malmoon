/**
 * 무료 티켓. 광고 없이 예상 질문·모의통화(그리고 AI 맞춤 대본)를 열 때 1장씩 써요.
 * - 처음 실행하면 1장
 * - 그 뒤로 날짜(한국 시간)가 바뀐 뒤 처음 들어올 때마다 1장
 * - 통화 전투력 테스트를 처음 끝내면 1장(다시 해도 한 번만)
 * 로그인이 없어서 기기(localStorage)에만 저장해요. 앱을 지우면 처음부터 다시 받아요.
 */
import { load, save } from './storage';

export const WELCOME_TICKETS = 1;
export const DAILY_TICKETS = 1;
export const TEST_TICKETS = 1;

const KEY = 'tickets';

export interface TicketState {
  count: number;
  /** 마지막으로 티켓을 받은 날(한국 시간 YYYY-MM-DD). 빈 문자열이면 아직 한 번도 안 받음 */
  lastGrant: string;
  /** 전투력 테스트 보상을 받았는지 */
  testRewarded: boolean;
}

export interface Grant {
  kind: 'welcome' | 'daily' | 'test';
  amount: number;
}

/** 한국 시간(UTC+9, 서머타임 없음) 기준 날짜. 기기 시간대와 상관없이 같은 날 자정에 바뀌어요. */
export function seoulDay(now: number = Date.now()): string {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 오늘 받을 티켓이 있으면 지급한 상태와 지급 내역을 돌려줘요. 첫날은 환영 티켓 1장만 받아요(출석 1장은 다음 날부터). */
export function applyGrant(state: TicketState, today: string): { state: TicketState; grant: Grant | null } {
  if (!state.lastGrant) {
    return { state: { ...state, count: state.count + WELCOME_TICKETS, lastGrant: today }, grant: { kind: 'welcome', amount: WELCOME_TICKETS } };
  }
  if (state.lastGrant !== today) {
    return { state: { ...state, count: state.count + DAILY_TICKETS, lastGrant: today }, grant: { kind: 'daily', amount: DAILY_TICKETS } };
  }
  return { state, grant: null };
}

/** 전투력 테스트를 처음 끝냈을 때 1장. 이미 받았으면 그대로 */
export function applyTestReward(state: TicketState): { state: TicketState; grant: Grant | null } {
  if (state.testRewarded) return { state, grant: null };
  return { state: { ...state, count: state.count + TEST_TICKETS, testRewarded: true }, grant: { kind: 'test', amount: TEST_TICKETS } };
}

export function loadTickets(): TicketState {
  const s = load<Partial<TicketState> | null>(KEY, null);
  const count = typeof s?.count === 'number' && Number.isFinite(s.count) ? Math.max(0, Math.floor(s.count)) : 0;
  const lastGrant = typeof s?.lastGrant === 'string' ? s.lastGrant : '';
  return { count, lastGrant, testRewarded: s?.testRewarded === true };
}

export function saveTickets(s: TicketState) {
  save(KEY, s);
}
