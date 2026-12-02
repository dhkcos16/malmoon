import type { PhobiaTest, TypeId } from '../types';

/** 고른 보기들의 유형을 세어 가장 많은 유형을 돌려줘요. 점수는 화면에 보여주지 않아요. */
export function resolveType(test: PhobiaTest, answers: TypeId[]): TypeId {
  const counts: Record<TypeId, number> = { pro: 0, warmup: 0, text: 0, firststep: 0 };
  for (const a of answers) counts[a] += 1;
  let best: TypeId = test.tieBreak[0];
  for (const t of test.tieBreak) {
    if (counts[t] > counts[best]) best = t;
  }
  return best;
}

export function isTypeId(v: unknown): v is TypeId {
  return v === 'pro' || v === 'warmup' || v === 'text' || v === 'firststep';
}
