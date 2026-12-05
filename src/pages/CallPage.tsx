import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@toss/tds-mobile';
import { getScenario } from '../lib/data';
import { CALL_SECONDS, QUESTIONS_PER_CALL, buildCallSteps, callVariants, type CallStep } from '../lib/callFlow';
import { goBack } from '../lib/router';
import { segmentTemplate } from '../lib/template';
import { logEvent, haptic } from '../lib/toss';
import { useFills, useUnlocked } from '../lib/useStore';
import { sfx, voicePlayer, voiceUrl } from '../lib/voice';
import { ScriptText } from '../components/ScriptText';
import { Emoji } from '../components/Emoji';

type Phase = 'ready' | 'calling' | 'hangup' | 'done';

export function CallPage({ id }: { id: string }) {
  const scenario = getScenario(id);
  const { fills } = useFills();
  const { unlocked } = useUnlocked();
  const [phase, setPhase] = useState<Phase>('ready');
  const [attempt, setAttempt] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [remaining, setRemaining] = useState(CALL_SECONDS);
  const [result, setResult] = useState<{ success: boolean; seconds: number } | null>(null);
  const startedAt = useRef(0);
  const logRef = useRef<HTMLUListElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const [ctaHeight, setCtaHeight] = useState(0);

  const labels = useMemo(
    () => Object.fromEntries((scenario?.blanks ?? []).map((b) => [b.key, b.label])),
    [scenario],
  );
  // 상황마다 통화 대본이 3개예요. 처음엔 무작위로 고르고, 다시 하기를 누르면 다음 대본으로 넘어가요.
  const [firstVariant] = useState(() => Math.floor(Math.random() * 3));
  const variantCount = scenario ? callVariants(scenario.id).length : 0;
  const variantIdx = variantCount ? (firstVariant + attempt) % variantCount : 0;
  const steps: CallStep[] = useMemo(
    () => (scenario && variantCount ? buildCallSteps(scenario, variantIdx) : []),
    [scenario, variantIdx],
  );

  const finish = useCallback(
    (success: boolean) => {
      voicePlayer.stop();
      const seconds = Math.min(CALL_SECONDS, Math.round((Date.now() - startedAt.current) / 1000));
      setResult({ success, seconds });
      setPhase('done');
      if (scenario) logEvent('rehearsal_complete', { scenario_id: scenario.id, success, seconds });
    },
    [scenario],
  );

  // 제한 시간 타이머
  useEffect(() => {
    if (phase !== 'calling') return;
    const t = window.setInterval(() => {
      const left = CALL_SECONDS - (Date.now() - startedAt.current) / 1000;
      setRemaining(Math.max(0, Math.ceil(left)));
      if (left <= 0) finish(false);
    }, 200);
    return () => window.clearInterval(t);
  }, [phase, finish]);

  useEffect(() => () => voicePlayer.stop(), []);

  // 결과 화면에서는 상대 목소리를 멈추고, 성공이면 작은 효과음을 내요.
  useEffect(() => {
    if (phase !== 'done') return;
    voicePlayer.stop();
    if (result?.success) sfx.success();
  }, [phase, result]);

  // 하단 고정 '말했어요' 버튼(안전 영역 포함)의 실제 높이를 재서, 그만큼 대화 아래 여백을 둬요.
  useLayoutEffect(() => {
    const el = ctaRef.current;
    if (!el) return;
    const measure = () => setCtaHeight(el.getBoundingClientRect().height);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  // 새 대사·차례 카드가 붙으면 페이지 맨 아래(여백 포함)까지 내려요.
  // 렌더 직후 한 번, 글꼴·아이콘이 늦게 그려져 높이가 바뀌면 다시 한 번 맞춰요.
  useEffect(() => {
    if (phase !== 'calling' && phase !== 'hangup') return;
    const toEnd = (behavior: ScrollBehavior) =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
    const raf = window.requestAnimationFrame(() => toEnd('smooth'));
    const settle = window.setTimeout(() => toEnd('smooth'), 450);
    const log = logRef.current;
    let lastHeight = log?.offsetHeight ?? 0;
    const ro = new ResizeObserver(() => {
      const h = log?.offsetHeight ?? 0;
      if (h > lastHeight) toEnd('auto');
      lastHeight = h;
    });
    if (log) ro.observe(log);
    const stopFollow = window.setTimeout(() => ro.disconnect(), 1500);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(settle);
      window.clearTimeout(stopFollow);
      ro.disconnect();
    };
  }, [stepIdx, phase, ctaHeight]);

  // AI로 만든 대본처럼 모의통화 음성이 없는 대본은 열지 않아요.
  if (!scenario || !unlocked.includes(scenario.id) || variantCount === 0) {
    return (
      <main className="page">
        <p className="empty">대본 화면에서 모의통화를 먼저 열어 주세요.</p>
        <Button display="block" onClick={goBack}>
          대본으로 돌아가기
        </Button>
      </main>
    );
  }

  // 상대 대사(them) 다음의 내 차례(me)까지 한 번에 진행해요. 오디오는 이 탭 이벤트 안에서 재생돼요.
  const advanceFrom = (from: number) => {
    let i = from;
    while (i < steps.length && steps[i].who === 'them') {
      const s = steps[i];
      if (s.who === 'them') void voicePlayer.play(s.voice, s.text);
      i += 1;
    }
    if (i >= steps.length) {
      finish(true);
      return;
    }
    setStepIdx(i);
  };

  // 내 마무리 뒤에는 상대 끝인사를 보여 주고, 다 들으면 결과 화면으로 넘어가요. 시간은 마무리 탭에서 멈춰요.
  const hangUp = (from: number) => {
    const seconds = Math.min(CALL_SECONDS, Math.round((Date.now() - startedAt.current) / 1000));
    const byes = steps.slice(from).filter((s) => s.who === 'them');
    setStepIdx(steps.length - 1);
    setPhase('hangup');
    const last = byes[byes.length - 1];
    const wait = last && last.who === 'them' ? voicePlayer.playToEnd(last.voice, last.text) : Promise.resolve();
    void wait
      .then(() => new Promise((r) => window.setTimeout(r, 300)))
      .then(() => {
        setResult({ success: true, seconds });
        setPhase('done');
        logEvent('rehearsal_complete', { scenario_id: scenario.id, success: true, seconds });
      });
  };

  const start = () => {
    sfx.unlock();
    sfx.tap();
    haptic('tap');
    startedAt.current = Date.now();
    setRemaining(CALL_SECONDS);
    setResult(null);
    setPhase('calling');
    logEvent('rehearsal_start', { scenario_id: scenario.id, attempt });
    advanceFrom(0);
  };

  const onSaid = () => {
    if (phase !== 'calling') return;
    const rest = steps.slice(stepIdx + 1);
    if (rest.every((s) => s.who === 'them')) {
      hangUp(stepIdx + 1);
      return;
    }
    advanceFrom(stepIdx + 1);
  };

  const retry = () => {
    setAttempt((a) => a + 1);
    setStepIdx(0);
    setPhase('ready');
  };

  if (phase === 'ready') {
    return (
      <main className="page page--with-cta">
        <p className="script-head__cat">
          {CALL_SECONDS}초 모의통화 · 통화 {variantIdx + 1}/{variantCount}
        </p>
        <h1 className="call__title">{scenario.title}</h1>
        <ol className="call__guide">
          <li>상대 말이 들리면 화면의 대본을 소리 내어 말해요.</li>
          <li>다 말했으면 ‘말했어요’를 눌러 다음으로 넘어가요.</li>
          <li>
            예상 질문 {QUESTIONS_PER_CALL}개가 섞여 나와요. {CALL_SECONDS}초 안에 끝내 보세요.
          </li>
        </ol>
        <p className="card__desc">녹음은 하지 않아요. 조용한 곳이라면 소리를 켜 주세요.</p>
        <div className="cta">
          <Button size="xlarge" display="block" onClick={start}>
            통화 시작
          </Button>
        </div>
      </main>
    );
  }

  if (phase === 'done' && result) {
    return (
      <main className="page page--with-cta">
        <div className={`call__result ${result.success ? 'call__result--success' : ''}`}>
          {result.success && (
            <div className="call__confetti" aria-hidden>
              {Array.from({ length: 14 }, (_, i) => (
                <span key={i} style={{ '--i': i } as React.CSSProperties} />
              ))}
            </div>
          )}
          <span className="call__result-emoji" aria-hidden>
            <Emoji char={result.success ? '🎉' : '⏰'} size={80} />
          </span>
          <h1 className="call__title">{result.success ? `${result.seconds}초 만에 통화 성공!` : '시간이 다 됐어요'}</h1>
          <p className="card__desc">
            {result.success
              ? '실제 통화도 이 순서 그대로예요. 대본을 보면서 걸어 보세요.'
              : '대본을 한 번 더 읽고 다시 해 보면 훨씬 빨라져요.'}
          </p>
        </div>
        <button type="button" className="text-btn" onClick={goBack}>
          대본으로 돌아가기
        </button>
        <div className="cta">
          <Button size="xlarge" display="block" onClick={retry}>
            다른 상대와 다시 하기
          </Button>
        </div>
      </main>
    );
  }

  const shown = steps.slice(0, stepIdx + 1);
  return (
    <main
      className="page page--with-cta page--call"
      style={ctaHeight ? { paddingBottom: ctaHeight + 24 } : undefined}
    >
      <div className={`call__timer ${remaining <= 10 ? 'call__timer--hurry' : ''}`} aria-live="off">
        {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
      </div>
      <ul className="call__log" ref={logRef}>
        {shown.map((s, i) =>
          s.who === 'them' ? (
            <li key={i} className="call__them">
              <span>{s.text}</span>
              {voiceUrl(s.voice, s.text) && (
                <button
                  type="button"
                  className="call__replay"
                  aria-label="다시 듣기"
                  onClick={() => void voicePlayer.play(s.voice, s.text)}
                >
                  🔊
                </button>
              )}
            </li>
          ) : (
            <li key={i} className={`call__me ${i === stepIdx ? 'call__me--now' : ''}`}>
              <span className="call__me-label">{i === stepIdx ? `지금 말할 차례 · ${s.label}` : s.label}</span>
              <span className="call__me-text">
                <ScriptText segments={segmentTemplate(s.template, fills, labels)} />
              </span>
            </li>
          ),
        )}
      </ul>
      <div className="cta" ref={ctaRef}>
        <Button size="xlarge" display="block" onClick={onSaid} disabled={phase !== 'calling'}>
          {phase === 'hangup' ? '통화를 마치는 중…' : '말했어요'}
        </Button>
      </div>
    </main>
  );
}
