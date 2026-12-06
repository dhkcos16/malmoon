import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  applyDaily,
  isOpen as isOpenIn,
  loadSituations,
  nextDailyId,
  openNow,
  openedCount,
  saveSituations,
  type SituationState,
} from '../lib/situations';
import { seoulDay } from '../lib/tickets';
import { logEvent } from '../lib/toss';

interface SituationCtx {
  isOpen: (id: string) => boolean;
  /** 광고를 보고 바로 열어요 */
  open: (id: string, via: 'rewarded' | 'free') => void;
  /** 다음 출석 때 열릴 상황 */
  nextId: string | null;
  /** 오늘 출석으로 열린 상황(오늘이 아니면 null) */
  todayId: string | null;
  openedCount: number;
}

const Ctx = createContext<SituationCtx>({
  isOpen: () => true,
  open: () => undefined,
  nextId: null,
  todayId: null,
  openedCount: 0,
});

export function useSituations() {
  return useContext(Ctx);
}

/**
 * 앱을 열 때와 다시 앞으로 가져올 때 오늘 열 상황이 있는지 확인해요.
 * 앱인토스 검수 기준(진입 직후 팝업 금지)에 맞춰 팝업 없이 홈 화면 카드로만 알려요.
 */
export function SituationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SituationState>(() => {
    const { state, fresh } = loadSituations(seoulDay());
    if (fresh) saveSituations(state);
    return state;
  });

  const check = useCallback(() => {
    const today = seoulDay();
    const cur = loadSituations(today).state;
    const { state: next, event } = applyDaily(cur, today);
    if (next === cur) return;
    saveSituations(next);
    setState(next);
    if (event) logEvent('situation_unlock', { scenario_id: event.id, via: 'daily', opened: openedCount(next) });
  }, []);

  useEffect(() => {
    check();
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [check]);

  const open = useCallback((id: string, via: 'rewarded' | 'free') => {
    const cur = loadSituations(seoulDay()).state;
    const next = openNow(cur, id);
    if (next === cur) return;
    saveSituations(next);
    setState(next);
    logEvent('situation_unlock', { scenario_id: id, via, opened: openedCount(next) });
  }, []);

  const isOpen = useCallback((id: string) => isOpenIn(state, id), [state]);
  const todayId = state.today && state.today.day === seoulDay() ? state.today.id : null;

  return (
    <Ctx.Provider value={{ isOpen, open, nextId: nextDailyId(state), todayId, openedCount: openedCount(state) }}>
      {children}
    </Ctx.Provider>
  );
}
