import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@toss/tds-mobile';
import { categoryOf, getScenario } from '../lib/data';
import { goBack, navigate } from '../lib/router';
import { callVariants } from '../lib/callFlow';
import type { AiScenario } from '../lib/ai';
import { fillTemplate, segmentTemplate } from '../lib/template';
import { RewardedAd, copyText, haptic, logEvent } from '../lib/toss';
import { sfx } from '../lib/voice';
import { useBookmarks, useFills, useRecent, useUnlocked } from '../lib/useStore';
import { ScriptText } from '../components/ScriptText';
import { useToast } from '../components/Toast';
import { TicketIcon, useTickets } from '../components/Tickets';
import { Emoji } from '../components/Emoji';
import { useSituations } from '../components/Situations';

type Tab = 'call' | 'sms';
type SmsTone = 'polite' | 'short';

const LINE_LABELS = ['첫인사', '용건', '마무리'] as const;

export function ScriptPage({ id, read }: { id: string; read: boolean }) {
  const scenario = getScenario(id);
  const toast = useToast();
  const { fills, setFill } = useFills();
  const { bookmarks, toggleBookmark } = useBookmarks();
  const { pushRecent } = useRecent();
  const { unlocked, unlock } = useUnlocked();
  const { tickets, spendTicket } = useTickets();
  const situations = useSituations();
  const isOpen = scenario ? situations.isOpen(scenario.id) : true;
  const [tab, setTab] = useState<Tab>('call');
  const [tone, setTone] = useState<SmsTone>('polite');
  const [unlocking, setUnlocking] = useState(false);
  // 방금 연 경우 예상 질문이 하나씩 펼쳐지는 애니메이션을 보여 줘요.
  const [revealed, setRevealed] = useState(false);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const adRef = useRef<RewardedAd | null>(null);

  useEffect(() => {
    if (!scenario) return;
    if (!isOpen) {
      logEvent('situation_locked_view', { scenario_id: scenario.id, is_next: scenario.id === situations.nextId });
      return;
    }
    pushRecent(scenario.id);
    logEvent('scenario_open', { scenario_id: scenario.id, category: scenario.category });
  }, [scenario?.id, isOpen]);

  // 보상형 광고는 화면 진입 시 미리 불러와요.
  useEffect(() => {
    const ad = new RewardedAd();
    adRef.current = ad;
    ad.preload();
    return () => ad.dispose();
  }, []);

  const labels = useMemo(
    () => Object.fromEntries((scenario?.blanks ?? []).map((b) => [b.key, b.label])),
    [scenario],
  );

  if (!scenario) {
    return (
      <main className="page">
        <p className="empty">대본을 찾을 수 없어요.</p>
        <Button display="block" onClick={() => navigate('/', { replace: true })}>
          처음으로
        </Button>
      </main>
    );
  }

  const lines = [scenario.script.greeting, scenario.script.purpose, scenario.script.closing];

  /* ---------- 잠긴 상황: 매일 하나씩 열리고, 광고로 바로 열 수 있어요 ---------- */
  if (!isOpen) {
    const isNext = scenario.id === situations.nextId;
    const onOpenNow = async () => {
      if (unlocking) return;
      setUnlocking(true);
      const result = (await adRef.current?.show()) ?? 'free';
      setUnlocking(false);
      if (result === 'skipped') {
        toast('광고를 끝까지 보면 상황이 열려요');
        return;
      }
      situations.open(scenario.id, result);
      haptic('success');
      window.scrollTo({ top: 0 });
      toast(result === 'free' ? '이번엔 광고 없이 열어 드렸어요' : '새 상황이 열렸어요');
    };
    return (
      <main className="page">
        <header className="script-head">
          <span className="script-head__emoji" aria-hidden>
            <Emoji char={scenario.emoji} size={34} fallback={categoryOf(scenario.category)?.emoji} />
          </span>
          <div className="script-head__body">
            <p className="script-head__cat">{categoryOf(scenario.category)?.label}</p>
            <h1 className="script-head__title">{scenario.title}</h1>
          </div>
        </header>
        <p className="locked__situation">{scenario.situation}</p>

        <ol className="lines lines--locked" aria-hidden>
          {lines.slice(0, 2).map((l, i) => (
            <li key={i} className="line">
              <span className="line__num">{i + 1}</span>
              <div className="line__body">
                <span className="line__label">{LINE_LABELS[i]}</span>
                <p className="line__text">{fillTemplate(l, {}, labels)}</p>
              </div>
            </li>
          ))}
        </ol>

        <section className="card locked">
          <span className="locked__icon" aria-hidden>
            <Emoji char="🔒" size={64} />
          </span>
          <h2 className="locked__title">{isNext ? '내일 열리는 상황이에요' : '아직 잠긴 상황이에요'}</h2>
          <p className="locked__desc">
            {isNext ? '내일 다시 들어오면 자동으로 열려요.' : '매일 들어올 때마다 상황이 하나씩 열려요.'}
            <br />
            기다리기 싫다면 지금 바로 열 수 있어요.
          </p>
          <button
            type="button"
            className={`ad-cta ${unlocking ? 'ad-cta--loading' : ''}`}
            onClick={onOpenNow}
            disabled={unlocking}
            aria-busy={unlocking}
          >
            <span className="ad-cta__icon" aria-hidden>
              <svg viewBox="0 0 24 24" width="12" height="12">
                <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" />
              </svg>
            </span>
            <span className="ad-cta__label">{unlocking ? '광고 불러오는 중…' : '광고 보고 지금 열기'}</span>
            <span className="ad-cta__shine" aria-hidden />
          </button>
          <button type="button" className="text-btn locked__back" onClick={() => (window.history.length > 1 ? goBack() : navigate('/', { replace: true }))}>
            열린 상황 보러 가기
          </button>
        </section>
      </main>
    );
  }
  const isUnlocked = unlocked.includes(scenario.id);
  const aiInput = 'ai' in scenario ? (scenario as AiScenario).input : null;
  // 모의통화 음성은 정적 대본 30종에만 있어요(AI 대본은 대본·예상 질문만).
  const hasCall = callVariants(scenario.id).length > 0;
  const isSaved = bookmarks.includes(scenario.id);
  const emptyCount = scenario.blanks.filter((b) => !(fills[b.key] ?? '').trim()).length;
  const fullScript = lines.map((l) => fillTemplate(l, fills, labels)).join('\n');
  const smsText = fillTemplate(scenario.sms[tone], fills, labels);

  const focusBlank = (key: string) => {
    const el = inputRefs.current[key];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus({ preventScroll: true });
    }
  };

  const onCopyScript = async () => {
    const ok = await copyText(fullScript);
    toast(ok ? '대본을 복사했어요' : '복사하지 못했어요. 길게 눌러 복사해 주세요');
    if (ok) logEvent('script_complete', { scenario_id: scenario.id, method: 'copy', empty_blanks: emptyCount });
  };

  const onReadMode = () => {
    logEvent('script_complete', { scenario_id: scenario.id, method: 'read_mode', empty_blanks: emptyCount });
    navigate(`/s/${scenario.id}/read`);
  };

  const onCopySms = async () => {
    const ok = await copyText(smsText);
    toast(ok ? '문자를 복사했어요. 메시지 앱에 붙여 넣으세요' : '복사하지 못했어요');
    if (ok) logEvent('sms_copy', { scenario_id: scenario.id, tone });
  };

  const onUnlock = async () => {
    if (unlocking) return;
    setUnlocking(true);
    const result = (await adRef.current?.show()) ?? 'free';
    setUnlocking(false);
    if (result === 'skipped') {
      toast('광고를 끝까지 보면 예상 질문이 열려요');
      return;
    }
    unlock(scenario.id);
    setRevealed(true);
    logEvent('rehearsal_unlock', { scenario_id: scenario.id, via: result });
    toast(result === 'free' ? '이번엔 광고 없이 열어 드렸어요' : '예상 질문과 모의통화가 열렸어요');
  };

  const onTicketUnlock = () => {
    if (!spendTicket()) {
      toast('티켓을 다 썼어요. 광고를 보고 열 수 있어요');
      return;
    }
    unlock(scenario.id);
    setRevealed(true);
    logEvent('rehearsal_unlock', { scenario_id: scenario.id, via: 'ticket', tickets_left: tickets - 1 });
  };

  /* ---------- 읽기 모드: 통화하면서 보는 큰 글씨 ---------- */
  if (read) {
    return (
      <main className="page page--read">
        <p className="read__hint">{scenario.title} · 통화하면서 보세요</p>
        <ol className="read__lines">
          {lines.map((l, i) => (
            <li key={i} className="read__line">
              <span className="read__label">
                {i + 1}. {LINE_LABELS[i]}
              </span>
              <span className="read__text">
                <ScriptText segments={segmentTemplate(l, fills, labels)} />
              </span>
            </li>
          ))}
        </ol>
        {isUnlocked && (
          <section className="read__rebuttals">
            <h2 className="read__label">이렇게 물으면</h2>
            {scenario.rebuttals.map((r, i) => (
              <div key={i} className="read__qa">
                <p className="read__q">“{fillTemplate(r.q, fills, labels)}”</p>
                <p className="read__a">→ {fillTemplate(r.a, fills, labels)}</p>
              </div>
            ))}
          </section>
        )}
      </main>
    );
  }

  /* ---------- 대본 화면 ---------- */
  return (
    <main className="page page--with-cta">
      <header className="script-head">
        <span className="script-head__emoji" aria-hidden>
          <Emoji char={scenario.emoji} size={34} fallback={categoryOf(scenario.category)?.emoji} />
        </span>
        <div className="script-head__body">
          <p className="script-head__cat">
            {categoryOf(scenario.category)?.label}
            {aiInput !== null && <span className="ai-badge">AI가 만든 대본</span>}
          </p>
          <h1 className="script-head__title">{scenario.title}</h1>
        </div>
        <button
          type="button"
          className={`save-btn ${isSaved ? 'save-btn--on' : ''}`}
          aria-pressed={isSaved}
          aria-label={isSaved ? '저장 취소' : '대본 저장'}
          onClick={() => {
            toggleBookmark(scenario.id);
            toast(isSaved ? '저장을 취소했어요' : '저장했어요. 홈에서 바로 찾을 수 있어요');
          }}
        >
          {isSaved ? '★' : '☆'}
        </button>
      </header>

      {aiInput !== null && <p className="ai-origin">내가 적은 상황: {aiInput}</p>}

      <div className="segment" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'call'}
          className={`segment__item ${tab === 'call' ? 'segment__item--on' : ''}`}
          onClick={() => setTab('call')}
        >
          3줄 대본
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sms'}
          className={`segment__item ${tab === 'sms' ? 'segment__item--on' : ''}`}
          onClick={() => setTab('sms')}
        >
          문자로 보내기
        </button>
      </div>

      {scenario.blanks.length > 0 && (
        <section className="card">
          <h2 className="card__title">
            빈칸 채우기
            {emptyCount > 0 && <span className="card__badge">{emptyCount}개 남음</span>}
          </h2>
          <div className="fields">
            {scenario.blanks.map((b) => (
              <label key={b.key} className="field">
                <span className="field__label">{b.label}</span>
                <input
                  ref={(el) => {
                    inputRefs.current[b.key] = el;
                  }}
                  className="field__input"
                  value={fills[b.key] ?? ''}
                  placeholder={`예) ${b.placeholder}`}
                  onChange={(e) => setFill(b.key, e.target.value)}
                  enterKeyHint="next"
                />
              </label>
            ))}
          </div>
        </section>
      )}

      {tab === 'call' ? (
        <>
          <ol className="lines">
            {lines.map((l, i) => (
              <li key={i} className="line">
                <span className="line__num">{i + 1}</span>
                <div className="line__body">
                  <span className="line__label">{LINE_LABELS[i]}</span>
                  <p className="line__text">
                    <ScriptText segments={segmentTemplate(l, fills, labels)} onBlankTap={focusBlank} />
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <div className="inline-actions">
            <Button size="medium" variant="weak" display="block" onClick={onCopyScript}>
              대본 복사하기
            </Button>
          </div>

          <section className="card card--rebuttal">
            <h2 className="card__title">상대가 이렇게 물으면?</h2>
            {isUnlocked ? (
              <ul className={`qa-list ${revealed ? 'qa-list--reveal' : ''}`}>
                {scenario.rebuttals.map((r, i) => (
                  <li key={i} className="qa">
                    <p className="qa__q">“{fillTemplate(r.q, fills, labels)}”</p>
                    <p className="qa__a">
                      <ScriptText segments={segmentTemplate(r.a, fills, labels)} />
                    </p>
                  </li>
                ))}
                {hasCall && (
                  <li>
                    <Button
                      size="medium"
                      display="block"
                      onClick={() => {
                        sfx.unlock();
                        sfx.tap();
                        haptic('tap');
                        navigate(`/s/${scenario.id}/call`);
                      }}
                    >
                      모의통화 해보기
                    </Button>
                  </li>
                )}
              </ul>
            ) : (
              <>
                <ul className="qa-list qa-list--locked" aria-hidden>
                  {scenario.rebuttals.map((r, i) => (
                    <li key={i} className="qa">
                      <p className="qa__q">“{r.q}”</p>
                      <p className="qa__a">잠긴 답변이에요</p>
                    </li>
                  ))}
                </ul>
                <p className="card__desc">예상 질문 3개와 답, 그리고 상대가 다른 모의통화 3가지가 함께 열려요.</p>
                {tickets > 0 ? (
                  <>
                    <button type="button" className="ticket-cta" onClick={onTicketUnlock}>
                      <TicketIcon size={26} />
                      <span className="ticket-cta__label">무료 티켓으로 열기</span>
                      <span className="ticket-cta__count">{tickets}장</span>
                    </button>
                    <button type="button" className="text-btn ticket-alt" onClick={onUnlock} disabled={unlocking}>
                      {unlocking ? '광고 불러오는 중…' : '티켓 아끼고 광고 보고 열기'}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className={`ad-cta ${unlocking ? 'ad-cta--loading' : ''}`}
                      onClick={onUnlock}
                      disabled={unlocking}
                      aria-busy={unlocking}
                    >
                      <span className="ad-cta__icon" aria-hidden>
                        <svg viewBox="0 0 24 24" width="12" height="12">
                          <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" />
                        </svg>
                      </span>
                      <span className="ad-cta__label">{unlocking ? '광고 불러오는 중…' : '광고 보고 예상 질문·모의통화 열기'}</span>
                      <span className="ad-cta__shine" aria-hidden />
                    </button>
                    <p className="ticket-hint">내일 다시 오면 무료 티켓 1장을 드려요</p>
                  </>
                )}
              </>
            )}
          </section>
        </>
      ) : (
        <section className="card">
          <div className="tone" role="radiogroup" aria-label="문자 말투">
            {(
              [
                ['polite', '정중하게'],
                ['short', '간결하게'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={tone === v}
                className={`tone__item ${tone === v ? 'tone__item--on' : ''}`}
                onClick={() => setTone(v)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="bubble">
            <ScriptText segments={segmentTemplate(scenario.sms[tone], fills, labels)} onBlankTap={focusBlank} />
          </div>
          <p className="card__desc">통화가 어렵다면 문자로 먼저 보내도 괜찮아요.</p>
        </section>
      )}

      <div className="cta">
        {tab === 'call' ? (
          <Button size="xlarge" display="block" onClick={onReadMode}>
            읽기 모드로 통화하기
          </Button>
        ) : (
          <Button size="xlarge" display="block" onClick={onCopySms}>
            문자 복사하기
          </Button>
        )}
      </div>
    </main>
  );
}
