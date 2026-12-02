/**
 * 대본 템플릿 치환.
 * - `{key}`: 빈칸 값으로 바꿔요.
 * - `{key:을}`처럼 조사를 붙이면 값의 마지막 글자 받침에 맞춰 을/를, 이/가 등을 골라요.
 */

const JOSA: Record<string, [withFinal: string, withoutFinal: string]> = {
  을: ['을', '를'],
  를: ['을', '를'],
  이: ['이', '가'],
  가: ['이', '가'],
  은: ['은', '는'],
  는: ['은', '는'],
  과: ['과', '와'],
  와: ['과', '와'],
  으로: ['으로', '로'],
  로: ['으로', '로'],
  이에요: ['이에요', '예요'],
  예요: ['이에요', '예요'],
  이었어요: ['이었어요', '였어요'],
  였어요: ['이었어요', '였어요'],
};

/** 마지막 글자의 받침 정보. 한글이 아니면 숫자 읽기로 추정해요. */
function finalConsonant(text: string): { has: boolean; isRieul: boolean } {
  const trimmed = text.trim().replace(/[\s.,!?)\]'"]+$/, '');
  const last = trimmed.charAt(trimmed.length - 1);
  if (!last) return { has: false, isRieul: false };
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    return { has: jong !== 0, isRieul: jong === 8 };
  }
  // 숫자: 0(영) 1(일) 3(삼) 6(육) 7(칠) 8(팔) 은 받침, 1·7·8은 ㄹ 받침
  if (/[0-9]/.test(last)) {
    return { has: '013678'.includes(last), isRieul: '178'.includes(last) };
  }
  // 영문 등은 받침 없는 쪽으로 읽어요.
  return { has: false, isRieul: false };
}

export function pickJosa(word: string, josa: string): string {
  const pair = JOSA[josa];
  if (!pair) return josa;
  const { has, isRieul } = finalConsonant(word);
  if (pair[0] === '으로') {
    return has && !isRieul ? '으로' : '로';
  }
  return has ? pair[0] : pair[1];
}

export type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'blank'; key: string; text: string; filled: boolean };

const TOKEN = /\{([a-zA-Z]+)(?::([가-힣]+))?\}/g;

/**
 * 템플릿을 화면 표시용 조각으로 나눠요. 비어 있는 빈칸은 `[라벨]`로 보여줘요.
 */
export function segmentTemplate(
  template: string,
  values: Record<string, string>,
  labels: Record<string, string>,
): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of template.matchAll(TOKEN)) {
    const [whole, key, josa] = m;
    const idx = m.index ?? 0;
    if (idx > last) out.push({ kind: 'text', text: template.slice(last, idx) });
    const raw = (values[key] ?? '').trim();
    const filled = raw.length > 0;
    const shown = filled ? raw : `[${labels[key] ?? key}]`;
    out.push({ kind: 'blank', key, text: shown, filled });
    if (josa) out.push({ kind: 'text', text: pickJosa(filled ? raw : labels[key] ?? key, josa) });
    last = idx + whole.length;
  }
  if (last < template.length) out.push({ kind: 'text', text: template.slice(last) });
  return out;
}

export function fillTemplate(
  template: string,
  values: Record<string, string>,
  labels: Record<string, string>,
): string {
  return segmentTemplate(template, values, labels)
    .map((s) => s.text)
    .join('');
}
