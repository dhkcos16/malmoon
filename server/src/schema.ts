import { z } from 'zod';

export const CATEGORIES = ['reserve', 'refund', 'landlord', 'work', 'decline', 'public'] as const;

/** 모델이 채우는 JSON. 개수·길이 제한은 구조화 출력이 다 지원하지 않아서 sanitize에서 검사해요. */
export const GeneratedSchema = z.object({
  ok: z.boolean(),
  reject_reason: z.string(),
  title: z.string(),
  emoji: z.string(),
  category: z.enum(CATEGORIES),
  situation: z.string(),
  blanks: z.array(z.object({ key: z.string(), label: z.string(), placeholder: z.string() })),
  script: z.object({ greeting: z.string(), purpose: z.string(), closing: z.string() }),
  rebuttals: z.array(z.object({ q: z.string(), a: z.string() })),
  sms: z.object({ polite: z.string(), short: z.string() }),
});
export type Generated = z.infer<typeof GeneratedSchema>;

/** 앱의 ScenarioScript와 같은 모양(id는 앱이 붙여요). */
export interface AiScript {
  category: (typeof CATEGORIES)[number];
  title: string;
  emoji: string;
  situation: string;
  blanks: { key: string; label: string; placeholder: string }[];
  script: { greeting: string; purpose: string; closing: string };
  rebuttals: { q: string; a: string }[];
  sms: { polite: string; short: string };
}

export const SITUATION_MIN = 5;
export const SITUATION_MAX = 200;

/** 사용자가 입력한 상황을 정리해요. 너무 짧거나 길면 null. */
export function cleanSituation(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const s = input.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length < SITUATION_MIN || s.length > SITUATION_MAX) return null;
  return s;
}

const TOKEN = /\{([a-zA-Z]+)(?::([가-힣]+))?\}/g;
const KEY = /^[a-z][a-zA-Z]{0,19}$/;
const cut = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

function firstGrapheme(s: string): string {
  const first = new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(s.trim())[Symbol.iterator]().next();
  return first.done ? '' : first.value.segment;
}

export class InvalidOutput extends Error {}

/**
 * 모델 출력을 앱에서 그대로 써도 되게 다듬어요.
 * - 빈칸 key 형식 검사, 정의 안 된 빈칸은 글자로 바꾸고, 안 쓰인 빈칸은 빼요.
 * - 예상 질문은 3개(최소 2개), 글자 수 제한.
 */
export function sanitize(g: Generated): AiScript {
  const blanks = g.blanks
    .filter((b) => KEY.test(b.key) && b.label.trim())
    .slice(0, 5)
    .map((b) => ({ key: b.key, label: cut(b.label, 12), placeholder: cut(b.placeholder, 20) }));
  const labelOf = new Map(blanks.map((b) => [b.key, b.label]));

  const fix = (text: string, n: number) =>
    cut(
      text.replace(TOKEN, (whole, key: string, josa?: string) =>
        labelOf.has(key) ? whole : `[${key}]${josa ?? ''}`,
      ),
      n,
    );

  const script = {
    greeting: fix(g.script.greeting, 120),
    purpose: fix(g.script.purpose, 160),
    closing: fix(g.script.closing, 120),
  };
  const rebuttals = g.rebuttals
    .filter((r) => r.q.trim() && r.a.trim())
    .slice(0, 3)
    .map((r) => ({ q: fix(r.q, 80), a: fix(r.a, 120) }));
  const sms = { polite: fix(g.sms.polite, 200), short: fix(g.sms.short, 100) };

  if (!script.greeting || !script.purpose || !script.closing || rebuttals.length < 2 || !sms.polite || !sms.short) {
    throw new InvalidOutput('incomplete script');
  }

  const used = new Set(
    [...Object.values(script), ...rebuttals.flatMap((r) => [r.q, r.a]), ...Object.values(sms)].flatMap((t) =>
      [...t.matchAll(TOKEN)].map((m) => m[1]),
    ),
  );

  return {
    category: g.category,
    title: cut(g.title, 20) || '내 상황 대본',
    emoji: firstGrapheme(g.emoji) || '📞',
    situation: cut(g.situation, 40),
    blanks: blanks.filter((b) => used.has(b.key)),
    script,
    rebuttals,
    sms,
  };
}
