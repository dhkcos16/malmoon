import { describe, expect, it } from 'vitest';
import { categories, phobiaTest, scenarios } from '../src/lib/data';
import { resolveType } from '../src/lib/test';

const TOKEN = /\{([a-zA-Z]+)(?::[가-힣]+)?\}/g;
const BANNED = /(불안|증상|진단|치료|공포|콜포비아|장애|질환)/;

describe('scenarios.json', () => {
  it('6개 카테고리 30종', () => {
    expect(scenarios).toHaveLength(30);
    for (const c of categories) {
      expect(scenarios.filter((s) => s.category === c.id)).toHaveLength(5);
    }
    expect(new Set(scenarios.map((s) => s.id)).size).toBe(30);
  });

  it.each(scenarios.map((s) => [s.id, s] as const))('%s: 빈칸 정의와 사용이 맞다', (_id, s) => {
    const keys = new Set(s.blanks.map((b) => b.key));
    const texts = [
      s.script.greeting,
      s.script.purpose,
      s.script.closing,
      ...s.rebuttals.flatMap((r) => [r.q, r.a]),
      s.sms.polite,
      s.sms.short,
    ];
    const used = new Set(texts.flatMap((t) => [...t.matchAll(TOKEN)].map((m) => m[1])));
    for (const k of used) expect(keys.has(k), `${k} 정의 없음`).toBe(true);
    for (const k of keys) expect(used.has(k), `${k} 안 쓰임`).toBe(true);
    expect(s.rebuttals).toHaveLength(3);
    for (const t of [s.title, s.situation, ...texts]) expect(t).not.toMatch(BANNED);
  });
});

describe('phobiaTest.json', () => {
  it('5문항, 각 4개 보기, 4유형을 모두 덮는다', () => {
    expect(phobiaTest.questions).toHaveLength(5);
    for (const q of phobiaTest.questions) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((o) => o.type)).size).toBe(4);
    }
  });

  it('추천 대본이 실제로 있다', () => {
    for (const t of Object.values(phobiaTest.types)) {
      expect(scenarios.some((s) => s.id === t.recommendedScenarioId)).toBe(true);
      expect(`${t.name}${t.tagline}${t.description}${t.tip}`).not.toMatch(BANNED);
    }
  });

  it('가장 많이 고른 유형, 동점이면 tieBreak 순서', () => {
    expect(resolveType(phobiaTest, ['pro', 'pro', 'pro', 'text', 'warmup'])).toBe('pro');
    expect(resolveType(phobiaTest, ['text', 'text', 'pro', 'pro', 'firststep'])).toBe('text');
    expect(resolveType(phobiaTest, ['warmup', 'text', 'firststep', 'pro', 'pro'])).toBe('pro');
    expect(resolveType(phobiaTest, ['warmup', 'text', 'firststep', 'pro', 'firststep'])).toBe('firststep');
  });
});

import { PERSONAS, QUESTIONS_PER_CALL, allOpponentLines, buildCallSteps, callVariants } from '../src/lib/callFlow';

describe('모의통화', () => {
  it('상황마다 통화 대본이 3개 이상이고, 예상 질문 2개를 서로 다르게 고른다', () => {
    for (const s of scenarios) {
      const vs = callVariants(s.id);
      expect(vs.length, s.id).toBeGreaterThanOrEqual(3);
      const combos = new Set(vs.map((v) => v.ask.join(',')));
      expect(combos.size, s.id).toBe(vs.length);
      for (const v of vs) {
        expect(v.ask).toHaveLength(QUESTIONS_PER_CALL);
        expect(new Set(v.ask).size).toBe(QUESTIONS_PER_CALL);
        for (const qi of v.ask) expect(s.rebuttals[qi], `${s.id} ask ${qi}`).toBeDefined();
        expect(Object.keys(PERSONAS)).toContain(v.voice);
      }
    }
  });

  it('상대·나를 번갈아 진행하고, 내 마무리 뒤 상대 끝인사로 끝난다', () => {
    for (const s of scenarios) {
      for (let i = 0; i < 3; i += 1) {
        const steps = buildCallSteps(s, i);
        expect(steps.map((x) => x.who).join(',')).toBe('them,me,them,me,them,me,them,me,them,me,them');
        const closing = steps[steps.length - 2];
        expect(closing.who === 'me' && closing.template).toBe(s.script.closing);
      }
    }
  });

  it('상대 대사에는 빈칸이 없어 미리 음성으로 만들 수 있다', () => {
    const lines = allOpponentLines(scenarios);
    expect(lines.length).toBeGreaterThan(300);
    for (const l of lines) {
      expect(l.text).not.toMatch(/\{/);
      expect(l.text).not.toMatch(BANNED);
    }
  });
});
