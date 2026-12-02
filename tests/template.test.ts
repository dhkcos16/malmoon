import { describe, expect, it } from 'vitest';
import { fillTemplate, pickJosa } from '../src/lib/template';

describe('pickJosa', () => {
  it('받침에 맞춰 조사를 고른다', () => {
    expect(pickJosa('지갑', '을')).toBe('을');
    expect(pickJosa('니트', '을')).toBe('를');
    expect(pickJosa('오전', '로')).toBe('으로');
    expect(pickJosa('목요일', '로')).toBe('로');
    expect(pickJosa('금요일 오후', '로')).toBe('로');
    expect(pickJosa('3시', '이었어요')).toBe('였어요');
    expect(pickJosa('3일', '이었어요')).toBe('이었어요');
    expect(pickJosa('모임', '은')).toBe('은');
    expect(pickJosa('이사 돕기', '는')).toBe('는');
  });
});

describe('fillTemplate', () => {
  const labels = { place: '가게 이름', wish: '희망 날짜' };
  it('값을 채우고 빈칸은 라벨로 남긴다', () => {
    expect(fillTemplate('{place} 맞죠?', { place: '말문식당' }, labels)).toBe('말문식당 맞죠?');
    expect(fillTemplate('{place} 맞죠?', {}, labels)).toBe('[가게 이름] 맞죠?');
  });
  it('조사를 값에 맞춘다', () => {
    expect(fillTemplate('{wish:로} 옮길까요?', { wish: '내일 오전' }, labels)).toBe('내일 오전으로 옮길까요?');
    expect(fillTemplate('{wish:로} 옮길까요?', { wish: '목요일' }, labels)).toBe('목요일로 옮길까요?');
  });
});
