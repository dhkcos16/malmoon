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

  /** 한 음. type·볼륨·길이를 받아 작게 울려요. */
  private tone(freq: number, t: number, dur: number, vol: number, type: OscillatorType = 'sine', slideTo?: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur * 0.6);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol * 1.4, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /** 버튼을 누를 때 부드러운 "톡" */
  tap() {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + 0.01;
      this.tone(520, t0, 0.12, 0.09, 'sine', 880);
      this.tone(1040, t0 + 0.03, 0.1, 0.02, 'sine');
    } catch {
      // 무시
    }
  }

  /** 티켓 사용: 부드러운 "톡" + 두 음 "또잉"(사인파만, 작게) */
  ticketUse() {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + 0.01;
      this.tone(520, t0, 0.12, 0.08, 'sine', 880);
      this.tone(783.99, t0 + 0.08, 0.45, 0.06, 'sine');
      this.tone(1046.5, t0 + 0.18, 0.6, 0.06, 'sine');
      this.tone(2093, t0 + 0.18, 0.35, 0.012, 'sine');
    } catch {
      // 무시
    }
  }

  /**
   * 티켓 선물 효과음(게임 보상 느낌). 상자 "퐁" → 올라가는 팡파르 → 티켓마다 코인 "띠링" → 반짝임.
   * 시간은 팝업 애니메이션(티켓이 0.35초부터 0.18초 간격으로 날아듦)에 맞췄어요.
   */
  gift(tickets = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + 0.03;
      // 상자 터지는 "퐁"
      this.tone(220, t0, 0.18, 0.18, 'sine', 660);
      this.tone(330, t0, 0.12, 0.06, 'triangle', 990);
      // 팡파르: 도-미-솔-높은 도 (C5 E5 G5 C6)
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        const t = t0 + 0.08 + i * 0.07;
        this.tone(f, t, 0.28, 0.09, 'triangle');
        this.tone(f * 2, t, 0.18, 0.025, 'square');
      });
      // 티켓마다 코인 "띠링"(B5 → E6)
      for (let i = 0; i < Math.min(tickets, 5); i++) {
        const t = t0 + 0.4 + i * 0.18;
        this.tone(987.77, t, 0.09, 0.07, 'square');
        this.tone(1318.5, t + 0.07, 0.4, 0.07, 'square');
        this.tone(1318.5, t + 0.07, 0.5, 0.06, 'sine');
      }
      // 마지막 반짝임
      const tEnd = t0 + 0.45 + Math.min(tickets, 5) * 0.18;
      [2093, 2637, 3136, 2637, 3520].forEach((f, i) => this.tone(f, tEnd + i * 0.045, 0.25, 0.025, 'sine'));
    } catch {
      // 무시
    }
  }
}

export const sfx = new Sfx();
