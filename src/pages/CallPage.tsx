import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@toss/tds-mobile';
import { getScenario } from '../lib/data';
import { CALL_SECONDS, QUESTIONS_PER_CALL, buildCallSteps, callVariants, type CallStep } from '../lib/callFlow';
import { goBack } from '../lib/router';
import { segmentTemplate } from '../lib/template';
import { logEvent } from '../lib/toss';
import { useFills, useUnlocked } from '../lib/useStore';
import { voicePlayer, voiceUrl } from '../lib/voice';
import { ScriptText } from '../components/ScriptText';

type Phase = 'ready' | 'calling' | 'done';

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
  const bottomRef = useRef<HTMLDivElement>(null);

  const labels = useMemo(
    () => Object.fromEntries((scenario?.blanks ?? []).map((b) => [b.key, b.label])),
    [scenario],
  );
  // 상황마다 통화 대본이 3개예요. 처음엔 무작위로 고르고, 다시 하기를 누르면 다음 대본으로 넘어가요.
  const [firstVariant] = useState(() => Math.floor(Math.random() * 3));
  const variantCount = scenario ? callVariants(scenario.id).length : 0;
  const variantIdx = variantCount ? (firstVariant + attempt) % variantCount : 0;
  const steps: CallStep[] = useMemo(
    () => (scenario ? buildCallSteps(scenario, variantIdx) : []),
    [scenario, variantIdx],
  );

  const finish = useCallback(
    (success: boolean) => {
      // 성공하면 상대의 끝인사가 끝까지 들리게 둬요.
      if (!success) voicePlayer.stop();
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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [stepIdx, phase]);

  if (!scenario || !unlocked.includes(scenario.id)) {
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

  const start = () => {
    startedAt.current = Date.now();
    setRemaining(CALL_SECONDS);
    setResult(null);
    setPhase('calling');
    logEvent('rehearsal_start', { scenario_id: scenario.id, attempt });
    advanceFrom(0);
  };

  const onSaid = () => {
    if (stepIdx >= steps.length - 1) {
      finish(true);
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
        <div className="call__result">
          <span className="call__result-emoji" aria-hidden>
            {result.success ? '🎉' : '⏰'}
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
    <main className="page page--with-cta page--call">
      <div className={`call__timer ${remaining <= 10 ? 'call__timer--hurry' : ''}`} aria-live="off">
        {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
      </div>
      <ul className="call__log">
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
      <div ref={bottomRef} />
      <div className="cta">
        <Button size="xlarge" display="block" onClick={onSaid}>
          말했어요
        </Button>
      </div>
    </main>
  );
}
