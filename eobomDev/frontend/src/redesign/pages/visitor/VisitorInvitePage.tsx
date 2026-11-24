import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError, apiFetch, apiFetchRaw } from '../../../lib/api';
import { getToken } from '../../../lib/storage';
import { useAuth } from '../../auth/AuthProvider';
import { RdButton } from '../../parts/RdButtons';
import { RdField, RdInput } from '../../parts/RdInputs';
import { RdNotice } from '../../parts/RdNotices';
import { RdDialog } from '../../parts/RdModal';
import { RdState } from '../../parts/RdState';
import { IconErrorCircle } from '../../parts/icons';
import { PREVIEW, VisitorShell, VsConnectionFailed, VsFoot, VsLinkButton, VsLoadingText } from './visitorParts';
import { RELATIONSHIP_LABEL, SCOPE_LABEL, type ExInvite } from './visitorData';

// /invite/:token — 가족 지정 초대 받기(판 3-8 기본·거절 확인 · 3-9 결과·상태). 정본: 3단계 캔버스 묶음 2-다 · 00-27 §9.1.
// 10-4: 서버 연결(지금 pages/FamilyInvitePage.tsx와 같은 호출).
// 🔴 §9.1-3 불변식 — 이 화면에 지정한 분의 연락처를 절대 넣지 않는다. 성함·관계·권한 3개뿐이다.
// 🔴 §9.1-2 — 수락 판정은 서버가 초대 토큰 + 로그인 토큰으로만 한다. 저장소는 로그인 뒤 이 화면으로 되돌아오기 위한 기억용일 뿐이다.
// 로그인 왕복: 소셜 로그인은 서버가 항상 '/'로 돌려보내므로, 시작할 때 저장한 돌아올 경로(AuthProvider.startSocial이 이 화면 주소를 저장)로 main.tsx가 되돌린다.
// 옛 화면이 따로 심던 eobom_pending_invite_token은 주소에 토큰이 들어 있어 필요 없다.

type View = 'loading' | 'ready' | 'expired' | 'notfound' | 'accepted' | 'declined' | 'error';

const NAME_REQUIRED = '성함을 입력해 주세요.';
const COMM_FAIL = '서버와 통신 중 오류가 발생했습니다.';

function InviteHead({ data }: { data: ExInvite }) {
  const scope = SCOPE_LABEL[data.scope];
  // 기타면 "기타(직접 쓴 말)"
  const relationship = `${RELATIONSHIP_LABEL[data.relationship] || data.relationship}${data.relationship === 'OTHER' && data.relationshipEtc ? `(${data.relationshipEtc})` : ''}`;
  return (
    <>
      <h1 className="rd-vs-name rd-vs-name--invite">
        <span className="rd-vs-name__line">{data.designatorName}님이 당신을</span>{' '}
        <span className="rd-vs-name__line">가족으로 지정했습니다</span>
      </h1>
      <p className="rd-vs-invite-desc">관계: {relationship}</p>
      {/* 모바일은 권한 줄을 "권한: 대표 지정인" / "(엔딩노트 전달 · 정산 실행 요청)" 두 줄로 끊는다(결정 기록 3-8) */}
      <p className="rd-vs-invite-desc rd-vs-invite-desc--tight">
        <span className="rd-vs-nobr">권한: {scope?.label}</span>{' '}
        {scope && <span className="rd-vs-nobr">({scope.hint})</span>}
      </p>
    </>
  );
}

export function VisitorInvitePage() {
  const { token } = useParams<{ token: string }>();
  const { currentUser, openLogin } = useAuth();
  const [view, setView] = useState<View>('loading');
  const [data, setData] = useState<ExInvite | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  // 00-27 §9.1-4-3 — 지정 당시 입력받은 이름과 대조하기 위해 수락 시점에 다시 받는다. 저장하지 않고 수락 요청 본문으로만 보낸다.
  const [name, setName] = useState('');
  const [declineAsk, setDeclineAsk] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  // 로그인 상태와 같은 때 저장소에 쓰이는 토큰 — currentUser가 바뀌어 다시 그릴 때마다 최신 값을 읽는다.
  const loggedIn = !!currentUser && !!getToken('USER');

  useEffect(() => {
    if (!token) return;
    setView('loading');
    apiFetchRaw(`/api/family-designations/invite/${token}`)
      .then(async (res) => {
        // 00-42 §5.2 ③ — 5xx·429는 "링크 없음"이 아니라 "접속 실패"로 가른다.
        if (res.status >= 500 || res.status === 429) {
          setView('error');
          return;
        }
        const json = await res.json();
        if (res.status === 410) {
          setView('expired');
          return;
        }
        if (!res.ok || json.status !== 'success') {
          setView('notfound');
          return;
        }
        setData(json.data);
        setView('ready');
      })
      .catch(() => setView('error'));
  }, [token, retryKey]);

  const accept = async () => {
    if (!token || !loggedIn || busy) return;
    if (!name.trim()) {
      setError(NAME_REQUIRED);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await apiFetch(`/api/family-designations/invite/${token}/accept`, 'USER', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim() }),
      });
      setView('accepted');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : COMM_FAIL);
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    if (!token || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      // 거절은 로그인 없이도 된다(토큰만 보낸다)
      await apiFetch(`/api/family-designations/invite/${token}/decline`, undefined, { method: 'POST' });
      setDeclineAsk(false);
      setView('declined');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : COMM_FAIL);
      setDeclineAsk(false);
    } finally {
      setBusy(false);
    }
  };

  let body: React.ReactNode;
  if (view === 'loading') {
    body = <VsLoadingText />;
  } else if (view === 'error') {
    body = <VsConnectionFailed onRetry={() => setRetryKey((k) => k + 1)} />;
  } else if (view === 'expired') {
    // 버튼 없음
    body = <RdState kind="expired" title="초대 링크가 만료되었습니다." desc="보내신 분에게 새 링크를 다시 요청해 주세요." />;
  } else if (view === 'notfound') {
    body = (
      <RdState kind="missing" title="초대 링크를 찾을 수 없습니다." desc="이미 처리되었거나 잘못된 주소일 수 있습니다.">
        <VsLinkButton>이어봄 홈으로</VsLinkButton>
      </RdState>
    );
  } else if (view === 'accepted') {
    // 00-27 §9.1-4-2 — 수락 결과를 과장하지 않는다. 열람은 사망 확인 이후다(06-04 §8.1).
    body = (
      <RdState kind="done" title="수락되었습니다." desc={data ? `${data.designatorName}님의 가족으로 연결됐습니다.` : undefined}>
        <VsLinkButton kind="secondary" href={`${PREVIEW}/ending-note`}>내 엔딩노트 만들기</VsLinkButton>
        <VsLinkButton>이어봄 홈으로</VsLinkButton>
      </RdState>
    );
  } else if (view === 'declined') {
    // 거절한 분께 서비스 권유를 붙이지 않는다 — 홈으로 하나뿐(00-27 §9.1-4-2)
    body = (
      <RdState kind="declined" title="거절되었습니다." desc="아무 권한도 부여되지 않았습니다.">
        <VsLinkButton kind="secondary">이어봄 홈으로</VsLinkButton>
      </RdState>
    );
  } else if (data) {
    body = (
      <>
        <article className="rd-vs-card">
          <InviteHead data={data} />
          <div className="rd-vs-invite-body">
            <RdNotice>수락하시면 사망 통지 등 권한이 생깁니다. 거절하셔도 어떤 불이익도 없습니다.</RdNotice>
            {loggedIn ? (
              <>
                {/* 지정 때 적힌 이름은 화면에 나오지 않는다 — 수락 때 직접 입력(00-27 §9.1-4-3) */}
                <div className="rd-vs-invite-field">
                  <RdField label="성함" error={error}>
                    {(p) => (
                      <RdInput
                        {...p}
                        value={name}
                        placeholder="본인 성함을 입력해 주세요"
                        disabled={busy}
                        onChange={(e) => {
                          setName(e.target.value);
                          setError(undefined);
                        }}
                      />
                    )}
                  </RdField>
                </div>
                <div className="rd-vs-invite-btns">
                  <RdButton kind="secondary" place="dialog" disabled={busy} onClick={() => setDeclineAsk(true)}>거절</RdButton>
                  <RdButton place="dialog" busy={busy && !declineAsk} busyText="처리 중..." onClick={accept}>수락</RdButton>
                </div>
              </>
            ) : (
              <>
                <p className="rd-vs-invite-ask">수락하려면 먼저 로그인해 주세요.</p>
                {error && (
                  <p className="rd-field__error" role="alert">
                    <IconErrorCircle />
                    <span>{error}</span>
                  </p>
                )}
                <RdButton place="dialog" className="rd-vs-invite-cta" onClick={() => openLogin()}>로그인하고 계속하기</RdButton>
                <div className="rd-vs-textlink-wrap">
                  <button type="button" className="rd-vs-textlink" onClick={() => setDeclineAsk(true)}>로그인 없이 거절만 하기</button>
                </div>
              </>
            )}
          </div>
        </article>
        <VsFoot />
      </>
    );
  }

  return (
    <VisitorShell>
      <div className="rd-vs-wrap">{body}</div>
      {declineAsk && (
        // 거절 확인 — 위험색을 쓰지 않는다: [거절]은 먹색 주 버튼 그대로(확정 ⑧). 처리 중에는 닫히지 않는다.
        <RdDialog
          title="이 지정을 거절하시겠어요?"
          onClose={() => !busy && setDeclineAsk(false)}
          evenButtons
          footer={
            <>
              <RdButton kind="secondary" place="dialog" disabled={busy} onClick={() => setDeclineAsk(false)}>취소</RdButton>
              <RdButton place="dialog" busy={busy} busyText="처리 중…" onClick={decline}>거절</RdButton>
            </>
          }
        />
      )}
    </VisitorShell>
  );
}
