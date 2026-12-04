/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_REWARDED_AD_GROUP_ID?: string;
  /** AI 맞춤 대본 Worker 주소. 비우면 AI 기능이 숨겨져요. */
  readonly VITE_AI_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
