import { useEffect, useRef, useState } from 'react';
import { Button } from '@toss/tds-mobile';
import { getScenario, phobiaTest } from '../lib/data';
import { navigate } from '../lib/router';
import { isTypeId } from '../lib/test';
import { buildShareDeepLink, logEvent, savePng, shareMessage } from '../lib/toss';
import { drawResultCard } from '../lib/card';
import { emojiUrl } from '../components/Emoji';
import { useToast } from '../components/Toast';

export function ResultPage({ type }: { type: string }) {
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [png, setPng] = useState('');
  const [sharing, setSharing] = useState(false);
  const result = isTypeId(type) ? phobiaTest.types[type] : null;

  useEffect(() => {
    if (!result || !canvasRef.current) return;
    const canvas = canvasRef.current;
    setPng(drawResultCard(canvas, result));
    // 3D 아이콘이 불러와지면 카드를 다시 그려요. 실패하면 이모지 글자 카드 그대로예요.
    const url = emojiUrl(result.emoji, true);
    if (!url) return;
    let alive = true;
    const img = new Image();
    img.onload = () => {
      if (alive) setPng(drawResultCard(canvas, result, img));
    };
    img.src = url;
    return () => {
      alive = false;
    };
  }, [result]);

  if (!result) {
    return (
      <main className="page">
        <p className="empty">결과를 찾을 수 없어요.</p>
        <Button display="block" onClick={() => navigate('/test', { replace: true })}>
          테스트 하러 가기
        </Button>
      </main>
    );
  }

  const recommended = getScenario(result.recommendedScenarioId);

  const onShare = async () => {
    if (sharing) return;
    setSharing(true);
    logEvent('share_click', { result_type: result.id });
    const outcome = await shareMessage(
      (link) => `나의 통화 전투력 유형은 '${result.name}' ${result.emoji}\n${result.tagline}!\n너는 어떤 유형인지 1분 만에 알아봐 👉 ${link}`,
      buildShareDeepLink(result.id),
    );
    setSharing(false);
    if (outcome === 'copied') toast('공유 문구를 복사했어요. 친구에게 붙여 넣어 보내세요');
    if (outcome === 'failed') toast('공유하지 못했어요. 잠시 후 다시 시도해 주세요');
  };

  const onSave = async () => {
    if (!png) return;
    const ok = await savePng(png, `malmoon-${result.id}.png`);
    toast(ok ? '결과 카드를 저장했어요' : '저장하지 못했어요');
  };

  return (
    <main className="page page--with-cta page--result">
      <canvas ref={canvasRef} className="result-card" role="img" aria-label={`${result.name} 결과 카드`} />
      <section className="card">
        <h2 className="card__title">이렇게 연습해 보세요</h2>
        <p className="card__desc card__desc--dark">{result.tip}</p>
        {recommended && (
          <Button size="medium" variant="weak" display="block" onClick={() => navigate(`/s/${recommended.id}`)}>
            내 유형 추천 대본 보기 · {recommended.title}
          </Button>
        )}
      </section>
      <div className="result-links">
        <button type="button" className="text-btn" onClick={onSave} disabled={!png}>
          카드 이미지 저장
        </button>
        <span className="result-links__dot" aria-hidden>
          ·
        </span>
        <button type="button" className="text-btn" onClick={() => navigate('/test', { replace: true })}>
          다시 하기
        </button>
      </div>
      <div className="cta">
        <Button size="xlarge" display="block" loading={sharing} onClick={onShare}>
          결과 카드 공유하기
        </Button>
      </div>
    </main>
  );
}
