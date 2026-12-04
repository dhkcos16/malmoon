import { SYSTEM_PROMPT, userMessage } from './prompt';
import { GeneratedSchema, InvalidOutput, cleanSituation, sanitize, type AiScript, type Generated } from './schema';

export interface Env {
  AI: Ai;
  MODEL?: string;
  ALLOWED_ORIGINS?: string;
  PER_CLIENT?: RateLimit;
  GLOBAL?: RateLimit;
}

export const DEFAULT_MODEL = '@cf/openai/gpt-oss-120b';

/** Workers AI 하루 무료 사용량(10,000 뉴런)을 다 쓴 경우. 무료 플랜에서는 과금 대신 이 오류가 나요. */
export class QuotaExceeded extends Error {}

/** 모델 응답 모양이 모델마다 달라서(response 문자열/객체, OpenAI식 choices) 글자만 꺼내요. */
export function extractText(result: unknown): string {
  if (typeof result === 'string') return result;
  if (!result || typeof result !== 'object') return '';
  const r = result as Record<string, unknown>;
  if (typeof r.response === 'string') return r.response;
  if (r.response && typeof r.response === 'object') return JSON.stringify(r.response);
  const choices = r.choices as { message?: { content?: unknown } }[] | undefined;
  const content = choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  const output = r.output as { type?: string; content?: { text?: string }[] }[] | undefined;
  if (Array.isArray(output)) {
    return output
      .filter((o) => o.type === 'message')
      .flatMap((o) => o.content ?? [])
      .map((c) => c.text ?? '')
      .join('');
  }
  return '';
}

/** 글자에서 JSON 객체를 찾아 스키마로 검사해요. 코드 블록·앞뒤 설명이 붙어도 괜찮아요. */
export function parseGenerated(text: string): Generated {
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const a = cleaned.indexOf('{');
  const b = cleaned.lastIndexOf('}');
  if (a < 0 || b <= a) throw new InvalidOutput('no json object');
  let raw: unknown;
  try {
    raw = JSON.parse(cleaned.slice(a, b + 1));
  } catch {
    throw new InvalidOutput('invalid json');
  }
  // 거절 응답은 나머지 필드가 비어 있을 수 있어요.
  if (raw && typeof raw === 'object' && (raw as { ok?: unknown }).ok === false) {
    const reason = (raw as { reject_reason?: unknown }).reject_reason;
    return { ...EMPTY, ok: false, reject_reason: typeof reason === 'string' ? reason : '' };
  }
  const parsed = GeneratedSchema.safeParse(raw);
  if (!parsed.success) throw new InvalidOutput('schema mismatch');
  return parsed.data;
}

const EMPTY: Generated = {
  ok: false,
  reject_reason: '',
  title: '',
  emoji: '',
  category: 'reserve',
  situation: '',
  blanks: [],
  script: { greeting: '', purpose: '', closing: '' },
  rebuttals: [],
  sms: { polite: '', short: '' },
};

const isQuotaError = (e: unknown) =>
  /4006|neuron|free allocation|daily.*(limit|quota)|quota/i.test(e instanceof Error ? e.message : String(e));

/** 모델 호출 결과. 형식이 틀리면 한 번 더 시도해요. */
export type Generate = (situation: string, env: Env) => Promise<Generated | null>;

export const generateWithWorkersAI: Generate = async (situation, env) => {
  const model = (env.MODEL || DEFAULT_MODEL) as keyof AiModels;
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let result: unknown;
    try {
      result = await env.AI.run(model, {
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage(situation) },
        ],
        max_tokens: 3000,
        temperature: 0.6,
      } as never);
    } catch (e) {
      if (isQuotaError(e)) throw new QuotaExceeded(e instanceof Error ? e.message : String(e));
      throw e;
    }
    try {
      return parseGenerated(extractText(result));
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
};

type ErrorCode = 'bad_request' | 'rejected' | 'rate_limited' | 'busy' | 'quota' | 'failed' | 'forbidden' | 'not_found';

function allowedOrigin(req: Request, env: Env): string | null {
  const origin = req.headers.get('Origin');
  if (!origin) return null;
  const list = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : null;
}

function json(body: unknown, status: number, origin: string | null): Response {
  const headers: Record<string, string> = { 'Content-Type': 'application/json; charset=utf-8', Vary: 'Origin' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return new Response(JSON.stringify(body), { status, headers });
}

const fail = (code: ErrorCode, message: string, status: number, origin: string | null) =>
  json({ error: code, message }, status, origin);

export async function handle(req: Request, env: Env, generate: Generate = generateWithWorkersAI): Promise<Response> {
  const url = new URL(req.url);
  const origin = allowedOrigin(req, env);

  if (req.method === 'OPTIONS') {
    if (!origin) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Device-Id',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    });
  }

  if (url.pathname === '/health') return json({ ok: true }, 200, origin);
  if (url.pathname !== '/v1/script' || req.method !== 'POST') return fail('not_found', '없는 주소예요.', 404, origin);
  // 브라우저 밖에서 키를 몰래 쓰는 걸 줄이려고 허용된 Origin만 받아요.
  if (!origin) return fail('forbidden', '허용되지 않은 요청이에요.', 403, null);

  let body: { situation?: unknown };
  try {
    body = await req.json();
  } catch {
    return fail('bad_request', '요청 형식이 올바르지 않아요.', 400, origin);
  }
  const situation = cleanSituation(body?.situation);
  if (!situation) return fail('bad_request', '상황을 5자 이상 200자 이하로 적어 주세요.', 400, origin);

  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  const device = (req.headers.get('X-Device-Id') ?? '').slice(0, 64);
  if (env.GLOBAL && !(await env.GLOBAL.limit({ key: 'all' })).success) {
    return fail('busy', '지금 요청이 많아요. 잠시 뒤에 다시 해 주세요.', 429, origin);
  }
  if (env.PER_CLIENT && !(await env.PER_CLIENT.limit({ key: `${ip}|${device}` })).success) {
    return fail('rate_limited', '조금 천천히 해 주세요. 1분 뒤에 다시 만들 수 있어요.', 429, origin);
  }

  try {
    const generated = await generate(situation, env);
    if (!generated) return fail('rejected', '이 상황은 대본을 만들어 드리기 어려워요.', 422, origin);
    if (!generated.ok) {
      return fail('rejected', generated.reject_reason.trim() || '이 상황은 대본을 만들어 드리기 어려워요.', 422, origin);
    }
    const script: AiScript = sanitize(generated);
    return json({ script }, 200, origin);
  } catch (e) {
    console.error('generate failed', e instanceof Error ? e.message : e);
    if (e instanceof QuotaExceeded) {
      return fail('quota', '오늘 준비한 무료 AI 사용량을 다 썼어요. 내일 오전 9시부터 다시 만들 수 있어요.', 429, origin);
    }
    return fail('failed', '대본을 만들지 못했어요. 잠시 뒤에 다시 해 주세요.', 502, origin);
  }
}
