import { describe, expect, it } from 'vitest';
import { applyGrant, applyTestReward, seoulDay } from '../src/lib/tickets';

describe('seoulDay', () => {
  it('UTC 15:00가 지나면 한국 날짜가 다음 날로 바뀐다', () => {
    expect(seoulDay(Date.UTC(2026, 11, 4, 14, 59))).toBe('2026-12-04');
    expect(seoulDay(Date.UTC(2026, 11, 4, 15, 0))).toBe('2026-12-05');
  });
});

describe('applyGrant', () => {
  it('처음에는 3장을 주고, 같은 날 다시 들어오면 주지 않는다', () => {
    const first = applyGrant({ count: 0, lastGrant: '', testRewarded: false }, '2026-12-04');
    expect(first.grant).toEqual({ kind: 'welcome', amount: 3 });
    expect(first.state).toEqual({ count: 3, lastGrant: '2026-12-04', testRewarded: false });
    const again = applyGrant(first.state, '2026-12-04');
    expect(again.grant).toBeNull();
    expect(again.state.count).toBe(3);
  });

  it('날짜가 바뀌면 1장을 더 주고 남은 티켓은 그대로 둔다', () => {
    const next = applyGrant({ count: 1, lastGrant: '2026-12-04', testRewarded: true }, '2026-12-05');
    expect(next.grant).toEqual({ kind: 'daily', amount: 1 });
    expect(next.state).toEqual({ count: 2, lastGrant: '2026-12-05', testRewarded: true });
  });

  it('며칠 쉬었다 와도 하루 1장만 준다', () => {
    const next = applyGrant({ count: 0, lastGrant: '2026-11-20', testRewarded: false }, '2026-12-05');
    expect(next.state.count).toBe(1);
  });
});

describe('applyTestReward', () => {
  it('전투력 테스트 보상은 처음 한 번만 1장 준다', () => {
    const first = applyTestReward({ count: 2, lastGrant: '2026-12-04', testRewarded: false });
    expect(first.grant).toEqual({ kind: 'test', amount: 1 });
    expect(first.state).toEqual({ count: 3, lastGrant: '2026-12-04', testRewarded: true });
    const again = applyTestReward(first.state);
    expect(again.grant).toBeNull();
    expect(again.state.count).toBe(3);
  });
});
