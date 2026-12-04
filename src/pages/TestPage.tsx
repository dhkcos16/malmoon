import { useState } from 'react';
import { phobiaTest } from '../lib/data';
import { navigate } from '../lib/router';
import { resolveType } from '../lib/test';
import { logEvent } from '../lib/toss';
import { useTestResult } from '../lib/useStore';
import type { TypeId } from '../types';
import { useTickets } from '../components/Tickets';

export function TestPage() {
  const [answers, setAnswers] = useState<TypeId[]>([]);
  const [, setResult] = useTestResult();
  const { rewardTest } = useTickets();
  const total = phobiaTest.questions.length;
  const step = answers.length;
  const q = phobiaTest.questions[Math.min(step, total - 1)];

  const choose = (type: TypeId) => {
    const next = [...answers, type];
    if (next.length < total) {
      setAnswers(next);
      window.scrollTo(0, 0);
      return;
    }
    const result = resolveType(phobiaTest, next);
    setResult(result);
    const utm = new URLSearchParams(window.location.search).get('utm_source') ?? 'direct';
    logEvent('test_complete', { result_type: result, entry: utm });
    rewardTest();
    // 결과 화면에서 뒤로가기를 누르면 테스트가 아니라 이전 화면으로 가요.
    navigate(`/result/${result}`, { replace: true });
  };

  return (
    <main className="page">
      <div className="progress" aria-label={`${total}문항 중 ${step + 1}번째`}>
        <div className="progress__bar" style={{ width: `${((step + 1) / total) * 100}%` }} />
      </div>
      <p className="test__step">
        {step + 1} / {total}
      </p>
      <h1 className="test__q">{q.question}</h1>
      <ul className="options">
        {q.options.map((o) => (
          <li key={o.label}>
            <button type="button" className="option" onClick={() => choose(o.type)}>
              {o.label}
            </button>
          </li>
        ))}
      </ul>
      {step > 0 && (
        <button type="button" className="text-btn" onClick={() => setAnswers(answers.slice(0, -1))}>
          이전 문항 다시 고르기
        </button>
      )}
    </main>
  );
}
