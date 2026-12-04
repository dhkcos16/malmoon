/**
 * AI 맞춤 대본 (Phase 2).
 * 사용자가 적은 상황을 Cloudflare Worker(server/, Workers AI 무료 사용량)로 보내 3줄 대본·예상 질문·문자 대안을 받아요.
 * 번들에는 Worker 주소(VITE_AI_API_URL)만 들어가요. 하루 무료 사용량을 다 쓰면 서버가 quota 오류를 돌려줘요.
 * 주소가 비어 있으면 AI 기능 입구가 보이지 않아 기존 빌드와 똑같이 동작해요.
 */
import { KEYS, load, save } from './storage';
import type { ScenarioScript } from '../types';

export const AI_API_URL: string = (import.meta.env.VITE_AI_API_URL ?? '').replace(/\/+$/, '');
export const aiEnabled = () => AI_API_URL.length > 0;

export const SITUATION_MIN = 5;
export const SITUATION_MAX = 200;
/** 기기당 하루 생성 횟수. 서버도 IP 기준으로 따로 막아요. */
export const DAILY_LIMIT = 5;
const MAX_SAVED = 20;

export interface AiScenario extends ScenarioScript {
  ai: true;
  /** 사용자가 적은 상황 원문 */
  input: string;
  createdAt: number;
}

const K = { list: 'aiScripts', quota: 'aiQuota', credit: 'aiCredit', device: 'deviceId' } as const;

/* ---------------- 저장 ---------------- */

export function loadAiScripts(): AiScenario[] {
  const list = load<AiScenario[]>(K.list, []);
  return Array.isArray(list) ? list : [];
}

export function getAiScript(id: string): AiScenario | undefined {
  return loadAiScripts().find((s) => s.id === id);
}

function saveAiScript(s: AiScenario) {
  save(K.list, [s, ...loadAiScripts().filter((x) => x.id !== s.id)].slice(0, MAX_SAVED));
}

export function deleteAiScript(id: string) {
  save(
    K.list,
    loadAiScripts().filter((x) => x.id !== id),
  );
}

export const isAiId = (id: string) => id.startsWith('ai-');

/* ---------------- 하루 횟수 ---------------- */

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

export function remainingToday(): number {
  const q = load<{ day: string; used: number }>(K.quota, { day: '', used: 0 });
  return q.day === today() ? Math.max(0, DAILY_LIMIT - q.used) : DAILY_LIMIT;
}

function countOne() {
  save(K.quota, { day: today(), used: DAILY_LIMIT - remainingToday() + 1 });
}

/**
 * 광고를 끝까지 봤는데 생성이 실패하면, 다음 한 번은 광고 없이 만들 수 있게 적립해 둬요.
 */
export const hasCredit = () => load<boolean>(K.credit, false);
export const setCredit = (v: boolean) => save(K.credit, v);

function deviceId(): string {
  let id = load<string>(K.device, '');
  if (!id) {
    id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    save(K.device, id);
  }
  return id;
}

/* ---------------- 생성 ---------------- */

export class AiError extends Error {
  constructor(
    message: string,
    /** rejected: 상황이 대본 대상이 아님(광고 적립 안 함), 나머지는 다시 시도 가능 */
    public readonly code: 'rejected' | 'bad_request' | 'rate_limited' | 'quota' | 'failed',
  ) {
    super(message);
  }
}

export function cleanSituation(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** 서버에 대본을 요청만 해요. 저장·횟수 차감은 commitAiScript에서 해요(광고를 끝까지 본 경우에만). */
export async function requestAiScript(situation: string, timeoutMs = 30_000): Promise<AiScenario> {
  const input = cleanSituation(situation);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${AI_API_URL}/v1/script`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Device-Id': deviceId() },
      body: JSON.stringify({ situation: input }),
      signal: ctrl.signal,
    });
  } catch {
    throw new AiError('인터넷 연결을 확인하고 다시 해 주세요.', 'failed');
  } finally {
    clearTimeout(timer);
  }

  let body: { script?: Omit<ScenarioScript, 'id'>; error?: string; message?: string } = {};
  try {
    body = await res.json();
  } catch {
    // 아래에서 실패로 처리해요.
  }
  if (!res.ok || !body.script) {
    const code =
      body.error === 'rejected' || body.error === 'bad_request' || body.error === 'quota'
        ? body.error
        : res.status === 429
          ? 'rate_limited'
          : 'failed';
    throw new AiError(body.message || '대본을 만들지 못했어요. 잠시 뒤에 다시 해 주세요.', code);
  }

  return {
    ...body.script,
    id: `ai-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    ai: true,
    input,
    createdAt: Date.now(),
  };
}

/** 광고를 본 뒤 대본을 저장하고, 예상 질문도 바로 열어 둬요. */
export function commitAiScript(s: AiScenario) {
  countOne();
  saveAiScript(s);
  const unlocked = load<string[]>(KEYS.unlocked, []);
  if (!unlocked.includes(s.id)) save(KEYS.unlocked, [...unlocked, s.id]);
}
