# 말문트기 (malmoon)

전화해야 할 상황을 고르면 3줄 대본(첫인사·용건·마무리)과 문자 대안을 바로 주는 토스 앱인토스 미니앱이에요.

## MVP 범위 (Phase 1)

- 6개 카테고리 30종 3줄 대본: 빈칸 채우기, 대본 복사, 읽기 모드(통화 중 큰 글씨)
- 문자 변환: 정중하게 / 간결하게 2가지
- 보상형 광고로 "예상 질문 3개" 열기 (광고를 못 띄우면 무료로 열림)
- 통화 전투력 테스트 5문항 → 유형 결과 카드(Canvas PNG) → 토스 공유(UTM 딥링크)
- 저장한 대본·최근 본 대본·테스트 결과는 기기(localStorage)에만 저장
- 서버·로그인·마이크 권한 없음. 녹음·모의통화·음성은 Phase 2

## 무료 티켓

- 처음 실행하면 1장, 날짜(한국 시간)가 바뀐 뒤 처음 들어올 때마다 1장, 통화 전투력 테스트를 처음 끝내면 1장
- 티켓 1장으로 광고 없이 예상 질문·모의통화를 열어요. AI 맞춤 대본도 티켓이 있으면 광고 대신 쓰고, 대본이 만들어졌을 때만 차감해요(하루 생성 횟수 제한은 그대로)
- 티켓이 없으면 기존처럼 보상형 광고로 열어요. 티켓이 있어도 '티켓 아끼고 광고 보고 열기'를 고를 수 있어요
- 선물 상자 팝업(탭해서 열기 → 티켓이 날아드는 애니메이션 + Web Audio 효과음, 파일 없음). 앱인토스 검수 기준(진입 직후 바텀시트·팝업 금지)에 따라 접속·출석 티켓은 조용히 넣고 홈 배지가 '선물 받기'로 바뀌어요. 배지를 눌러야 팝업이 열려요. 테스트 보상은 테스트를 끝낸 직후 바로 열려요
- 기기(localStorage `malmoon:tickets`)에만 저장해요. 로그인이 없어서 앱 데이터를 지우면 처음 1장을 다시 받아요
- 지표 이벤트: `ticket_grant`(kind: welcome/daily/test), `rehearsal_unlock`의 `via: ticket`, `ai_generate`의 `via: ticket`

## 매일 상황 열기

- 처음엔 쉬운 상황 5개(카테고리별 1개)만 열려 있고, 날짜(한국 시간)가 바뀐 뒤 처음 들어올 때마다 1개씩 열려요. 며칠 쉬어도 하루 1개만 열려요
- 잠긴 상황은 '광고 보고 지금 열기'로 바로 열 수 있어요(광고를 못 띄우면 무료로 열림). 광고로 연 상황은 출석 순서에서 건너뛰어요
- 이 기능 전부터 쓰던 사용자는 최근 본·저장한·예상 질문을 연 상황을 그대로 열어 둬요
- 팝업 없이 홈의 '오늘 새로 열린 상황'/'내일 새 상황이 열려요' 카드와 진행 막대(열린 상황 N/30)로만 알려요
- 순서는 `src/lib/situations.ts`의 `STARTER_IDS`, `DAILY_ORDER`. AI 맞춤 대본은 잠그지 않아요
- 기기(localStorage `malmoon:situations`)에만 저장. 지표 이벤트: `situation_unlock`(via: daily/rewarded/free), `situation_locked_view`

## AI 맞춤 대본 (Phase 2)

- 홈의 '내 상황 직접 적기' 또는 검색 결과가 없을 때 'AI로 대본 만들기' → 상황 입력 → 보상형 광고 → AI 대본
- 광고를 보는 동안 생성 요청을 같이 보내 기다림을 줄이고, 광고를 끝까지 봤는데 실패하면 다음 1회는 광고 없이 만들어요
- AI 대본은 기기에만 저장(최대 20개), 예상 질문은 바로 열리고 모의통화(음성)는 정적 대본 30종에만 있어요
- 서버는 `server/`(Cloudflare Worker + Workers AI 무료 사용량, 하루 40~60회). 다 쓰면 과금 없이 실패하고 앱이 내일 다시 안내를 보여 줘요
- `VITE_AI_API_URL`이 비어 있으면 AI 입구가 숨겨져 기존 빌드와 같아요
- 배포 방법은 [server/README.md](server/README.md)

## 개발

```bash
npm install
npm run dev        # 브라우저 + 앱인토스 devtools(mock SDK, AIT 패널)
npm test           # 데이터 검증·조사 처리 단위 테스트
npm run build      # tsc → vite build → ait build (malmoon.ait 생성)
npm run deploy     # 콘솔 업로드 (API 키 필요, 사용자 PC에서)
```

## 출시 전 체크

1. `.env.production`에 실광고 리워드 광고 그룹 ID가 들어 있어요(`ait.v2.live.4036d69c7a5b432b`). 바뀌면 이 값만 고치고 `npm run build`
2. `npm run deploy` 또는 콘솔에 `malmoon.ait` 업로드
3. 콘솔 QR(`intoss-private://malmoon`)로 토스 앱에서 확인: 뒤로가기(첫 화면에서 종료), 광고 끝까지 보기 → 예상 질문 열림, 결과 카드 공유
4. 앱 정보와 번들 함께 검수 요청

## 구조

- `src/data/scenarios.json` 대본 30종 (`{key}` 빈칸, `{key:을}`처럼 조사 자동 처리)
- `src/data/phobiaTest.json` 테스트 5문항·4유형
- `src/lib/toss.ts` SDK 호출(복사, 공유, 지표, 보상형 광고) — 토스 앱 밖에서도 대체 동작
- `src/lib/router.ts` 해시 라우터 + 공유 딥링크(`?screen=test`) 진입
- 지표 이벤트: `script_complete`, `sms_copy`, `share_click`, `rehearsal_unlock`, `test_complete`, `scenario_open`
