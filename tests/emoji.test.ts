import { describe, expect, it } from 'vitest';
import { categories, phobiaTest, scenarios } from '../src/lib/data';
import { emojiCode, emojiUrl } from '../src/components/Emoji';

describe('3D 이모지 아이콘', () => {
  it('모든 상황·카테고리·유형 이모지에 아이콘이 있어요', () => {
    const all = [
      ...scenarios.map((s) => s.emoji),
      ...categories.map((c) => c.emoji),
      ...Object.values(phobiaTest.types).map((t) => t.emoji),
      '⚡', '✍️', '🎁', '🎉', '⏰', '🔒', '✨',
    ];
    const missing = all.filter((e) => !emojiUrl(e));
    expect(missing).toEqual([]);
  });

  it('변형 선택자(FE0F)가 있어도 없어도 같은 아이콘이에요', () => {
    expect(emojiCode('🍽️')).toBe(emojiCode('🍽'));
    expect(emojiUrl('🗓️')).toBe(emojiUrl('🗓'));
  });

  it('큰 크기는 고해상도 아이콘을 써요', () => {
    expect(emojiUrl('🎁', true)).not.toBe(emojiUrl('🎁'));
  });
});
