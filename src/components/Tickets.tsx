import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { applyGrant, applyTestReward, loadTickets, saveTickets, seoulDay, type Grant, type TicketState } from '../lib/tickets';
import { load, save } from '../lib/storage';
import { haptic, logEvent } from '../lib/toss';
import { sfx } from '../lib/voice';
import { Emoji } from './Emoji';

interface TicketCtx {
  tickets: number;
  /** 티켓 1장을 써요. 없으면 false */
  spendTicket: () => boolean;
  /** 전투력 테스트를 끝냈을 때 불러요. 처음 한 번만 1장을 줘요 */
  rewardTest: () => void;
  /** 아직 열어 보지 않은 선물 수(티켓은 이미 들어와 있어요) */
  pendingGifts: number;
  /** 홈 배지를 눌렀을 때 선물 팝업을 열어요 */
  openGifts: () => void;
}

const Ctx = createContext<TicketCtx>({
  tickets: 0,
  spendTicket: () => false,
  rewardTest: () => undefined,
  pendingGifts: 0,
  openGifts: () => undefined,
});

const GIFTS_KEY = 'ticketGifts';
const loadGifts = (): Grant[] => {
  const g = load<Grant[]>(GIFTS_KEY, []);
  return Array.isArray(g) ? g.filter((x) => x && typeof x.amount === 'number' && typeof x.kind === 'string') : [];
};

export function useTickets() {
  return useContext(Ctx);
}

/**
 * 앱을 열 때와 다시 앞으로 가져올 때(다음 날 이어서 쓰는 경우) 오늘 받을 티켓을 확인해요.
 * 앱인토스 검수 기준(진입 직후 바텀시트·팝업 금지) 때문에 접속·출석 티켓은 조용히 넣어 두고,
 * 홈 상단 배지가 "선물 받기"로 바뀌어요. 사용자가 배지를 눌러야 증정 팝업이 열려요.
 * 전투력 테스트 보상은 사용자가 테스트를 끝낸 직후라 바로 보여 줘요.
 */
export function TicketProvider({ children }: { children: ReactNode }) {
  const [tickets, setTickets] = useState(() => loadTickets().count);
  // 열어 보지 않은 선물은 기기에 남겨 두고 차례로 보여 줘요.
  const nextId = useRef(0);
  const withId = (g: Grant) => ({ ...g, id: ++nextId.current });
  const [gifts, setGifts] = useState<(Grant & { id: number })[]>(() => loadGifts().map(withId));
  // 'one': 테스트 보상처럼 방금 받은 선물 하나만, 'all': 배지를 눌러 쌓인 선물을 모두
  const [showing, setShowing] = useState<false | 'one' | 'all'>(false);
  const gift = showing ? (gifts[0] ?? null) : null;

  const updateGifts = useCallback((fn: (q: (Grant & { id: number })[]) => (Grant & { id: number })[]) => {
    setGifts((q) => {
      const next = fn(q);
      save(
        GIFTS_KEY,
        next.map(({ kind, amount }) => ({ kind, amount })),
      );
      return next;
    });
  }, []);

  const give = useCallback(
    (apply: (s: TicketState) => { state: TicketState; grant: Grant | null }, showNow: boolean) => {
      const { state, grant } = apply(loadTickets());
      if (!grant) return;
      saveTickets(state);
      setTickets(state.count);
      if (showNow) {
        // 사용자 행동 직후라 이 선물을 맨 앞에 두고 바로 열어요.
        updateGifts((q) => [withId(grant), ...q]);
        setShowing((v) => v || 'one');
      } else {
        updateGifts((q) => [...q, withId(grant)]);
      }
      logEvent('ticket_grant', { kind: grant.kind, amount: grant.amount, total: state.count });
    },
    [updateGifts],
  );

  const check = useCallback(() => give((s) => applyGrant(s, seoulDay()), false), [give]);
  const rewardTest = useCallback(() => give(applyTestReward, true), [give]);
  const openGifts = useCallback(() => setShowing('all'), []);
  const closeGift = useCallback(() => {
    updateGifts((q) => q.slice(1));
    setShowing((v) => (v === 'one' ? false : v));
  }, [updateGifts]);

  useEffect(() => {
    if (gifts.length === 0) setShowing(false);
  }, [gifts.length]);

  useEffect(() => {
    check();
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [check]);

  // 티켓을 쓰면 화면 위쪽에 "무료 티켓 1장 사용" 알림을 잠깐 띄우고 효과음을 내요(사용자가 누른 직후라 소리가 나요).
  const [used, setUsed] = useState<{ id: number; left: number } | null>(null);
  const usedTimer = useRef<number | undefined>(undefined);
  const spendTicket = useCallback(() => {
    const s = loadTickets();
    if (s.count <= 0) return false;
    const next = { ...s, count: s.count - 1 };
    saveTickets(next);
    setTickets(next.count);
    sfx.unlock();
    sfx.ticketUse();
    haptic('success');
    window.clearTimeout(usedTimer.current);
    setUsed({ id: Date.now(), left: next.count });
    usedTimer.current = window.setTimeout(() => setUsed(null), 2600);
    return true;
  }, []);

  return (
    <Ctx.Provider value={{ tickets, spendTicket, rewardTest, pendingGifts: gifts.length, openGifts }}>
      {children}
      {gift && <TicketGift key={gift.id} grant={gift} total={tickets} onClose={closeGift} />}
      {used && (
        <div key={used.id} className="ticket-used" role="status" aria-live="polite">
          <span className="ticket-used__icon" aria-hidden>
            <TicketIcon size={34} />
            <span className="ticket-used__minus">-1</span>
          </span>
          <span className="ticket-used__body">
            <span className="ticket-used__title">무료 티켓 1장 사용</span>
            <span className="ticket-used__sub">{used.left > 0 ? `남은 티켓 ${used.left}장` : '티켓을 다 썼어요 · 내일 1장 더 드려요'}</span>
          </span>
        </div>
      )}
    </Ctx.Provider>
  );
}

/** 작은 티켓 그림. 팝업과 버튼에서 같이 써요. */
export function TicketIcon({ size = 20 }: { size?: number }) {
  return (
    <svg className="ticket-icon" viewBox="0 0 32 22" width={size} height={(size * 22) / 32} aria-hidden>
      <path
        d="M3 1h26a2 2 0 0 1 2 2v4.2a3.8 3.8 0 0 0 0 7.6V19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2v-4.2a3.8 3.8 0 0 0 0-7.6V3a2 2 0 0 1 2-2z"
        fill="#ffb200"
      />
      <path d="M22 3.5v15" stroke="#fff" strokeWidth="1.6" strokeDasharray="2 2" />
      <path d="M11.5 6.2l1.3 2.7 3 .4-2.2 2 .6 3-2.7-1.5-2.7 1.5.6-3-2.2-2 3-.4z" fill="#fff" />
    </svg>
  );
}

/**
 * 티켓 증정 팝업.
 * 1단계: 선물 상자가 통통 튀며 "열어 보기"를 기다려요.
 * 2단계: 탭하면 상자가 터지고 티켓이 하나씩 날아들며 효과음이 나요.
 * (웹뷰는 사용자가 탭해야 소리를 낼 수 있어서 소리는 2단계부터 나요.)
 */
function TicketGift({ grant, total, onClose }: { grant: Grant; total: number; onClose: () => void }) {
  const [opened, setOpened] = useState(false);
  const copy = {
    welcome: { eyebrow: '처음 오신 걸 환영해요', title: '무료 티켓 선물이 도착했어요' },
    daily: { eyebrow: '오늘도 와 주셨네요', title: '출석 선물이 도착했어요' },
    test: { eyebrow: '전투력 테스트 완료', title: '테스트 완료 선물이 도착했어요' },
  }[grant.kind];

  const open = () => {
    sfx.unlock();
    sfx.gift(grant.amount);
    haptic('confetti');
    setOpened(true);
  };

  return (
    <div className="gift" role="dialog" aria-modal="true" aria-labelledby="gift-title">
      <div className="gift__backdrop" />
      <div className={`gift__sheet ${opened ? 'gift__sheet--opened' : ''}`}>
        {!opened ? (
          <>
            <div className="gift__box" aria-hidden>
              <span className="gift__box-glow" />
              <span className="gift__box-emoji">
                <Emoji char="🎁" size={104} />
              </span>
            </div>
            <p className="gift__eyebrow">{copy.eyebrow}</p>
            <h2 id="gift-title" className="gift__title">
              {copy.title}
            </h2>
            <button type="button" className="gift__btn gift__btn--open" onClick={open}>
              선물 열어 보기
            </button>
          </>
        ) : (
          <>
            <div className="gift__burst" aria-hidden>
              <span className="gift__rays" />
              {Array.from({ length: 18 }, (_, i) => (
                <span key={i} className="gift__confetti" style={{ '--i': i } as CSSProperties} />
              ))}
              <div className="gift__tickets">
                {Array.from({ length: grant.amount }, (_, i) => (
                  <span
                    key={i}
                    className="gift__ticket"
                    style={{ '--i': i, '--n': grant.amount } as CSSProperties}
                  >
                    <TicketIcon size={grant.amount > 1 ? 64 : 88} />
                  </span>
                ))}
              </div>
            </div>
            <p className="gift__plus" aria-hidden>
              +{grant.amount}
            </p>
            <h2 id="gift-title" className="gift__title">
              무료 티켓 {grant.amount}장을 받았어요!
            </h2>
            <p className="gift__desc">
              티켓 1장으로 광고 없이 예상 질문·모의통화를 열 수 있어요.
              <br />
              매일 들어오면 1장씩 더 드려요.
            </p>
            <p className="gift__total">
              <TicketIcon size={18} /> 지금 {total}장 있어요
            </p>
            <button type="button" className="gift__btn" onClick={onClose}>
              좋아요
            </button>
          </>
        )}
      </div>
    </div>
  );
}
