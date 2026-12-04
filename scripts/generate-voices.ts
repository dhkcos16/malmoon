/**
 * 모의통화 상대 대사를 ElevenLabs로 한 번만 생성해 public/voice/*.mp3 로 저장해요.
 * 앱은 이 파일만 재생하므로 API 키가 번들에 들어가지 않아요. ffmpeg가 필요해요.
 *
 *   ELEVENLABS_API_KEY=sk_... npm run voices            # 없는 문장만 생성
 *   ELEVENLABS_API_KEY=sk_... npm run voices -- --force # 전부 다시 생성
 *   ELEVENLABS_API_KEY=sk_... npm run voices -- --list  # 내 계정 목소리 목록
 *
 * 생성한 음성은 음량을 -16 LUFS로 맞추고, 앞 0.08초·뒤 0.45초 여백을 붙여 문장 끝이 잘리지 않게 해요.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import scenarios from '../src/data/scenarios.json';
import { allOpponentLines, lineKey, type PersonaId } from '../src/lib/callFlow';
import type { ScenarioScript } from '../src/types';

const API = 'https://api.elevenlabs.io/v1';
const MODEL = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2';

/** 상황에 맞는 성별·나이의 한국어 목소리(ElevenLabs 공유 라이브러리에서 내 계정에 추가한 것). */
const VOICES: Record<PersonaId, { id: string; name: string }> = {
  f20: { id: 'iWLjl1zCuqXRkW6494ve', name: 'Jisoo' },
  f30: { id: 'sf8Bpb1IU97NI9BHSMRf', name: 'Rosa Oh' },
  f40: { id: '0oqpliV6dVSr9XomngOW', name: 'Jini' },
  f50: { id: 'ksaI0TCD9BstzEzlxj4q', name: 'Seulki' },
  f60: { id: 'ZjAPD4f11zlnEnZpKDgo', name: 'Haemi' },
  m20: { id: 'm3gJBS8OofDJfycyA2Ip', name: 'Taehyung' },
  m30: { id: 'PDoCXqBQFGsvfO0hNkEs', name: 'Chris' },
  m40: { id: 'pb3lVZVjdFWbkhPKlelB', name: 'Harry Kim' },
  m60: { id: '5ON5Fnz24cnOozEQfGAm', name: 'Namchun' },
};

/** 받아쓰기 검수에서 발음이 뭉개진 문장은 읽을 글자만 살짝 바꿔요(화면 글자는 그대로). */
const SPOKEN: Record<string, string> = {
  '오후에라도 나올 수 있어요?': '오후 에라도 나올 수 있어요?',
};

const key = process.env.ELEVENLABS_API_KEY || process.env.LEVENLABS_API_KEY;
const args = process.argv.slice(2);
const root = resolve(__dirname, '..');
const outDir = resolve(root, 'public/voice');
const manifestPath = resolve(root, 'src/data/voiceManifest.json');
const tmp = resolve(tmpdir(), 'malmoon-voice');

if (!key) {
  console.error('ELEVENLABS_API_KEY 환경 변수가 없어요.');
  process.exit(1);
}

async function listVoices() {
  const res = await fetch(`${API}/voices`, { headers: { 'xi-api-key': key! } });
  if (!res.ok) throw new Error(`voices ${res.status}: ${await res.text()}`);
  const { voices } = (await res.json()) as { voices: { voice_id: string; name: string }[] };
  for (const v of voices) console.log(v.voice_id, v.name);
}

/** 음량 정규화 + 앞뒤 여백. 모노 24kHz·40kbps로 줄여(통화 음질로 충분) 번들 크기를 아껴요. */
function master(src: string, dst: string) {
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', src,
    '-af', 'adelay=80,loudnorm=I=-16:TP=-1.5:LRA=11,apad=pad_dur=0.45',
    '-ar', '24000', '-ac', '1', '-b:a', '40k', dst,
  ]);
}

async function tts(voiceId: string, text: string): Promise<Buffer> {
  for (let tryNo = 1; ; tryNo += 1) {
    const res = await fetch(`${API}/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': key!, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text,
        model_id: MODEL,
        language_code: 'ko',
        // 안정감을 높이고 과한 연기는 줄여 끝음이 흐려지지 않게 해요.
        voice_settings: { stability: 0.6, similarity_boost: 0.8, style: 0.05, use_speaker_boost: true, speed: 0.97 },
      }),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (tryNo >= 3 || res.status < 500) throw new Error(`tts ${res.status} for "${text}": ${await res.text()}`);
  }
}

async function main() {
  if (args.includes('--list')) return listVoices();
  const force = args.includes('--force');
  mkdirSync(outDir, { recursive: true });
  mkdirSync(tmp, { recursive: true });
  const old: Record<string, string> = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
  const manifest: Record<string, string> = {};
  const lines = allOpponentLines(scenarios as ScenarioScript[]);
  let made = 0;
  for (const { voice, text } of lines) {
    const v = VOICES[voice];
    const k = lineKey(voice, text);
    const spoken = SPOKEN[text] ?? text;
    const file = `${createHash('sha1').update(`${v.id}:${spoken}`).digest('hex').slice(0, 12)}.mp3`;
    manifest[k] = file;
    if (!force && old[k] === file && existsSync(resolve(outDir, file))) continue;
    const raw = resolve(tmp, file);
    writeFileSync(raw, await tts(v.id, spoken));
    master(raw, resolve(outDir, file));
    made += 1;
    console.log(`✓ [${voice}] ${text}`);
  }
  // 더 이상 쓰지 않는 파일은 지워요.
  const used = new Set(Object.values(manifest));
  for (const f of readdirSync(outDir)) if (f.endsWith('.mp3') && !used.has(f)) rmSync(resolve(outDir, f));
  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(manifestPath, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`완료: 새로 ${made}개, 전체 ${lines.length}개`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
