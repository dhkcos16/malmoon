import calls from '../data/calls.json';
import type { ScenarioScript } from '../types';

/**
 * 모의통화 흐름.
 * 상황마다 통화 대본이 3개씩 있고(받는 사람·목소리·말투가 달라요), 한 통화에서 예상 질문 2개를 받아요.
 * 상대 대사는 빈칸이 없는 고정 문장이라 ElevenLabs로 미리 mp3를 만들어 번들에 넣어요(서버·API 키 노출 없음).
 */

export const CALL_SECONDS = 60;
export const QUESTIONS_PER_CALL = 2;

/** 상대 목소리. 생성 스크립트가 이 키로 ElevenLabs 목소리를 골라요. */
export const PERSONAS = {
  f20: '20대 여성',
  f30: '30대 여성',
  f40: '40대 여성',
  f50: '50대 여성',
  f60: '60대 여성',
  m20: '20대 남성',
  m30: '30대 남성',
  m40: '40대 남성',
  m60: '60대 남성',
} as const;
export type PersonaId = keyof typeof PERSONAS;

export interface CallVariant {
  voice: PersonaId;
  /** 상대가 전화를 받거나 먼저 거는 첫마디 */
  answer: string;
  /** 내 첫인사 뒤 상대의 되물음 */
  prompt: string;
  /** 이번 통화에서 받을 예상 질문(rebuttals 인덱스) */
  ask: number[];
  /** 내 마무리 직전 상대의 말 */
  ack: string;
  /** 통화 끝인사 */
  bye: string;
}

const CALLS = calls as Record<string, CallVariant[]>;

export function callVariants(scenarioId: string): CallVariant[] {
  return CALLS[scenarioId] ?? [];
}

export type CallStep =
  | { who: 'them'; text: string; voice: PersonaId }
  | { who: 'me'; template: string; label: string };

const QUESTION_LABELS = ['예상 질문에 답하기 ①', '예상 질문에 답하기 ②', '예상 질문에 답하기 ③'];

/** 한 번의 통화 순서. variantIndex로 3개 대본 중 하나를 골라요. */
export function buildCallSteps(s: ScenarioScript, variantIndex: number): CallStep[] {
  const variants = callVariants(s.id);
  const v = variants[((variantIndex % variants.length) + variants.length) % variants.length];
  const them = (text: string): CallStep => ({ who: 'them', text, voice: v.voice });
  const steps: CallStep[] = [
    them(v.answer),
    { who: 'me', template: s.script.greeting, label: '첫인사' },
    them(v.prompt),
    { who: 'me', template: s.script.purpose, label: '용건' },
  ];
  v.ask.forEach((qi, n) => {
    const r = s.rebuttals[qi];
    steps.push(them(r.q), { who: 'me', template: r.a, label: QUESTION_LABELS[n] });
  });
  steps.push(them(v.ack), { who: 'me', template: s.script.closing, label: '마무리' }, them(v.bye));
  return steps;
}

export interface OpponentLine {
  voice: PersonaId;
  text: string;
}

export const lineKey = (voice: string, text: string) => `${voice}|${text}`;

/** 음성으로 만들어야 하는 상대 대사 전체(목소리별 중복 제거). 생성 스크립트와 테스트가 같이 써요. */
export function allOpponentLines(scenarios: ScenarioScript[]): OpponentLine[] {
  const seen = new Map<string, OpponentLine>();
  for (const s of scenarios) {
    for (let i = 0; i < callVariants(s.id).length; i += 1) {
      for (const step of buildCallSteps(s, i)) {
        if (step.who === 'them') seen.set(lineKey(step.voice, step.text), { voice: step.voice, text: step.text });
      }
    }
  }
  return [...seen.values()];
}
