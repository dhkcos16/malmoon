import { useEffect, useRef, useState } from 'react';
import { Button } from '@toss/tds-mobile';
import {
  AiError,
  DAILY_LIMIT,
  SITUATION_MAX,
  SITUATION_MIN,
  aiEnabled,
  cleanSituation,
  commitAiScript,
  deleteAiScript,
  hasCredit,
  loadAiScripts,
  remainingToday,
  requestAiScript,
  setCredit,
  type AiScenario,
} from '../lib/ai';
import { navigate } from '../lib/router';
import { RewardedAd, logEvent } from '../lib/toss';
import { useToast } from '../components/Toast';
import { useTickets } from '../components/Tickets';
import { Emoji } from '../components/Emoji';
import { categoryOf } from '../lib/data';

const EXAMPLES = [
  '헬스장 회원권을 3개월 남기고 환불받고 싶어요',
  '택배가 옆집으로 잘못 배달됐다고 기사님께 알리고 싶어요',
  '알바 면접 시간을 하루 미루고 싶어요',
  '아랫집에 밤마다 소음이 심하다고 정중하게 말하고 싶어요',
];

export function AiPage({ initial }: { initial: string }) {
  const toast = useToast();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<AiScenario[]>(() => loadAiScripts());
  const [left, setLeft] = useState(() => remainingToday());
  const [credit, setCreditState] = useState(() => hasCredit());
  // 서버의 하루 무료 AI 사용량이 다 떨어지면 이 화면에서는 더 시도하지 않게 해요.
  const [quotaHit, setQuotaHit] = useState(false);
  const adRef = useRef<RewardedAd | null>(null);
  const { tickets, spendTicket } = useTickets();

  useEffect(() => {
    logEvent('ai_open', { prefilled: initial.length > 0 });
    const ad = new RewardedAd();
    adRef.current = ad;
    ad.preload();
    return () => ad.dispose();
  }, []);

  if (!aiEnabled()) {
    return (
      <main className="page">
        <p className="empty">아직 준비 중인 기능이에요.</p>
        <Button display="block" onClick={() => navigate('/', { replace: true })}>
          처음으로
        </Button>
      </main>
    );
  }

  const situation = cleanSituation(text);
  const tooShort = situation.length < SITUATION_MIN;

  const onGenerate = async () => {
    if (busy) return;
    if (tooShort) {
      toast(`상황을 ${SITUATION_MIN}자 이상 적어 주세요`);
      return;
    }
    if (left <= 0) {
      toast('오늘은 다 만들었어요. 내일 다시 만들 수 있어요');
      return;
    }
    setBusy(true);
    // 광고를 보는 동안 대본을 같이 만들어서 기다리는 시간을 줄여요.
    const pending = requestAiScript(situation).then(
      (s) => ({ ok: true as const, s }),
      (e: unknown) => ({ ok: false as const, e }),
    );
    // 적립된 1회 → 무료 티켓 → 광고 순서로 써요. 티켓은 대본이 만들어졌을 때만 차감해요.
    const usedCredit = credit;
    const usedTicket = !usedCredit && tickets > 0;
    const adResult = usedCredit ? 'credit' : usedTicket ? 'ticket' : ((await adRef.current?.show()) ?? 'free');
    if (adResult === 'skipped') {
      setBusy(false);
      toast('광고를 끝까지 보면 대본을 만들어 드려요');
      return;
    }
    const r = await pending;
    setBusy(false);
    if (r.ok) {
      commitAiScript(r.s);
      setLeft(remainingToday());
      if (usedCredit) {
        setCredit(false);
        setCreditState(false);
      }
      if (usedTicket) spendTicket();
      logEvent('ai_generate', { category: r.s.category, via: adResult, length: situation.length });
      navigate(`/s/${r.s.id}`);
      return;
    }
    const err = r.e instanceof AiError ? r.e : new AiError('대본을 만들지 못했어요. 잠시 뒤에 다시 해 주세요.', 'failed');
    logEvent('ai_fail', { code: err.code, via: adResult });
    if (err.code === 'quota') setQuotaHit(true);
    // 광고를 끝까지 봤는데 못 만들었으면 다음 한 번은 광고 없이 만들어요.
    if (adResult === 'rewarded') {
      setCredit(true);
      setCreditState(true);
      toast(`${err.message} 다음 한 번은 광고 없이 만들어 드릴게요`);
    } else {
      toast(err.message);
    }
  };

  const onDelete = (id: string) => {
    deleteAiScript(id);
    setSaved(loadAiScripts());
    toast('대본을 지웠어요');
  };

  const ctaLabel = credit
    ? '대본 만들기 (광고 없이 1회)'
    : tickets > 0
      ? `무료 티켓으로 대본 만들기 (${tickets}장)`
      : '광고 보고 대본 만들기';

  return (
    <main className="page page--with-cta">
      <header className="hero">
        <h1 className="hero__title">어떤 상황인지 적어 주세요</h1>
        <p className="hero__sub">AI가 3줄 대본과 예상 질문, 문자까지 만들어 드려요.</p>
      </header>

      <label className="ai-input">
        <span className="sr-only">통화할 상황</span>
        <textarea
          className="ai-input__field"
          value={text}
          maxLength={SITUATION_MAX}
          rows={4}
          placeholder="예) 헬스장 회원권을 3개월 남기고 환불받고 싶어요"
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
        />
        <span className="ai-input__count">
          {situation.length}/{SITUATION_MAX}
        </span>
      </label>
      <p className="ai-hint">누구에게 무엇을 원하는지 적으면 더 정확해요. 모르는 정보는 빈칸으로 남겨 드려요.</p>

      {!text && (
        <div className="ai-examples" aria-label="예시">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="ai-example" onClick={() => setText(ex)}>
              {ex}
            </button>
          ))}
        </div>
      )}

      {saved.length > 0 && (
        <section className="section">
          <h2 className="section__title">
            AI로 만든 대본<span className="section__count">{saved.length}</span>
          </h2>
          <ul className="list">
            {saved.map((s) => (
              <li key={s.id} className="ai-row">
                <button type="button" className="row" onClick={() => navigate(`/s/${s.id}`)}>
                  <span className="row__emoji" aria-hidden>
                    <Emoji char={s.emoji} size={30} fallback={categoryOf(s.category)?.emoji} />
                  </span>
                  <span className="row__body">
                    <span className="row__title">{s.title}</span>
                    <span className="row__sub">{s.input}</span>
                  </span>
                </button>
                <button type="button" className="ai-row__delete" aria-label={`${s.title} 지우기`} onClick={() => onDelete(s.id)}>
                  지우기
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {quotaHit && (
        <p className="ai-quota" role="status">
          오늘 준비한 무료 AI 사용량을 다 썼어요. 내일 오전 9시부터 다시 만들 수 있어요. 그동안은 홈의 대본 30종을 써 보세요.
        </p>
      )}

      <p className="ai-note">
        적은 내용은 대본을 만들 때만 AI 서버로 보내고 저장하지 않아요. 주민등록번호·계좌번호 같은 개인정보는 적지 마세요.
        AI가 만든 대본이니 통화 전에 한 번 확인해 주세요.
      </p>

      <div className="cta">
        <p className="cta__meta">
          {busy ? '대본을 쓰고 있어요. 10초쯤 걸려요' : `오늘 ${left}/${DAILY_LIMIT}번 남았어요`}
        </p>
        <Button size="xlarge" display="block" loading={busy} disabled={tooShort || left <= 0 || quotaHit} onClick={onGenerate}>
          {ctaLabel}
        </Button>
      </div>
    </main>
  );
}
