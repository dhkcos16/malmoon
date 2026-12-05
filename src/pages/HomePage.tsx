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

function ScenarioRow({ s, saved }: { s: ScenarioScript; saved: boolean }) {
  return (
    <li>
      <button type="button" className="row" onClick={() => navigate(`/s/${s.id}`)}>
        <span className="row__emoji" aria-hidden>
          <Emoji char={s.emoji} size={30} fallback={categoryOf(s.category)?.emoji} />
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
          <span className="row__sub">{s.situation}</span>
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

  const list = useMemo(() => searchScenarios(query, category), [query, category]);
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
              <ScenarioRow key={s.id} s={s} saved />
            ))}
          </ul>
        </section>
      )}

      {showShortcuts && recentList.length > 0 && (
        <section className="section">
          <h2 className="section__title">최근 본 대본</h2>
          <ul className="list">
            {recentList.map((s) => (
              <ScenarioRow key={s.id} s={s} saved={false} />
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
              <ScenarioRow key={s.id} s={s} saved={bookmarks.includes(s.id)} />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
