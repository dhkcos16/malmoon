# 말문트기 AI 맞춤 대본 서버

사용자가 적은 상황으로 3줄 대본·예상 질문 3개·문자 대안을 만드는 Cloudflare Worker예요.
Anthropic API 키는 이 Worker의 비밀값에만 있고, 미니앱 번들에는 Worker 주소만 들어가요.

- 모델: Claude Haiku 5.5 (`claude-haiku-5-5`, 입력 $0.10 / 출력 $0.50 per 1M tokens). 1회 생성에 약 0.5~1원
- 서버: Cloudflare Workers 무료 플랜(하루 10만 요청)
- 요청 제한: IP+기기당 1분 3회, 서버 전체 1분 30회 (`wrangler.toml`), 앱에서 기기당 하루 5회
- CORS: `https://malmoon.apps.tossmini.com`, `https://malmoon.private-apps.tossmini.com`(콘솔 QR), `http://localhost:5173`만 허용

## API

`POST /v1/script` `{ "situation": "헬스장 회원권을 3개월 남기고 환불받고 싶어요" }`

- 200 `{ script: { category, title, emoji, situation, blanks, script, rebuttals, sms } }` (앱의 ScenarioScript에서 id만 빠진 모양)
- 400 입력이 5자 미만·200자 초과, 422 대본 대상이 아닌 상황(이유를 `message`로), 429 요청 제한, 502 생성 실패

## 배포 (처음 한 번)

```bash
cd server
npm install
npx wrangler login                          # 브라우저로 Cloudflare 로그인
npx wrangler secret put ANTHROPIC_API_KEY   # 키는 터미널에만 입력해요
npm run deploy                              # https://malmoon-ai.<계정>.workers.dev 주소가 나와요
```

그다음 루트의 `.env.production`에 `VITE_AI_API_URL=<위 주소>`를 넣고 `npm run build` 하면 앱에 AI 입구가 생겨요.
Anthropic 콘솔(Settings → Limits)에서 월 지출 한도를 걸어 두면 비용 상한이 확실해져요.

## 개발

```bash
npm test          # 응답 다듬기·CORS·요청 제한 단위 테스트(모델 호출 없음)
npm run typecheck
echo 'ANTHROPIC_API_KEY=...' > .dev.vars && npm run dev   # 로컬 실행(.dev.vars는 커밋 안 돼요)
```
