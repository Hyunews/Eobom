import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BACKEND_URL } from '../../../config';
import { copyObituaryLink } from '../../../utils/kakaoShare';
import { ObituaryBody, ObituarySkeleton } from './ObituaryBody';
import { RdState } from '../../parts/RdState';
import { VisitorShell, VsConnectionFailed } from './visitorParts';
import type { ExObituary } from './visitorData';

// /o/:slug — 부고장 받은 화면(판 3-1 다 있음 · 3-2 최소 · 3-3 상태). 정본: 07-03 §6.3 · 3단계 캔버스 묶음 1.
// 10-4: 서버 연결. 로그인 불필요 — 카톡으로 링크를 받은 조문객이 보는 화면이다(지금 pages/ObituaryLandingPage.tsx와 같은 호출·같은 처리).
// 00-42 §5.2 ③ — 네트워크 실패·5xx·429는 "없음"이 아니라 "접속 실패"로 가른다(404만 없음).

export function VisitorObituaryPage() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<ExObituary | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setConnectionFailed(false);
    setNotFound(false);
    fetch(`${BACKEND_URL}/api/obituaries/${slug}`)
      .then(async (res) => {
        if (res.status === 404) {
          setNotFound(true);
          return null;
        }
        if (res.status >= 500 || res.status === 429) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        if (!json) return;
        if (json.status === 'success') setData(json.data);
        else setNotFound(true);
      })
      .catch(() => setConnectionFailed(true))
      .finally(() => setLoading(false));
  }, [slug, retryKey]);

  // 07-03 §6.3-1(10-12) — 클립보드로 바로 복사. 주소는 현재 주소가 아니라 이미 나간 링크 모양(origin + /o/slug)으로 고정한다.
  const onCopy = async () => {
    if (!slug) return;
    const ok = await copyObituaryLink(`${window.location.origin}/o/${slug}`);
    setFeedback(ok ? { ok, text: '링크가 복사되었습니다.' } : { ok, text: '복사에 실패했습니다. 주소창의 링크를 직접 복사해 주세요.' });
  };

  let body: React.ReactNode;
  if (loading) {
    body = <ObituarySkeleton />;
  } else if (connectionFailed) {
    body = <div className="rd-vs-wrap"><VsConnectionFailed onRetry={() => setRetryKey((k) => k + 1)} /></div>;
  } else if (notFound || !data) {
    body = (
      <div className="rd-vs-wrap">
        <RdState kind="missing" title="부고장을 찾을 수 없습니다." desc="링크가 만료되었거나 잘못된 주소일 수 있습니다." />
      </div>
    );
  } else {
    body = <ObituaryBody data={data} feedback={feedback} onCopy={onCopy} />;
  }

  return <VisitorShell>{body}</VisitorShell>;
}
