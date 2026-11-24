import React, { useCallback, useEffect, useState } from 'react';
import { BACKEND_URL, providerLabel } from '../../../config';
import { AddressSearchModal } from '../../../components/AddressSearchModal';
import { ApiError, apiFetch, apiFetchRaw } from '../../../lib/api';
import { getToken } from '../../../lib/storage';
import { formatKstDate } from '../../../utils/kstDate';
import { RdButton } from '../../parts/RdButtons';
import { RdField, RdInput, RdSelect } from '../../parts/RdInputs';
import { RdConfirmDialog, RdDialog } from '../../parts/RdModal';
import { CONTACT_TIME_OPTIONS, PROVIDERS, PROVIDER_DOT, type LinkResult, type ProfileData } from './accountData';
import { MyDl, MyLine, MyResult } from './myShared';
import './account.css';

// 10-6 · 내 정보(4-2) · 계정 연동(4-4) · 개인정보·동의(4-9) 창. 마이페이지 허브에서 열린다.
// 정본: 00-36 §4.2 · §4.5. 호출·검증·오류 처리는 지금 components/mypage/{MyPageProfile,MyPageAuthSettings,ConsentModal}.tsx와 같다.

type Msg = { tone: 'ok' | 'err'; text: string } | null;

const errText = (e: unknown) => (e instanceof ApiError ? e.message : '서버와 통신 중 오류가 발생했습니다.');

// ───── 4-2 내 정보 ─────
export function ProfileDialog({ onClose }: { onClose: () => void }) {
  const [cur, setCur] = useState<ProfileData | null>(null);
  const [loadFail, setLoadFail] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState(''); // 새 번호 칸 — 현재 값을 채우지 않는다(서버가 가려서 준다)
  const [clearPhone, setClearPhone] = useState(false);
  const [zonecode, setZonecode] = useState('');
  const [road, setRoad] = useState('');
  const [detail, setDetail] = useState(''); // 새 상세주소 칸
  const [clearDetail, setClearDetail] = useState(false);
  const [timePref, setTimePref] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!getToken('USER')) return;
    apiFetch<ProfileData>('/api/me/profile', 'USER')
      .then((p) => {
        setCur(p);
        setName(p.name || '');
        setEmail(p.email || '');
        setZonecode(p.addressZonecode || '');
        setRoad(p.addressRoad || '');
        setTimePref(p.contactTimePref || '');
      })
      .catch(() => setLoadFail(true));
  }, []);

  const save = async () => {
    if (!getToken('USER')) return;
    setSaving(true);
    setMsg(null);
    try {
      // 마케팅 수신 동의는 받지 않는다(00-28 §9 #2) — 보내지 않는다
      const p = await apiFetch<ProfileData>('/api/me/profile', 'USER', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          email,
          contactPhone: phone.trim() ? phone.trim() : clearPhone ? '' : undefined,
          addressZonecode: zonecode,
          addressRoad: road,
          addressDetail: detail.trim() ? detail.trim() : clearDetail ? '' : undefined,
          contactTimePref: timePref,
        }),
      });
      setCur(p);
      setPhone('');
      setClearPhone(false);
      setDetail('');
      setClearDetail(false);
      setMsg({ tone: 'ok', text: '저장되었습니다.' });
    } catch (e) {
      setMsg({ tone: 'err', text: errText(e) });
    } finally {
      setSaving(false);
    }
  };

  if (!cur) {
    return (
      <RdDialog form width={560} title="내 정보" onClose={onClose} footer={<RdButton place="dialog" onClick={onClose}>닫기</RdButton>}>
        {loadFail ? <MyLine kind="error">정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</MyLine> : <MyLine kind="loading">불러오는 중…</MyLine>}
      </RdDialog>
    );
  }

  return (
    <>
      <RdDialog
        form
        width={560}
        title="내 정보"
        onClose={() => !saving && !searching && onClose()}
        footer={
          <>
            <RdButton kind="secondary" place="dialog" disabled={saving} onClick={onClose}>닫기</RdButton>
            <RdButton place="dialog" busy={saving} busyText="저장 중..." onClick={save}>저장</RdButton>
          </>
        }
      >
        <p className="rd-ac-intro">
          <span>연락처·주소는 문의·상담을 위해 미리 저장해두는 용도입니다.</span> <span>언제든 지울 수 있습니다.</span>
        </p>
        <div className="rd-mp-editbody">
          <RdField label="이름" required>
            {(p) => <RdInput {...p} value={name} onChange={(e) => setName(e.target.value)} />}
          </RdField>
          <RdField label="이메일" optional>
            {(p) => <RdInput {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
          </RdField>
          <RdField label="연락처">
            {(p) => (
              <>
                {cur.contactPhone && !clearPhone && <p className="rd-ac-cur">현재 등록된 번호: {cur.contactPhone}</p>}
                <div className="rd-ac-inline">
                  <RdInput
                    {...p}
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={cur.contactPhone ? '바꾸시려면 새 번호를 입력하세요' : '010-0000-0000'}
                  />
                  {cur.contactPhone && (
                    <RdButton kind="secondary" place="dialog" className="rd-ac-inline__btn" onClick={() => { setClearPhone((v) => !v); setPhone(''); }}>
                      {clearPhone ? '삭제 취소' : '삭제'}
                    </RdButton>
                  )}
                </div>
              </>
            )}
          </RdField>
          <RdField label="주소">
            {(p) => (
              <div className="rd-ac-addr">
                <div className="rd-ac-inline">
                  <RdInput {...p} readOnly value={zonecode} placeholder="우편번호" className="rd-ac-zip" />
                  <RdButton kind="secondary" place="dialog" className="rd-ac-inline__btn" onClick={() => setSearching(true)}>
                    주소 검색
                  </RdButton>
                </div>
                <RdInput readOnly value={road} placeholder="도로명 주소" aria-label="도로명 주소" />
                {cur.addressDetail && !clearDetail && <p className="rd-ac-cur">현재 등록된 상세주소: {cur.addressDetail}</p>}
                <div className="rd-ac-inline">
                  <RdInput
                    value={detail}
                    onChange={(e) => setDetail(e.target.value)}
                    aria-label="상세주소"
                    placeholder={cur.addressDetail ? '바꾸시려면 새 상세주소를 입력하세요' : '동·호수 (방문 서비스에서만 필요)'}
                  />
                  {cur.addressDetail && (
                    <RdButton kind="secondary" place="dialog" className="rd-ac-inline__btn" onClick={() => { setClearDetail((v) => !v); setDetail(''); }}>
                      {clearDetail ? '삭제 취소' : '삭제'}
                    </RdButton>
                  )}
                </div>
              </div>
            )}
          </RdField>
          <RdField label="연락 가능 시간대">
            {(p) => (
              <RdSelect {...p} value={timePref} onChange={(e) => setTimePref(e.target.value)}>
                {CONTACT_TIME_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </RdSelect>
            )}
          </RdField>
          {msg && <MyResult tone={msg.tone}>{msg.text}</MyResult>}
        </div>
      </RdDialog>
      {searching && (
        <AddressSearchModal
          onSelect={(a) => {
            setZonecode(a.zonecode);
            setRoad(a.roadAddress || a.jibunAddress);
          }}
          onClose={() => setSearching(false)}
        />
      )}
    </>
  );
}

// ───── 4-4 계정 연동 ─────
interface SocialAccountInfo {
  provider: string;
  email: string | null;
  createdAt: string;
}

export function AuthLinkDialog({ initialResult, onClose }: { initialResult?: LinkResult | null; onClose: () => void }) {
  const [accounts, setAccounts] = useState<SocialAccountInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<Msg>(initialResult ? { tone: initialResult.ok ? 'ok' : 'err', text: initialResult.text } : null);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchAccounts = useCallback(async () => {
    if (!getToken('USER')) return;
    setLoading(true);
    try {
      // /api/auth/me는 {status, user} 봉투라 apiFetchRaw로 직접 읽는다
      const res = await apiFetchRaw('/api/auth/me', 'USER');
      const data = await res.json();
      if (data.status === 'success' && Array.isArray(data.user?.accounts)) setAccounts(data.user.accounts);
    } catch {
      /* 조회 실패는 조용히 무시 — 연동 목록만 비어 보인다(지금 화면과 같다) */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAccounts();
  }, [fetchAccounts]);

  const linked = new Map(accounts.map((a) => [a.provider, a]));

  const unlink = (provider: string) => {
    if (accounts.length <= 1) {
      setMsg({ tone: 'err', text: '최소 1개의 소셜 계정은 연동되어 있어야 합니다.' });
      return;
    }
    setMsg(null);
    setAsking(provider);
  };

  const doUnlink = async (provider: string) => {
    setAsking(null);
    if (!getToken('USER')) return;
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch('/api/auth/unlink-provider', 'USER', { method: 'DELETE', body: JSON.stringify({ provider }) });
      setMsg({ tone: 'ok', text: `${providerLabel(provider)} 연동이 해제되었습니다.` });
      await fetchAccounts();
    } catch (e) {
      setMsg({ tone: 'err', text: errText(e) });
    } finally {
      setBusy(false);
    }
  };

  // 소셜 로그인 화면으로 나갔다 돌아온다 — 돌아온 결과는 AuthProvider가 받아 허브가 이 창을 다시 연다
  const link = (provider: string) => {
    const token = getToken('USER');
    if (!token) return;
    window.location.href = `${BACKEND_URL}/api/auth/${provider.toLowerCase()}/link?token=${encodeURIComponent(token)}`;
  };

  return (
    <>
      <RdDialog title="연동된 소셜 계정" onClose={() => !asking && onClose()} footer={<RdButton place="dialog" onClick={onClose}>닫기</RdButton>}>
        <div className="rd-mp-editbody">
          {msg && <MyResult tone={msg.tone}>{msg.text}</MyResult>}
          <ul className="rd-ac-prov">
            {PROVIDERS.map((provider) => {
              const email = linked.get(provider)?.email;
              const isLinked = linked.has(provider);
              return (
                <li key={provider} className="rd-ac-prov__row">
                  <span className={`rd-ac-prov__dot${provider === 'GOOGLE' ? ' is-ring' : ''}`} style={{ background: PROVIDER_DOT[provider] }} aria-hidden="true" />
                  <span className="rd-ac-prov__main">
                    <span className="rd-ac-prov__name">{providerLabel(provider)}</span>
                    {isLinked && email && <span className="rd-ac-prov__mail">{email}</span>}
                  </span>
                  {isLinked ? (
                    <RdButton kind="secondary" place="row" disabled={busy || loading} onClick={() => unlink(provider)}>연동 해제</RdButton>
                  ) : (
                    <RdButton kind="secondary" place="row" disabled={busy || loading} onClick={() => link(provider)}>연동하기</RdButton>
                  )}
                </li>
              );
            })}
          </ul>
          {(busy || loading) && <MyLine kind="loading">{busy ? '처리하는 중…' : '불러오는 중…'}</MyLine>}
        </div>
      </RdDialog>
      {asking && (
        <RdConfirmDialog
          title={`${providerLabel(asking)} 연동을 해제하시겠어요?`}
          keepLabel="취소"
          doLabel="연동 해제"
          onKeep={() => setAsking(null)}
          onDo={() => doUnlink(asking)}
        />
      )}
    </>
  );
}

// ───── 4-9 개인정보·동의 ─────
interface ConsentData {
  termsAgreedAt: string | null;
  privacyAgreedAt: string | null;
}

const dashDate = (iso: string | null): string => (iso ? formatKstDate(iso, '-') || '-' : '-');

export function ConsentDialog({ onClose, onGoWithdrawal }: { onClose: () => void; onGoWithdrawal: () => void }) {
  const [data, setData] = useState<ConsentData | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    apiFetch<ConsentData>('/api/me/profile', 'USER')
      .then(setData)
      .catch(() => setLoadError(true));
  }, []);

  let body: React.ReactNode;
  if (loadError) body = <MyLine kind="error">정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</MyLine>;
  else if (!data) body = <MyLine kind="loading">불러오는 중…</MyLine>;
  else {
    body = (
      <div className="rd-mp-editbody">
        <MyDl
          rows={[
            { name: '서비스 이용약관 동의', value: dashDate(data.termsAgreedAt) },
            { name: '개인정보 수집·이용 동의', value: dashDate(data.privacyAgreedAt) },
          ]}
        />
        {/* 동의를 거두는 길은 회원 탈퇴뿐이다(00-36 §4.5) — 허브 맨 아래 [회원 탈퇴]와 같은 모양의 글자 버튼 */}
        <div className="rd-ac-withdrawline">
          <p>동의를 거두시려면 회원 탈퇴가 필요합니다.</p>
          <button type="button" className="rd-ac-textdanger" onClick={onGoWithdrawal}>회원 탈퇴</button>
        </div>
      </div>
    );
  }
  return (
    <RdDialog title="개인정보·동의" onClose={onClose} footer={<RdButton place="dialog" onClick={onClose}>닫기</RdButton>}>
      {body}
    </RdDialog>
  );
}
