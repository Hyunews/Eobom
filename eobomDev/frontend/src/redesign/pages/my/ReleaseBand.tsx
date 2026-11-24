import React, { useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../../../lib/api';
import { useAuth } from '../../auth/AuthProvider';
import { RdButton } from '../../parts/RdButtons';
import { RdBanner } from '../../parts/RdNotices';

// 10-6 · 사후 개봉 요청 띠(4-15). 정본: 00-41 §8.3(10-16 확정 문구) · 00-44 §7-5 주의 띠. 호출은 지금 components/endingNote/ReleaseRequestBanner.tsx와 같다.
// 헤더 바로 아래 사이트 전체 가로 띠(파트너·운영자 화면 제외 — 그 화면들은 RdLayout 밖). 본인이 로그인했는데 자기 앞으로 개봉 요청이 있을 때만 뜬다.
// [취소] = 요청 취소(확인 창 없음) · ✕ = 띠만 닫음(요청은 운영자 확인 그대로, 서버 호출 없음).
// 🔴 로그인만으로 자동 취소하지 않는다. 서버는 이미 열린 요청(VERIFIED)도 돌려주므로 그 문구(지금 코드와 같음)도 둔다 — 취소 버튼 없음.
// 계속 떠 있는 띠라 role="status"(RdBanner가 가진다 — alert면 화면 읽기 프로그램이 들어올 때마다 끊고 읽는다).

interface AboutMe {
  id: string;
  status: 'REQUESTED' | 'VERIFIED';
  requesterName: string;
  canCancel: boolean;
}

export function ReleaseBand() {
  const { currentUser } = useAuth();
  const [data, setData] = useState<AboutMe | null>(null);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setHidden(false);
    setError('');
    if (!currentUser) {
      setData(null);
      return;
    }
    apiFetch<AboutMe | null>('/api/ending-note/release-requests/about-me', 'USER')
      .then(setData)
      .catch(() => setData(null));
  }, [currentUser]);

  if (!data || hidden) return null;

  const cancel = async () => {
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/api/ending-note/release-requests/${data.id}/cancel-by-subject`, 'USER', { method: 'POST' });
      setData(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '서버와 통신 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <RdBanner
      tone="warn"
      onClose={() => setHidden(true)}
      action={
        data.canCancel ? (
          <RdButton kind="secondary" place="row" disabled={busy} onClick={cancel}>
            {busy ? '취소하는 중…' : '취소'}
          </RdButton>
        ) : undefined
      }
    >
      {data.status === 'REQUESTED' ? `${data.requesterName} 님이 엔딩노트 개봉을 요청했습니다.` : '개봉되었습니다. 본인이시면 대표번호로 연락해 주세요.'}
      {error && <span className="rd-banner__err"> {error}</span>}
    </RdBanner>
  );
}
