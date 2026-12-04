/**
 * 모의통화 상대 대사를 ElevenLabs로 한 번만 생성해 public/voice/*.mp3 로 저장해요.
 * 앱은 이 파일만 재생하므로 API 키가 번들에 들어가지 않아요.
 *
 *   ELEVENLABS_API_KEY=sk_... npx vite-node scripts/generate-voices.ts -- --list
 *   ELEVENLABS_API_KEY=sk_... npm run voices            # 기본 목소리(Han)
 *   ELEVENLABS_API_KEY=sk_... ELEVENLABS_VOICE_ID=<voice_id> npm run voices -- --force
 *
 * 이미 만든 문장은 건너뛰어요(--force 로 다시 생성).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import scenarios from '../src/data/scenarios.json';
import { allOpponentLines } from '../src/lib/callFlow';
import type { ScenarioScript } from '../src/types';

const API = 'https://api.elevenlabs.io/v1';
const DEFAULT_VOICE_ID = '8jHHF8rMqMlg8if2mOUe';
const key = process.env.ELEVENLABS_API_KEY ?? process.env.LEVENLABS_API_KEY;
const args = process.argv.slice(2);
const root = resolve(__dirname, '..');
const outDir = resolve(root, 'public/voice');
const manifestPath = resolve(root, 'src/data/voiceManifest.json');

if (!key) {
  console.error('ELEVENLABS_API_KEY 환경 변수가 없어요.');
  process.exit(1);
}

async function listVoices() {
  const res = await fetch(`${API}/voices`, { headers: { 'xi-api-key': key! } });
  if (!res.ok) throw new Error(`voices ${res.status}: ${await res.text()}`);
  const { voices } = (await res.json()) as { voices: { voice_id: string; name: string; labels?: Record<string, string> }[] };
  for (const v of voices) console.log(v.voice_id, v.name, JSON.stringify(v.labels ?? {}));
}

async function main() {
  if (args.includes('--list')) return listVoices();
  // 기본 목소리: 공유 라이브러리의 'Han - Conversational'(한국어, 젊은 여성, 편안한 대화체).
  // 다른 목소리를 쓰려면 ELEVENLABS_VOICE_ID 를 넘기고 --force 로 다시 만들어요.
  const voiceId = process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;
  const model = process.env.ELEVENLABS_MODEL_ID ?? 'eleven_multilingual_v2';
  const force = args.includes('--force');
  mkdirSync(outDir, { recursive: true });
  const manifest: Record<string, string> = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
  const lines = allOpponentLines(scenarios as ScenarioScript[]);
  let made = 0;
  for (const text of lines) {
    const file = `${createHash('sha1').update(`${voiceId}:${text}`).digest('hex').slice(0, 12)}.mp3`;
    if (!force && manifest[text] === file && existsSync(resolve(outDir, file))) continue;
    const res = await fetch(`${API}/text-to-speech/${voiceId}?output_format=mp3_44100_64`, {
      method: 'POST',
      headers: { 'xi-api-key': key!, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text,
        model_id: model,
        language_code: 'ko',
        voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.2, use_speaker_boost: true },
      }),
    });
    if (!res.ok) throw new Error(`tts ${res.status} for "${text}": ${await res.text()}`);
    writeFileSync(resolve(outDir, file), Buffer.from(await res.arrayBuffer()));
    manifest[text] = file;
    made += 1;
    console.log(`✓ ${text}`);
  }
  // 더 이상 쓰지 않는 문장은 목록에서 빼요.
  for (const t of Object.keys(manifest)) if (!lines.includes(t)) delete manifest[t];
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`완료: 새로 ${made}개, 전체 ${Object.keys(manifest).length}/${lines.length}개`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
