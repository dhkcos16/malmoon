import { useMemo, useState } from 'react';
import { Button } from '@toss/tds-mobile';
import { categories, categoryOf, getScenario, phobiaTest, searchScenarios } from '../lib/data';
import { navigate } from '../lib/router';
import { aiEnabled, isAiId } from '../lib/ai';
import { useBookmarks, useRecent, useTestResult } from '../lib/useStore';
import type { ScenarioScript } from '../types';
import { TicketIcon, useTickets } from '../components/Tickets';
import { loadTickets } from '../lib/tickets';
import { useToast } from '../components/Toast';
import { Emoji } from '../components/Emoji';
import { useSituations } from '../components/Situations';
import { TOTAL_SITUATIONS } from '../lib/situations';

function ScenarioRow({ s, saved, locked = false, next = false }: { s: ScenarioScript; saved: boolean; locked?: boolean; next?: boolean }) {
  return (
    <li>
      <button
        type="button"
        className={`row ${locked ? 'row--locked' : ''}`}
        onClick={() => navigate(`/s/${s.id}`)}
        aria-label={locked ? `${s.title}, 잠긴 상황` : undefined}
      >
        <span className="row__emoji" aria-hidden>
          <Emoji char={s.emoji} size={30} fallback={categoryOf(s.category)?.emoji} />
          {locked && (
            <span className="row__lock">
              <Emoji char="🔒" size={18} />
            </span>
          )}
        </span>
        <span className="row__body">
          <span className="row__title">
            {s.title}
            {isAiId(s.id) && <span className="ai-badge">AI</span>}
            {saved && (
              <span className="row__saved" aria-label="저장한 대본">
                ★
              </span>
            )}
          </span>
          {locked ? (
            <span className={`row__sub row__sub--locked ${next ? 'row__sub--next' : ''}`}>
              {next ? '내일 출석하면 열려요' : '광고 보고 바로 열 수 있어요'}
            </span>
          ) : (
            <span className="row__sub">{s.situation}</span>
          )}
        </span>
        <span className="row__chevron" aria-hidden>
          ›
        </span>
      </button>
    </li>
  );
}

/** 탭할 때 버튼이 포커스를 잡지 않게 해서 웹뷰 포커스 링이 생기지 않게 해요(키보드 이동은 그대로). */

export function HomePage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const { bookmarks } = useBookmarks();
  const { recent } = useRecent();
  const [testResult] = useTestResult();
  const { tickets, pendingGifts, openGifts } = useTickets();
  const toast = useToast();
  const situations = useSituations();

  // 열린 상황을 먼저, 잠긴 상황은 아래에(다음 출석 차례를 맨 위에) 보여 줘요.
  const list = useMemo(() => {
    const found = searchScenarios(query, category);
    const rank = (id: string) => (situations.isOpen(id) ? 0 : id === situations.nextId ? 1 : 2);
    return [...found].sort((a, b) => rank(a.id) - rank(b.id));
  }, [query, category, situations.isOpen, situations.nextId]);
  const todayScenario = situations.todayId ? getScenario(situations.todayId) : undefined;
  const nextScenario = situations.nextId ? getScenario(situations.nextId) : undefined;
  const showShortcuts = !query && !category;
  const savedList = bookmarks.map(getScenario).filter((s): s is ScenarioScript => !!s);
  const recentList = recent
    .filter((id) => !bookmarks.includes(id))
    .map(getScenario)
    .filter((s): s is ScenarioScript => !!s)
    .slice(0, 3);
  const myType = testResult ? phobiaTest.types[testResult] : null;
  // 테스트를 아직 안 했으면 첫 화면에서 '처음이라면 여기부터' 안내를 크게 보여 줘요(자동 팝업 없이 화면 안에서).
  const showOnboarding = showShortcuts && !myType;
  const testTicketLeft = !loadTickets().testRewarded;

  return (
    <main className="page">
      <header className={`hero hero--home ${pendingGifts > 0 ? 'hero--gift' : ''}`}>
        {pendingGifts > 0 ? (
          <button type="button" className="ticket-badge ticket-badge--gift" aria-label="도착한 무료 티켓 선물 받기" onClick={openGifts}>
            <span className="ticket-badge__gift" aria-hidden>
              <Emoji char="🎁" size={18} />
            </span>
            <span>선물 받기</span>
            <span className="ticket-badge__dot" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            className="ticket-badge"
            aria-label={`무료 티켓 ${tickets}장`}
            onClick={() => toast(tickets > 0 ? `티켓 1장으로 광고 없이 예상 질문을 열 수 있어요` : '내일 다시 오면 무료 티켓 1장을 드려요')}
          >
            <TicketIcon size={18} />
            <span className="ticket-badge__count">{tickets}</span>
          </button>
        )}
        <h1 className="hero__title">어떤 전화를 해야 하나요?</h1>
        <p className="hero__sub">상황을 고르면 3줄 대본과 문자 대안을 바로 드려요.</p>
      </header>

      {showOnboarding && (
        <section className="onboard" aria-labelledby="onboard-title">
          <button type="button" className="onboard__card" onClick={() => navigate('/test')}>
            <span className="onboard__eyebrow">처음이라면 여기부터 👋</span>
            <span id="onboard-title" className="onboard__title">
              내 통화 전투력부터
              <br />
              알아볼까요?
            </span>
            <span className="onboard__sub">5문항 · 1분이면 내 통화 유형과 결과 카드를 받아요</span>
            <span className="onboard__row">
              <span className="onboard__start">
                테스트 시작하기 <span aria-hidden>›</span>
              </span>
              {testTicketLeft && (
                <span className="onboard__reward">
                  <TicketIcon size={16} /> 끝내면 티켓 +1
                </span>
              )}
            </span>
            <span className="onboard__emoji" aria-hidden>
              <Emoji char="⚡" size={64} />
            </span>
          </button>
          <ol className="onboard__steps" aria-label="말문트기 사용 순서">
            <li className="onboard__step onboard__step--on">
              <span className="onboard__num">1</span>전투력 테스트
            </li>
            <li className="onboard__step">
              <span className="onboard__num">2</span>상황별 대본
            </li>
            <li className="onboard__step">
              <span className="onboard__num">3</span>모의통화 연습
            </li>
          </ol>
        </section>
      )}

      <div className="search">
        <span className="search__icon" aria-hidden>
          🔍
        </span>
        <input
          className="search__input"
          type="search"
          inputMode="search"
          placeholder="예약, 환불, 집주인…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="대본 검색"
        />
      </div>

      <div className="chips" role="tablist" aria-label="상황 카테고리">
        <button
          type="button"
          role="tab"
          aria-selected={category === null}
          className={`chip ${category === null ? 'chip--on' : ''}`}
          onClick={() => setCategory(null)}
        >
          전체
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={category === c.id}
            className={`chip ${category === c.id ? 'chip--on' : ''}`}
            onClick={() => setCategory(category === c.id ? null : c.id)}
          >
            <Emoji char={c.emoji} size={16} className="chip__icon" /> {c.label}
          </button>
        ))}
      </div>

      {showShortcuts && !showOnboarding && (
        <button
          type="button"
          className="test-card"
          onClick={() => navigate(myType ? `/result/${myType.id}` : '/test')}
        >
          <span className="test-card__emoji" aria-hidden>
            <Emoji char={myType ? myType.emoji : '⚡'} size={40} />
          </span>
          <span className="test-card__body">
            <span className="test-card__title">{myType ? `내 유형: ${myType.name}` : '내 통화 전투력 알아보기'}</span>
            <span className="test-card__sub">{myType ? '결과 카드 다시 보기' : '5문항 · 1분이면 끝나요'}</span>
          </span>
          <span className="row__chevron" aria-hidden>
            ›
          </span>
        </button>
      )}

      {showShortcuts && (todayScenario || nextScenario) && (
        <section className="daily" aria-labelledby="daily-title">
          {todayScenario ? (
            <button type="button" className="daily__card daily__card--new" onClick={() => navigate(`/s/${todayScenario.id}`)}>
              <span className="daily__icon" aria-hidden>
                <Emoji char={todayScenario.emoji} size={40} fallback={categoryOf(todayScenario.category)?.emoji} />
                <span className="daily__spark">
                  <Emoji char="✨" size={20} />
                </span>
              </span>
              <span className="daily__body">
                <span className="daily__eyebrow">오늘 새로 열린 상황</span>
                <span id="daily-title" className="daily__title">
                  {todayScenario.title}
                </span>
              </span>
              <span className="row__chevron" aria-hidden>
                ›
              </span>
            </button>
          ) : (
            nextScenario && (
              <div className="daily__card">
                <span className="daily__icon daily__icon--locked" aria-hidden>
                  <Emoji char="🔒" size={36} />
                </span>
                <span className="daily__body">
                  <span className="daily__eyebrow">내일 새 상황이 열려요</span>
                  <span id="daily-title" className="daily__title">
                    {nextScenario.title}
                  </span>
                </span>
              </div>
            )
          )}
          <div className="daily__progress">
            <span className="daily__bar" aria-hidden>
              <span className="daily__fill" style={{ width: `${(situations.openedCount / TOTAL_SITUATIONS) * 100}%` }} />
            </span>
            <span className="daily__count">
              열린 상황 <b>{situations.openedCount}</b>/{TOTAL_SITUATIONS}
            </span>
          </div>
          {todayScenario && nextScenario && <p className="daily__hint">내일 열릴 상황: {nextScenario.title}</p>}
          {!todayScenario && <p className="daily__hint">매일 들어오면 상황이 하나씩 열려요 · 기다리기 싫으면 광고로 바로 열기</p>}
        </section>
      )}

      {showShortcuts && aiEnabled() && (
        <button type="button" className="test-card test-card--ai" onClick={() => navigate('/ai')}>
          <span className="test-card__emoji" aria-hidden>
            <Emoji char="✍️" size={40} />
          </span>
          <span className="test-card__body">
            <span className="test-card__title">내 상황 직접 적기</span>
            <span className="test-card__sub">찾는 상황이 없으면 AI가 대본을 만들어요</span>
          </span>
          <span className="row__chevron" aria-hidden>
            ›
          </span>
        </button>
      )}

      {showShortcuts && savedList.length > 0 && (
        <section className="section">
          <h2 className="section__title">저장한 대본</h2>
          <ul className="list">
            {savedList.map((s) => (
              <ScenarioRow key={s.id} s={s} saved locked={!situations.isOpen(s.id)} />
            ))}
          </ul>
        </section>
      )}

      {showShortcuts && recentList.length > 0 && (
        <section className="section">
          <h2 className="section__title">최근 본 대본</h2>
          <ul className="list">
            {recentList.map((s) => (
              <ScenarioRow key={s.id} s={s} saved={false} locked={!situations.isOpen(s.id)} />
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <h2 className="section__title">
          {category ? categories.find((c) => c.id === category)?.label : '모든 상황'}
          <span className="section__count">{list.length}</span>
        </h2>
        {list.length === 0 ? (
          <>
            <p className="empty">
              {aiEnabled() ? '찾는 상황이 없어요. 직접 적으면 AI가 대본을 만들어요.' : '찾는 상황이 없어요. 다른 단어로 검색해 보세요.'}
            </p>
            {aiEnabled() && (
              <div className="ai-cta">
                <Button display="block" onClick={() => navigate(`/ai?q=${encodeURIComponent(query.trim())}`)}>
                  AI로 대본 만들기
                </Button>
              </div>
            )}
          </>
        ) : (
          <ul className="list">
            {list.map((s) => (
              <ScenarioRow
                key={s.id}
                s={s}
                saved={bookmarks.includes(s.id)}
                locked={!situations.isOpen(s.id)}
                next={s.id === situations.nextId}
              />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
