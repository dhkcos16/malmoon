import type { ResultType } from '../types';

const W = 1080;
const H = 1350;
const FONT = `-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", "Malgun Gothic", sans-serif`;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** 결과 유형 카드를 Canvas로 그려 PNG data URL을 돌려줘요. */
/** icon을 주면 이모지 글자 대신 3D 아이콘 이미지를 그려요. */
export function drawResultCard(canvas: HTMLCanvasElement, type: ResultType, icon?: HTMLImageElement): string {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, type.colors[0]);
  grad.addColorStop(1, type.colors[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 배경 장식 원
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(W - 80, 160, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(60, H - 120, 200, 0, Math.PI * 2);
  ctx.fill();

  // 흰 카드
  const cx = 72;
  const cy = 150;
  const cw = W - cx * 2;
  const ch = H - 300;
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, cx, cy, cw, ch, 56);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#8B95A1';
  ctx.font = `600 40px ${FONT}`;
  ctx.fillText('나의 통화 전투력 유형', W / 2, cy + 120);

  if (icon) {
    const s = 250;
    ctx.drawImage(icon, W / 2 - s / 2, cy + 168, s, s);
  } else {
    ctx.font = `220px ${FONT}`;
    ctx.fillText(type.emoji, W / 2, cy + 400);
  }

  ctx.fillStyle = '#191F28';
  ctx.font = `800 92px ${FONT}`;
  ctx.fillText(type.name, W / 2, cy + 560);

  ctx.fillStyle = type.colors[1];
  ctx.font = `700 48px ${FONT}`;
  ctx.fillText(type.tagline, W / 2, cy + 640);

  ctx.fillStyle = '#4E5968';
  ctx.font = `500 40px ${FONT}`;
  const lines = wrapLines(ctx, type.description, cw - 140);
  lines.slice(0, 4).forEach((l, i) => ctx.fillText(l, W / 2, cy + 740 + i * 60));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 44px ${FONT}`;
  ctx.fillText('말문트기 · 3줄 대본으로 통화 연습', W / 2, H - 70);

  try {
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}
