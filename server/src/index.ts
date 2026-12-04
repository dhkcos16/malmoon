import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { SYSTEM_PROMPT, userMessage } from './prompt';
import { GeneratedSchema, InvalidOutput, cleanSituation, sanitize, type AiScript, type Generated } from './schema';

export interface Env {
  ANTHROPIC_API_KEY: string;
  MODEL?: string;
  ALLOWED_ORIGINS?: string;
  PER_CLIENT?: RateLimit;
  GLOBAL?: RateLimit;
}

/** 모델 호출 결과. refusal이면 null. */
export type Generate = (situation: string, env: Env) => Promise<Generated | null>;

export const generateWithClaude: Generate = async (situation, env) => {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 25_000 });
  const response = await client.messages.parse({
    model: env.MODEL || 'claude-haiku-5-5',
    max_tokens: 4000,
    system: SYSTEM_PROMPT,
    output_config: { effort: 'low', format: zodOutputFormat(GeneratedSchema) },
    messages: [{ role: 'user', content: userMessage(situation) }],
  });
  if (response.stop_reason === 'refusal') return null;
  if (!response.parsed_output) throw new InvalidOutput(`no parsed output (${response.stop_reason})`);
  return response.parsed_output;
};

type ErrorCode = 'bad_request' | 'rejected' | 'rate_limited' | 'busy' | 'failed' | 'forbidden' | 'not_found';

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

export async function handle(req: Request, env: Env, generate: Generate = generateWithClaude): Promise<Response> {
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
    if (e instanceof Anthropic.RateLimitError) {
      return fail('busy', '지금 요청이 많아요. 잠시 뒤에 다시 해 주세요.', 429, origin);
    }
    return fail('failed', '대본을 만들지 못했어요. 잠시 뒤에 다시 해 주세요.', 502, origin);
  }
}

export default {
  fetch: (req: Request, env: Env) => handle(req, env),
} satisfies ExportedHandler<Env>;
