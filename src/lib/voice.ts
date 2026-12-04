import manifest from '../data/voiceManifest.json';
import { lineKey } from './callFlow';

const files = manifest as Record<string, string>;

/** 상대 대사의 미리 만든 mp3 경로. 아직 생성되지 않은 문장이면 null이라 글자로만 보여줘요. */
export function voiceUrl(voice: string, text: string): string | null {
  const f = files[lineKey(voice, text)];
  return f ? `./voice/${f}` : null;
}

export function hasVoices(): boolean {
  return Object.keys(files).length > 0;
}

/**
 * 오디오 재생기. 웹뷰 자동재생 제한 때문에 play()는 반드시 사용자 탭 이벤트 안에서 불러야 해요.
 * 엘리먼트 하나를 재사용해서 첫 탭 이후에도 재생 권한이 유지되게 해요.
 */
class VoicePlayer {
  private el: HTMLAudioElement | null = null;

  play(voice: string, text: string): Promise<void> {
    const url = voiceUrl(voice, text);
    if (!url) return Promise.resolve();
    try {
      if (!this.el) this.el = new Audio();
      this.el.pause();
      this.el.src = url;
      this.el.currentTime = 0;
      return this.el.play().catch(() => undefined);
    } catch {
      return Promise.resolve();
    }
  }

  stop() {
    try {
      this.el?.pause();
    } catch {
      // 무시
    }
  }
}

export const voicePlayer = new VoicePlayer();
