import { describe, expect, it, vi } from 'vitest';
import { QuotaExceeded, extractText, generateWithWorkersAI, handle, parseGenerated, type Env, type Generate } from '../src/handler';
import { cleanSituation, sanitize, type Generated } from '../src/schema';

const ORIGIN = 'https://malmoon.apps.tossmini.com';
const env: Env = { AI: {} as Ai, ALLOWED_ORIGINS: `${ORIGIN},https://malmoon.private-apps.tossmini.com` };

const sample: Generated = {
  ok: true,
  reject_reason: '',
  title: '헬스장 환불 요청하기',
  emoji: '🏋️',
  category: 'refund',
  situation: '헬스장 회원권을 중간에 환불받고 싶을 때',
  blanks: [
    { key: 'gym', label: '헬스장 이름', placeholder: '말문짐' },
    { key: 'name', label: '이름', placeholder: '김토스' },
    { key: 'unused', label: '안 쓰는 빈칸', placeholder: 'x' },
    { key: 'Bad-Key', label: '잘못된 키', placeholder: 'x' },
  ],
  script: {
    greeting: '안녕하세요, {gym} 맞죠? 회원권 환불 문의드리려고요.',
    purpose: '{name:으로} 등록한 회원권, 남은 기간만큼 환불받고 싶어요. {ghost:을} 확인해 주세요.',
    closing: '처리되면 문자로 알려 주세요. 감사합니다.',
  },
  rebuttals: [
    { q: '위약금이 있어요.', a: '얼마인지 알려 주세요.' },
    { q: '성함이 어떻게 되세요?', a: '{name}입니다.' },
    { q: '방문하셔야 해요.', a: '언제 가면 될까요?' },
    { q: '넷째', a: '버려져야 해요' },
  ],
  sms: { polite: '안녕하세요, {name}입니다. 회원권 환불을 요청드립니다.', short: '{name} 회원권 환불 부탁드려요.' },
};

const post = (body: unknown, headers: Record<string, string> = { Origin: ORIGIN }) =>
  new Request('https://ai.example/v1/script', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('cleanSituation', () => {
  it('공백을 정리하고 길이를 검사한다', () => {
    expect(cleanSituation('  헬스장\n환불   받고 싶어  ')).toBe('헬스장 환불 받고 싶어');
    expect(cleanSituation('짧아')).toBeNull();
    expect(cleanSituation('가'.repeat(201))).toBeNull();
    expect(cleanSituation(42)).toBeNull();
  });
});

describe('sanitize', () => {
  it('빈칸·예상 질문을 앱 형식으로 다듬는다', () => {
    const s = sanitize(sample);
    expect(s.blanks.map((b) => b.key)).toEqual(['gym', 'name']);
    expect(s.script.purpose).toContain('{name:으로}');
    expect(s.script.purpose).toContain('[ghost]을');
    expect(s.rebuttals).toHaveLength(3);
    expect(s.emoji).toBe('🏋️');
  });
  it('필수 줄이 비면 실패한다', () => {
    expect(() => sanitize({ ...sample, script: { ...sample.script, closing: ' ' } })).toThrow();
  });
});

describe('handle', () => {
  const ok: Generate = async () => sample;

  it('허용된 Origin의 preflight에 CORS 헤더를 준다', async () => {
    const res = await handle(new Request('https://ai.example/v1/script', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env, ok);
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });

  it('다른 Origin은 막는다', async () => {
    const gen = vi.fn(ok);
    const res = await handle(post({ situation: '헬스장 환불 받고 싶어요' }, { Origin: 'https://evil.example' }), env, gen);
    expect(res.status).toBe(403);
    expect(gen).not.toHaveBeenCalled();
  });

  it('대본을 만들어 돌려준다', async () => {
    const res = await handle(post({ situation: '헬스장 환불 받고 싶어요' }), env, ok);
    expect(res.status).toBe(200);
    const { script } = (await res.json()) as { script: { title: string } };
    expect(script.title).toBe('헬스장 환불 요청하기');
  });

  it('잘못된 입력은 400', async () => {
    expect((await handle(post('not json'), env, ok)).status).toBe(400);
    expect((await handle(post({ situation: '앗' }), env, ok)).status).toBe(400);
  });

  it('모델이 거절하면 이유와 함께 422', async () => {
    const res = await handle(post({ situation: '친구인 척 전화하고 싶어' }), env, async () => ({ ...sample, ok: false, reject_reason: '남을 속이는 연락은 도와드릴 수 없어요.' }));
    expect(res.status).toBe(422);
    expect(((await res.json()) as { message: string }).message).toContain('속이는');
    expect((await handle(post({ situation: '헬스장 환불 받고 싶어요' }), env, async () => null)).status).toBe(422);
  });

  it('요청 제한에 걸리면 429', async () => {
    const limited: Env = { ...env, PER_CLIENT: { limit: async () => ({ success: false }) } };
    expect((await handle(post({ situation: '헬스장 환불 받고 싶어요' }), limited, ok)).status).toBe(429);
  });

  it('모델 호출이 실패하면 502', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await handle(post({ situation: '헬스장 환불 받고 싶어요' }), env, async () => { throw new Error('boom'); });
    expect(res.status).toBe(502);
  });
});

describe('Workers AI 응답 처리', () => {
  it('여러 응답 모양에서 글자를 꺼낸다', () => {
    expect(extractText({ response: 'a' })).toBe('a');
    expect(extractText({ choices: [{ message: { content: 'b' } }] })).toBe('b');
    expect(extractText({ output: [{ type: 'reasoning', content: [{ text: 'x' }] }, { type: 'message', content: [{ text: 'c' }] }] })).toBe('c');
    expect(extractText({ response: { ok: true } })).toBe('{"ok":true}');
  });

  it('코드 블록과 설명이 붙어도 JSON을 읽는다', () => {
    const g = parseGenerated('여기 있어요\n```json\n' + JSON.stringify(sample) + '\n```');
    expect(g.title).toBe('헬스장 환불 요청하기');
  });

  it('거절 응답은 나머지 필드가 없어도 읽는다', () => {
    const g = parseGenerated('{"ok":false,"reject_reason":"도와드리기 어려워요."}');
    expect(g.ok).toBe(false);
    expect(g.reject_reason).toBe('도와드리기 어려워요.');
  });

  it('형식이 틀리면 한 번 더 시도한다', async () => {
    const run = vi.fn().mockResolvedValueOnce({ response: '죄송해요' }).mockResolvedValueOnce({ response: JSON.stringify(sample) });
    const g = await generateWithWorkersAI('헬스장 환불', { ...env, AI: { run } as unknown as Ai });
    expect(run).toHaveBeenCalledTimes(2);
    expect(g?.title).toBe('헬스장 환불 요청하기');
  });

  it('무료 사용량을 다 쓰면 QuotaExceeded, 응답은 429 quota', async () => {
    const run = vi.fn().mockRejectedValue(new Error('4006: you have used up your daily free allocation of 10,000 neurons'));
    const quotaEnv = { ...env, AI: { run } as unknown as Ai };
    await expect(generateWithWorkersAI('헬스장 환불', quotaEnv)).rejects.toBeInstanceOf(QuotaExceeded);
    const res = await handle(post({ situation: '헬스장 환불 받고 싶어요' }), quotaEnv);
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: string }).error).toBe('quota');
  });
});
