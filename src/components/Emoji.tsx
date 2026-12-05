/**
 * 기기마다 모양이 다른 시스템 이모지 대신, 앱에 넣어 둔 3D 아이콘(Microsoft Fluent Emoji 3D, MIT)을 보여 줘요.
 * 데이터에는 이모지 문자를 그대로 두고, 화면에서만 같은 이모지의 이미지로 바꿔 그려요.
 * 아이콘이 없는 이모지(AI가 고른 이모지 등)는 fallback 이모지의 아이콘, 그것도 없으면 글자 그대로 보여 줘요.
 */
const small = import.meta.glob('../assets/icons/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>;
const large = import.meta.glob('../assets/icons/lg/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>;

function byCode(files: Record<string, string>): Map<string, string> {
  const map = new Map<string, string>();
  for (const [path, url] of Object.entries(files)) {
    const name = path.split('/').pop()!.replace('.webp', '');
    map.set(name, url);
  }
  return map;
}

const SMALL = byCode(small);
const LARGE = byCode(large);

/** 이모지 문자를 파일 이름(코드포인트를 '-'로 이은 것, FE0F 제외)으로 바꿔요. */
export function emojiCode(char: string): string {
  return [...char.trim()]
    .map((c) => c.codePointAt(0)!)
    .filter((cp) => cp !== 0xfe0f)
    .map((cp) => cp.toString(16))
    .join('-');
}

/** 이모지 아이콘 주소. 큰 크기(64px 이상)는 고해상도 파일이 있으면 그걸 써요. */
export function emojiUrl(char: string, large = false): string | undefined {
  const code = emojiCode(char);
  return (large && LARGE.get(code)) || SMALL.get(code) || LARGE.get(code);
}

export function hasEmojiIcon(char: string): boolean {
  return !!emojiUrl(char);
}

type Props = {
  char: string;
  /** 화면에 보일 크기(px) */
  size: number;
  /** char의 아이콘이 없을 때 대신 쓸 이모지 */
  fallback?: string;
  className?: string;
};

export function Emoji({ char, size, fallback, className }: Props) {
  const big = size >= 56;
  const url = emojiUrl(char, big) ?? (fallback ? emojiUrl(fallback, big) : undefined);
  if (!url) {
    return (
      <span className={className} style={{ fontSize: Math.round(size * 0.85), lineHeight: 1 }} aria-hidden>
        {char || fallback}
      </span>
    );
  }
  return (
    <img
      className={`emoji-icon ${className ?? ''}`}
      src={url}
      width={size}
      height={size}
      alt=""
      aria-hidden
      draggable={false}
      decoding="async"
    />
  );
}
