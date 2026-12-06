import { describe, expect, it } from 'vitest';
import { scenarios } from '../src/lib/data';
import {
  DAILY_ORDER,
  STARTER_IDS,
  TOTAL_SITUATIONS,
  applyDaily,
  initialState,
  isOpen,
  nextDailyId,
  openNow,
  openedCount,
} from '../src/lib/situations';

describe('매일 상황 열기', () => {
  it('기본 5개와 출석 순서가 정적 대본 30종을 빠짐없이 한 번씩 담는다', () => {
    const all = [...STARTER_IDS, ...DAILY_ORDER];
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual(scenarios.map((s) => s.id).sort());
    expect(TOTAL_SITUATIONS).toBe(30);
  });

  it('처음엔 기본 5개만 열리고, 첫날은 출석으로 더 열리지 않는다', () => {
    const s = initialState('2026-12-06', []);
    expect(openedCount(s)).toBe(5);
    expect(isOpen(s, 'restaurant-reserve')).toBe(true);
    expect(isOpen(s, DAILY_ORDER[0])).toBe(false);
    expect(applyDaily(s, '2026-12-06').event).toBeNull();
  });

  it('기존 사용자가 이미 쓴 상황은 잠그지 않는다', () => {
    const s = initialState('2026-12-06', ['rent-delay', 'tax-question', 'ai-123', 'restaurant-reserve']);
    expect(isOpen(s, 'rent-delay')).toBe(true);
    expect(isOpen(s, 'tax-question')).toBe(true);
    expect(openedCount(s)).toBe(7);
  });

  it('AI 대본이나 모르는 id는 늘 열려 있다', () => {
    const s = initialState('2026-12-06', []);
    expect(isOpen(s, 'ai-abc')).toBe(true);
  });

  it('날짜가 바뀌면 다음 상황 1개를 열고, 며칠 쉬어도 1개만 연다', () => {
    const s = initialState('2026-12-06', []);
    const d1 = applyDaily(s, '2026-12-07');
    expect(d1.event).toEqual({ id: DAILY_ORDER[0], via: 'daily' });
    expect(d1.state.today).toEqual({ day: '2026-12-07', id: DAILY_ORDER[0] });
    expect(applyDaily(d1.state, '2026-12-07').event).toBeNull();
    const d2 = applyDaily(d1.state, '2026-12-20');
    expect(openedCount(d2.state)).toBe(7);
  });

  it('광고로 연 상황은 출석 순서에서 건너뛴다', () => {
    const s = openNow(initialState('2026-12-06', []), DAILY_ORDER[0]);
    expect(isOpen(s, DAILY_ORDER[0])).toBe(true);
    expect(nextDailyId(s)).toBe(DAILY_ORDER[1]);
    expect(applyDaily(s, '2026-12-07').event?.id).toBe(DAILY_ORDER[1]);
  });

  it('다 열면 더 열 게 없다', () => {
    let s = initialState('2026-12-06', [...DAILY_ORDER]);
    expect(nextDailyId(s)).toBeNull();
    const r = applyDaily(s, '2026-12-07');
    expect(r.event).toBeNull();
    s = r.state;
    expect(s.lastDay).toBe('2026-12-07');
  });
});
