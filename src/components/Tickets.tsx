import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { applyGrant, applyTestReward, loadTickets, saveTickets, seoulDay, type Grant, type TicketState } from '../lib/tickets';
import { logEvent } from '../lib/toss';
import { sfx } from '../lib/voice';

interface TicketCtx {
  tickets: number;
  /** 티켓 1장을 써요. 없으면 false */
  spendTicket: () => boolean;
  /** 전투력 테스트를 끝냈을 때 불러요. 처음 한 번만 1장을 줘요 */
  rewardTest: () => void;
}

const Ctx = createContext<TicketCtx>({ tickets: 0, spendTicket: () => false, rewardTest: () => undefined });

export function useTickets() {
  return useContext(Ctx);
}

/**
 * 앱을 열 때와 다시 앞으로 가져올 때(다음 날 이어서 쓰는 경우) 오늘 받을 티켓을 확인해요.
 * 받을 티켓이 있으면 증정 팝업을 띄워요.
 */
export function TicketProvider({ children }: { children: ReactNode }) {
  const [tickets, setTickets] = useState(() => loadTickets().count);
  // 같은 순간에 두 가지를 받으면(예: 출석 + 테스트) 팝업을 차례로 보여 줘요.
  const [gifts, setGifts] = useState<(Grant & { id: number })[]>([]);
  const nextId = useRef(0);
  const gift = gifts[0] ?? null;

  const give = useCallback((apply: (s: TicketState) => { state: TicketState; grant: Grant | null }) => {
    const { state, grant } = apply(loadTickets());
    if (!grant) return;
    saveTickets(state);
    setTickets(state.count);
    setGifts((q) => [...q, { ...grant, id: ++nextId.current }]);
    logEvent('ticket_grant', { kind: grant.kind, amount: grant.amount, total: state.count });
  }, []);

  const check = useCallback(() => give((s) => applyGrant(s, seoulDay())), [give]);
  const rewardTest = useCallback(() => give(applyTestReward), [give]);

  useEffect(() => {
    check();
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [check]);

  const spendTicket = useCallback(() => {
    const s = loadTickets();
    if (s.count <= 0) return false;
    const next = { ...s, count: s.count - 1 };
    saveTickets(next);
    setTickets(next.count);
    return true;
  }, []);

  return (
    <Ctx.Provider value={{ tickets, spendTicket, rewardTest }}>
      {children}
      {gift && <TicketGift key={gift.id} grant={gift} total={tickets} onClose={() => setGifts((q) => q.slice(1))} />}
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
              <span className="gift__box-emoji">🎁</span>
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
