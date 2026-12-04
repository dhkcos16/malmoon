# 말문트기 AI 맞춤 대본 서버

사용자가 적은 상황으로 3줄 대본·예상 질문 3개·문자 대안을 만드는 Cloudflare Worker예요.
**Cloudflare Workers AI 무료 사용량만 써서 비용이 0원**이고, 따로 AI API 키가 필요 없어요.

- 주소: `https://malmoon-ai.malmoon.workers.dev`
- 모델: `@cf/openai/gpt-oss-120b` (`wrangler.toml`의 `MODEL`로 바꿀 수 있어요)
- 무료 사용량: 계정당 하루 10,000 뉴런(매일 오전 9시 KST 초기화). 1회 생성에 대략 150~250 뉴런이라 **하루 40~60회** 정도예요
  - 더 많이 필요하면 `MODEL`을 `@cf/openai/gpt-oss-20b`로 바꾸면 하루 약 100회(품질은 조금 낮아요)
- **Workers 무료 플랜에서는 사용량을 넘으면 과금되지 않고 실패**해요. 서버는 이때 `429 { error: "quota" }`를 돌려주고, 앱은 "내일 오전 9시부터 다시" 안내를 보여 줘요
  - Workers Paid 플랜으로 올리면 초과분이 과금되니 무료 플랜을 유지하세요
- 요청 제한: IP+기기당 1분 3회, 서버 전체 1분 30회 (`wrangler.toml`), 앱에서 기기당 하루 5회
- CORS: `https://malmoon.apps.tossmini.com`, `https://malmoon.private-apps.tossmini.com`(콘솔 QR), `http://localhost:5173`만 허용

## API

`POST /v1/script` `{ "situation": "헬스장 회원권을 3개월 남기고 환불받고 싶어요" }`

- 200 `{ script: { category, title, emoji, situation, blanks, script, rebuttals, sms } }` (앱의 ScenarioScript에서 id만 빠진 모양)
- 400 입력이 5자 미만·200자 초과, 422 대본 대상이 아닌 상황(이유를 `message`로), 429 요청 제한(`rate_limited`·`busy`) 또는 무료 사용량 소진(`quota`), 502 생성 실패

## 배포

`CLOUDFLARE_API_TOKEN`("Edit Cloudflare Workers" 템플릿)과 `CLOUDFLARE_ACCOUNT_ID`가 있으면 돼요.

```bash
cd server
npm install
npm run deploy
```

## 개발

```bash
npm test          # 응답 파싱·CORS·거절·요청 제한·무료 사용량 소진 단위 테스트(모델 호출 없음)
npm run typecheck
npm run dev       # Workers AI는 로컬에서도 Cloudflare 계정 사용량을 써요
```
