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

  /**
   * 재생이 끝날 때까지 기다려요. 음성이 없거나 재생이 막히면 바로, 길어도 maxMs 뒤에는 끝나요.
   * stop()을 부르면 기다리던 쪽도 바로 풀려요.
   */
  playToEnd(voice: string, text: string, maxMs = 4000): Promise<void> {
    if (!voiceUrl(voice, text)) return Promise.resolve();
    return new Promise((done) => {
      let finished = false;
      const end = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        this.el?.removeEventListener('ended', end);
        this.el?.removeEventListener('error', end);
        this.el?.removeEventListener('pause', end);
        done();
      };
      const timer = window.setTimeout(end, maxMs);
      void this.play(voice, text).then(() => {
        if (!this.el || this.el.paused) return end();
        this.el.addEventListener('ended', end);
        this.el.addEventListener('error', end);
        this.el.addEventListener('pause', end);
      });
    });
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

/**
 * 통화 성공 효과음. 파일 없이 Web Audio로 작은 두 음 차임을 만들어요.
 * 웹뷰 자동재생 제한 때문에 unlock()을 통화 시작 탭 안에서 먼저 불러 둬요.
 */
class Sfx {
  private ctx: AudioContext | null = null;

  unlock() {
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!this.ctx) this.ctx = new Ctx();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      // 효과음은 없어도 돼요.
    }
  }

  success() {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + 0.05;
      // 도(C6) → 미(E6) → 솔(G6), 아주 작게
      [1046.5, 1318.5, 1568].forEach((freq, i) => {
        const t = t0 + i * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.08, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.55);
      });
    } catch {
      // 무시
    }
  }
}

export const sfx = new Sfx();
