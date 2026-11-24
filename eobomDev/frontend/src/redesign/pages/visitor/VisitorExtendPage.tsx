import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, apiFetchRaw, ApiError } from '../../../lib/api';
import { formatKstDate } from '../../../utils/kstDate';
import { RdButton, RdButtonRow } from '../../parts/RdButtons';
import { Chrysanthemum, VisitorShell, VsConnectionFailed, VsFoot, VsLinkButton, VsLoadingText } from './visitorParts';
import { RdState } from '../../parts/RdState';

// /memorial-extend/:token — 추모관 연장 확인(판 3-7). 정본: 05-01 §6.1-2 · 00-20 §8.1-4 · 3단계 캔버스 묶음 2-나.
// 10-4: 서버 연결(지금 pages/MemorialExtendPage.tsx와 같은 호출). 로그인 불필요 — 받는 사람이 어느 계정인지 알 수 없다.
// 🔴 링크를 여는 것(GET)은 조회뿐이고 버튼(POST)을 눌러야 연장된다. 메일 보안 검사기가 링크를 미리 열어도 저절로 연장되지 않게.

interface PreviewData {
  deceasedName: string;
  frozen: boolean; // true면 purgeAt이 삭제 예정일, false면 expiresAt이 보존 기간 종료일
  expiresAt: string | null;
  purgeAt: string | null;
}

type View = 'loading' | 'ready' | 'done' | 'invalid' | 'error';

export function VisitorExtendPage() {
  const { token } = useParams<{ token: string }>();
  const [view, setView] = useState<View>('loading');
  const [data, setData] = useState<PreviewData | null>(null);
  const [failMessage, setFailMessage] = useState('유효하지 않은 링크입니다.');
  const [doneUntil, setDoneUntil] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!token) return;
    setView('loading');
    apiFetchRaw(`/api/memorials/extend/${token}`)
      .then(async (res) => {
        if (res.status >= 500 || res.status === 429) {
          setView('error');
          return;
        }
        const json = await res.json();
        if (!res.ok || json.status !== 'success') {
          setFailMessage(json.message || '유효하지 않은 링크입니다.');
          setView('invalid');
          return;
        }
        setData(json.data);
        setView('ready');
      })
      .catch(() => setView('error'));
  }, [token, retryKey]);

  const extend = async () => {
    if (!token || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const r = await apiFetch<{ expiresAt: string }>(`/api/memorials/extend/${token}`, undefined, { method: 'POST' });
      setDoneUntil(r.expiresAt);
      setView('done');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : '서버와 통신 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  };

  let body: React.ReactNode;
  if (view === 'loading') {
    body = <VsLoadingText />;
  } else if (view === 'error') {
    body = <VsConnectionFailed onRetry={() => setRetryKey((k) => k + 1)} />;
  } else if (view === 'invalid') {
    body = (
      <RdState kind="blocked" title="연장할 수 없습니다." desc={failMessage}>
        <VsLinkButton kind="secondary">이어봄 홈으로</VsLinkButton>
      </RdState>
    );
  } else if (view === 'done') {
    body = (
      <RdState kind="done" title="보존이 연장되었습니다." desc={doneUntil ? `${formatKstDate(doneUntil)}까지 보존됩니다.` : undefined}>
        <VsLinkButton kind="secondary">이어봄 홈으로</VsLinkButton>
      </RdState>
    );
  } else {
    const frozen = !!data?.frozen;
    const dateText = data ? formatKstDate((frozen ? data.purgeAt : data.expiresAt) ?? '') : '';
    body = (
      <>
        <article className="rd-vs-card">
          <Chrysanthemum className="rd-vs-flower" />
          <h1 className="rd-vs-name">故 {data?.deceasedName}님 추모관</h1>
          <p className="rd-vs-invite-desc">
            {frozen
              ? `이 추모관이 ${dateText}에 삭제됩니다. 계속 보존하려면 아래 버튼을 누르세요.`
              : `이 추모관의 활성 기간이 ${dateText}에 끝납니다. 이후에는 새 방명록·헌화·사진 등록이 중단되고 열람만 가능합니다. 계속 보존하려면 아래 버튼을 누르세요.`}
          </p>
          <div className="rd-vs-actions">
            {errorMsg && <p className="rd-vs-actions__error" role="alert">{errorMsg}</p>}
            <RdButtonRow place="dialog">
              <RdButton place="dialog" busy={busy} busyText="처리 중..." onClick={extend}>계속 보존하기</RdButton>
            </RdButtonRow>
          </div>
        </article>
        <VsFoot />
      </>
    );
  }

  return (
    <VisitorShell>
      <div className="rd-vs-wrap">{body}</div>
    </VisitorShell>
  );
}
