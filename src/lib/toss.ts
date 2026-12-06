/**
 * 앱인토스 SDK 호출을 한곳에 모아요.
 * 토스 앱 밖(로컬 브라우저)에서도 화면이 멈추지 않도록 모든 호출은 실패 시 대체 동작을 가져요.
 */
import {
  Analytics,
  Clipboard,
  Share,
  generateHapticFeedback,
  loadFullScreenAd,
  saveBase64Data,
  showFullScreenAd,
} from '@apps-in-toss/web-framework';

export const APP_NAME = 'malmoon';

/* ---------------- 지표 ---------------- */

export type MetricEvent =
  | 'script_complete'
  | 'sms_copy'
  | 'share_click'
  | 'rehearsal_unlock'
  | 'test_complete'
  | 'scenario_open'
  | 'rehearsal_start'
  | 'rehearsal_complete'
  | 'ai_open'
  | 'ai_generate'
  | 'ai_fail'
  | 'ticket_grant'
  | 'situation_unlock'
  | 'situation_locked_view';

export function logEvent(name: MetricEvent, params: Record<string, string | number | boolean> = {}) {
  try {
    void Analytics.log({ log_name: name, log_type: 'event', params }).catch(() => undefined);
  } catch {
    // 미지원 환경에서는 조용히 무시해요.
  }
  if (import.meta.env.DEV) console.info('[metric]', name, params);
}

/* ---------------- 햅틱 ---------------- */

type Haptic = 'tap' | 'tickWeak' | 'softMedium' | 'success' | 'confetti';

/** 토스 앱의 가벼운 진동. 토스 앱 밖이나 미지원 기기에서는 조용히 넘어가요. */
export function haptic(type: Haptic = 'tap') {
  try {
    void generateHapticFeedback({ type }).catch(() => undefined);
  } catch {
    // 무시
  }
}

/* ---------------- 복사 ---------------- */

export async function copyText(text: string): Promise<boolean> {
  try {
    await Clipboard.setText(text);
    return true;
  } catch {
    // 토스 앱 밖이거나 권한이 없으면 브라우저 방식으로 시도해요.
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 아래 마지막 방법으로 넘어가요.
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

/* ---------------- 공유 ---------------- */

/** 공유 링크로 들어온 사람이 바로 테스트 화면을 보도록 딥링크에 화면과 UTM을 붙여요. */
export function buildShareDeepLink(typeId: string): string {
  const q = new URLSearchParams({
    screen: 'test',
    utm_source: 'toss_share',
    utm_medium: 'result_card',
    utm_campaign: `type_${typeId}`,
  });
  return `intoss://${APP_NAME}?${q.toString()}`;
}

export async function shareMessage(buildMessage: (link: string) => string, deepLink: string): Promise<'shared' | 'copied' | 'failed'> {
  let link = deepLink;
  try {
    link = await Share.createLink({ path: deepLink });
  } catch {
    // 링크 생성이 안 되면 딥링크 그대로 써요.
  }
  const message = buildMessage(link);
  try {
    await Share.sendMessage({ message });
    return 'shared';
  } catch {
    // 토스 앱 밖에서는 브라우저 공유 → 복사 순서로 시도해요.
  }
  try {
    if (navigator.share) {
      await navigator.share({ text: message });
      return 'shared';
    }
  } catch {
    // 사용자가 취소했거나 미지원
  }
  return (await copyText(message)) ? 'copied' : 'failed';
}

/** 결과 카드 PNG를 기기에 저장해요. 토스 앱 밖에서는 브라우저 다운로드로 대신해요. */
export async function savePng(dataUrl: string, fileName: string): Promise<boolean> {
  const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  try {
    await saveBase64Data({ data: base64, fileName, mimeType: 'image/png' });
    return true;
  } catch {
    // 아래 브라우저 방식으로 시도해요.
  }
  try {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName;
    a.click();
    return true;
  } catch {
    return false;
  }
}

/* ---------------- 보상형 광고 ---------------- */

/**
 * 광고 그룹 ID.
 * - 출시 빌드: `.env.production`의 VITE_REWARDED_AD_GROUP_ID(콘솔에서 발급받은 실광고 ID)
 * - 개발: 앱인토스 테스트용 리워드 광고 ID
 */
export const REWARDED_AD_GROUP_ID: string =
  import.meta.env.VITE_REWARDED_AD_GROUP_ID || (import.meta.env.DEV ? 'ait-ad-test-rewarded-id' : '');

function adsSupported(): boolean {
  if (!REWARDED_AD_GROUP_ID) return false;
  try {
    return loadFullScreenAd.isSupported() && showFullScreenAd.isSupported();
  } catch {
    return false;
  }
}

type AdState = 'idle' | 'loading' | 'loaded' | 'unavailable';

/**
 * 보상형 광고를 미리 불러오고, 끝까지 본 경우에만 보상을 줘요.
 * 광고를 불러올 수 없는 환경이면 막히지 않도록 무료로 열어 줘요(설계서: 광고가 안 뜨면 1회 무료).
 */
export class RewardedAd {
  private state: AdState = 'idle';
  private cleanup: (() => void) | null = null;

  preload() {
    if (this.state === 'loading' || this.state === 'loaded') return;
    if (!adsSupported()) {
      this.state = 'unavailable';
      return;
    }
    this.state = 'loading';
    try {
      this.cleanup?.();
      this.cleanup = loadFullScreenAd({
        options: { adGroupId: REWARDED_AD_GROUP_ID },
        onEvent: (e) => {
          if (e.type === 'loaded') this.state = 'loaded';
        },
        onError: () => {
          this.state = 'unavailable';
        },
      });
    } catch {
      this.state = 'unavailable';
    }
  }

  /**
   * @returns 'rewarded' 끝까지 봄, 'free' 광고를 못 띄워 무료로 열림, 'skipped' 중간에 닫음
   */
  show(): Promise<'rewarded' | 'free' | 'skipped'> {
    if (this.state !== 'loaded') {
      return Promise.resolve('free');
    }
    return new Promise((resolve) => {
      let earned = false;
      let settled = false;
      const done = (r: 'rewarded' | 'free' | 'skipped') => {
        if (settled) return;
        settled = true;
        this.state = 'idle';
        resolve(r);
        // 다음 대본을 위해 다시 미리 불러와요.
        this.preload();
      };
      try {
        showFullScreenAd({
          options: { adGroupId: REWARDED_AD_GROUP_ID },
          onEvent: (e) => {
            // 보상은 끝까지 본 시점(userEarnedReward)에 바로 지급해요.
            if (e.type === 'userEarnedReward') {
              earned = true;
              done('rewarded');
            }
            if (e.type === 'dismissed') done(earned ? 'rewarded' : 'skipped');
            if (e.type === 'failedToShow') done('free');
          },
          onError: () => done(earned ? 'rewarded' : 'free'),
        });
      } catch {
        done('free');
      }
    });
  }

  dispose() {
    try {
      this.cleanup?.();
    } catch {
      // 무시
    }
    this.cleanup = null;
  }
}
