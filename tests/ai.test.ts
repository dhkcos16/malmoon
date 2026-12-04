import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiError, requestAiScript } from '../src/lib/ai';
import { parseHash } from '../src/lib/router';

const script = {
  category: 'refund',
  title: '헬스장 환불 요청하기',
  emoji: '🏋️',
  situation: '헬스장 회원권을 환불받고 싶을 때',
  blanks: [],
  script: { greeting: '안녕하세요.', purpose: '환불받고 싶어요.', closing: '감사합니다.' },
  rebuttals: [{ q: '위약금이 있어요.', a: '얼마인가요?' }],
  sms: { polite: '환불 부탁드립니다.', short: '환불 부탁드려요.' },
};

const reply = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

afterEach(() => vi.unstubAllGlobals());

describe('requestAiScript', () => {
  it('받은 대본에 ai- id와 입력 원문을 붙인다', async () => {
    const fetchMock = reply(200, { script });
    vi.stubGlobal('fetch', fetchMock);
    const s = await requestAiScript('  헬스장   환불 받고 싶어요 ');
    expect(s.id).toMatch(/^ai-/);
    expect(s.ai).toBe(true);
    expect(s.input).toBe('헬스장 환불 받고 싶어요');
    expect(s.title).toBe('헬스장 환불 요청하기');
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ situation: '헬스장 환불 받고 싶어요' });
  });

  it('서버 거절 메시지를 그대로 보여 준다', async () => {
    vi.stubGlobal('fetch', reply(422, { error: 'rejected', message: '남을 속이는 연락은 도와드릴 수 없어요.' }));
    await expect(requestAiScript('친구인 척 전화하고 싶어')).rejects.toMatchObject({ code: 'rejected', message: '남을 속이는 연락은 도와드릴 수 없어요.' });
  });

  it('무료 사용량 소진은 quota 코드와 서버 안내 문구', async () => {
    vi.stubGlobal('fetch', reply(429, { error: 'quota', message: '오늘 준비한 무료 AI 사용량을 다 썼어요. 내일 오전 9시부터 다시 만들 수 있어요.' }));
    await expect(requestAiScript('헬스장 환불 받고 싶어요')).rejects.toMatchObject({ code: 'quota', message: expect.stringContaining('내일 오전 9시') });
  });

  it('429는 rate_limited, 네트워크 오류는 failed', async () => {
    vi.stubGlobal('fetch', reply(429, { error: 'busy', message: '지금 요청이 많아요.' }));
    await expect(requestAiScript('헬스장 환불 받고 싶어요')).rejects.toMatchObject({ code: 'rate_limited' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const err = await requestAiScript('헬스장 환불 받고 싶어요').catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.code).toBe('failed');
  });
});

describe('router', () => {
  it('AI 화면과 미리 채울 상황을 읽는다', () => {
    expect(parseHash('#/ai')).toEqual({ name: 'ai', q: '' });
    expect(parseHash(`#/ai?q=${encodeURIComponent('헬스장 환불')}`)).toEqual({ name: 'ai', q: '헬스장 환불' });
  });
});
