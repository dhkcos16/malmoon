import type { ScenarioScript } from '../types';

/**
 * 30초 모의통화 흐름.
 * 상대 대사 → 내 대본 한 줄을 번갈아 진행해요. 상대 대사는 빈칸이 없는 고정 문장이라
 * ElevenLabs로 미리 mp3를 만들어 번들에 넣을 수 있어요(서버·API 키 노출 없음).
 */

export const CALL_SECONDS = 30;

export const GENERIC_LINES = {
  answer: '네, 여보세요.',
  prompt: '네, 말씀하세요.',
  ack: '네, 알겠습니다. 감사합니다.',
} as const;

/** 상대가 먼저 거는 전화(영업·권유)는 첫마디가 달라요. */
const OPENERS: Record<string, string> = {
  'sales-call-decline': '안녕하세요, 고객님! 특별 혜택 안내드리려고 연락드렸어요.',
  'plan-upsell-decline': '고객님, 요금제 관련해서 좋은 혜택이 있어서 연락드렸어요.',
};

export type CallStep =
  | { who: 'them'; text: string }
  | { who: 'me'; template: string; label: string };

/** 한 번의 통화 순서. rebuttalIndex로 이번에 받을 예상 질문을 골라요. */
export function buildCallSteps(s: ScenarioScript, rebuttalIndex: number): CallStep[] {
  const r = s.rebuttals[((rebuttalIndex % s.rebuttals.length) + s.rebuttals.length) % s.rebuttals.length];
  return [
    { who: 'them', text: OPENERS[s.id] ?? GENERIC_LINES.answer },
    { who: 'me', template: s.script.greeting, label: '첫인사' },
    { who: 'them', text: GENERIC_LINES.prompt },
    { who: 'me', template: s.script.purpose, label: '용건' },
    { who: 'them', text: r.q },
    { who: 'me', template: r.a, label: '예상 질문에 답하기' },
    { who: 'them', text: GENERIC_LINES.ack },
    { who: 'me', template: s.script.closing, label: '마무리' },
  ];
}

/** 음성으로 만들어야 하는 상대 대사 전체(중복 제거). 생성 스크립트와 테스트가 같이 써요. */
export function allOpponentLines(scenarios: ScenarioScript[]): string[] {
  const set = new Set<string>([...Object.values(GENERIC_LINES), ...Object.values(OPENERS)]);
  for (const s of scenarios) for (const r of s.rebuttals) set.add(r.q);
  return [...set];
}
