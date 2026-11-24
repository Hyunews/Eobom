import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AddressSearchModal } from '../../../components/AddressSearchModal';
import { RdButton, RdButtonRow } from '../../parts/RdButtons';
import { RdField, RdInput, RdSelect } from '../../parts/RdInputs';
import { RdNotice } from '../../parts/RdNotices';
import { RdTabs } from '../../parts/RdNav';
import { IconInfo, IconMail, IconSearch } from '../../parts/icons';
import { IconBuilding, IconScale, IconLockSmall, PartnerRoot, PartnerTopBar } from './PartnerShell';
import { usePartnerSession } from './PartnerSession';
import { PartnerApiError, NET_ERROR, partnerApi } from './partnerApi';
import { EXPERT_CATEGORIES, PV_PARTNER } from './partnerData';

// 8단계 묶음 10 · /preview/partner/login — 파트너 포털 입구(로그인 · 가입). 정본: 01-05 §14-2 · 판 6-1(로그인) · 6-2(사업자 가입) · 6-3(전문가 가입).
// 데스크톱 = 왼쪽 460 설명 + 오른쪽 종이 카드(최대 600) / 모바일 = 한 열(제목 한 줄, 심사 안내는 카드 아래).
// 전문가 가입 칸 구성도 입구 카드 한 장이라 여기서 같이 그린다. 반려 사유·재신청은 전문가 서버(expertController.ts)도 사업자와 같은 방식(묶음 11).
// 🔄 10-7: 실서버 연결 — 지금 PartnerPortalPage의 로그인·가입·세션 만료 안내를 옮겼다. 서버 글은 서버가 보낸 그대로 보인다.

type AccountType = 'FACILITY' | 'EXPERT';
type Mode = 'login' | 'signup';
type Result = { tone: 'info' | 'caution' | 'success'; title: string; desc?: string } | null;

// 화면이 만드는 글만 둔다. 서버 오류 글(틀린 비밀번호 · 심사 중 · 반려 · 정지 · 이메일 중복)은 응답의 message를 그대로 쓴다.
const MISMATCH = '비밀번호가 일치하지 않습니다.';
const SIGNUP_OK = '가입 신청이 접수되었습니다. 운영자 심사 후 승인 결과를 안내드립니다.';

const EMPTY = {
  email: '', password: '', passwordConfirm: '',
  bizRegNo: '', companyName: '', ownerName: '', contactName: '', facilityPhone: '',
  category: 'LAWYER', expertName: '', licenseNo: '', licenseOrg: '', expertPhone: '', officeAddress: '', bio: '',
};
type Form = typeof EMPTY;

export function PartnerEntrancePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, signIn } = usePartnerSession();
  const [type, setType] = useState<AccountType>('FACILITY');
  const [mode, setMode] = useState<Mode>('login');
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  // 세션이 끝나 입구로 돌아온 경우의 안내 글(PartnerSession이 router state로 싣는다)
  const [result, setResult] = useState<Result>(() => {
    const notice = (location.state as { notice?: string } | null)?.notice;
    return notice ? { tone: 'caution', title: notice } : null;
  });
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);

  // 이미 로그인돼 있으면 입구를 건너뛴다(지금 PartnerPortalPage가 저장된 로그인으로 바로 대시보드를 연 것과 같다)
  useEffect(() => {
    if (session) navigate(session.type === 'EXPERT' ? PV_PARTNER.expertHome : PV_PARTNER.home, { replace: true });
  }, [session, navigate]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setResult(null);
    setErrors({});
  };

  // 칸마다 오류(브라우저 기본 검증 안 씀, 00-44 §8). 비어 있는 칸은 같은 글 "확인이 필요한 항목입니다."
  const validate = (): boolean => {
    const need: (keyof Form)[] =
      mode === 'login'
        ? ['email', 'password']
        : type === 'FACILITY'
          ? ['email', 'password', 'passwordConfirm', 'bizRegNo', 'companyName', 'ownerName', 'contactName', 'facilityPhone']
          : ['email', 'password', 'passwordConfirm', 'expertName', 'licenseNo', 'expertPhone'];
    const next: Partial<Record<keyof Form, string>> = {};
    need.forEach((k) => {
      if (!form[k].trim()) next[k] = '확인이 필요한 항목입니다.';
    });
    if (mode === 'signup') {
      if (!next.password && form.password.length < 8) next.password = '비밀번호는 8자 이상이어야 합니다.';
      if (!next.passwordConfirm && !next.password && form.password !== form.passwordConfirm) next.passwordConfirm = MISMATCH;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    if (!validate()) return;
    setBusy(true);
    try {
      const base = type === 'FACILITY' ? '/api/partner' : '/api/expert';
      if (mode === 'login') {
        const r = await partnerApi(`${base}/login`, { auth: false, method: 'POST', body: { email: form.email, password: form.password } });
        const name: string | undefined = type === 'FACILITY' ? r.partner?.companyName : r.expert?.name;
        if (!r.accessToken || !r.refreshToken || !name) {
          setResult({ tone: 'caution', title: NET_ERROR });
          return;
        }
        // 로그인 성공 문구는 이름 대신 상호(2026-10-19 개발자). 곧 홈으로 넘어간다.
        setResult({ tone: 'success', title: `${name}님, 로그인되었습니다.` });
        signIn({ type, name }, r.accessToken, r.refreshToken);
        navigate(type === 'FACILITY' ? PV_PARTNER.home : PV_PARTNER.expertHome);
        return;
      }
      const payload =
        type === 'FACILITY'
          ? { email: form.email, password: form.password, bizRegNo: form.bizRegNo, companyName: form.companyName, ownerName: form.ownerName, contactName: form.contactName, contactPhone: form.facilityPhone }
          : { email: form.email, password: form.password, category: form.category, name: form.expertName, licenseNo: form.licenseNo, licenseOrg: form.licenseOrg, contactPhone: form.expertPhone, officeAddress: form.officeAddress, bio: form.bio };
      const r = await partnerApi(`${base}/signup`, { auth: false, method: 'POST', body: payload });
      setResult({ tone: 'info', title: r.message || SIGNUP_OK });
      setForm(EMPTY);
      setMode('login');
    } catch (err) {
      if (err instanceof PartnerApiError) {
        // 🔴 반려된 계정은 사유를 같이 보인다(01-05 §14-2). 판 6-11 "심사 대기"·6-12 "반려됨" 화면은 만들지 않는다.
        const reason = err.status === 403 && err.data?.status === 'REJECTED' && err.data.rejectReason ? `반려 사유: ${err.data.rejectReason}` : undefined;
        setResult({ tone: 'caution', title: err.message || NET_ERROR, desc: reason });
      } else {
        setResult({ tone: 'caution', title: NET_ERROR });
      }
    } finally {
      setBusy(false);
    }
  };


  const field = (k: keyof Form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <RdField label={label} error={errors[k]}>
      {(p) => <RdInput {...p} value={form[k]} onChange={set(k)} {...props} />}
    </RdField>
  );

  return (
    <PartnerRoot>
      <PartnerTopBar />
      <div className={`rd-pt-enter${mode === 'signup' ? ' is-signup' : ''}`}>
        <div className="rd-pt-enter__intro">
          <h1 className="rd-pt-enter__title">사업자·전문가 파트너 포털</h1>
          <p className="rd-pt-enter__sub">
            <span>이메일과 비밀번호로 가입·로그인합니다.</span>
            <span>소셜 로그인이 아닙니다.</span>
          </p>
          {/* 심사 안내: 데스크톱은 점선 아래 왼쪽 칸, 모바일은 카드 아래(CSS가 order로 옮김) */}
          <p className="rd-pt-enter__review rd-pt-enter__review--desk">
            <IconInfo size={22} />
            <span>가입 신청 후 운영자 심사를 거쳐 승인되면 로그인하실 수 있습니다.</span>
          </p>
        </div>

        <form className="rd-pt-card" onSubmit={submit} noValidate>
          <div className="rd-pt-types" role="group" aria-label="계정 유형">
            <button type="button" aria-pressed={type === 'FACILITY'} className="rd-pt-type" onClick={() => { setType('FACILITY'); setErrors({}); setResult(null); }}>
              <IconBuilding />
              <span className="rd-pt-type__long">장사시설 사업자</span>
              <span className="rd-pt-type__short">사업자</span>
            </button>
            <button type="button" aria-pressed={type === 'EXPERT'} className="rd-pt-type" onClick={() => { setType('EXPERT'); setErrors({}); setResult(null); }}>
              <IconScale />
              <span>전문가</span>
            </button>
          </div>

          <RdTabs
            label="로그인 또는 회원가입"
            tabs={[{ value: 'login', label: '로그인' }, { value: 'signup', label: '회원가입' }]}
            value={mode}
            onChange={(v) => switchMode(v as Mode)}
          />

          {result && (
            <div role={result.tone === 'caution' ? 'alert' : 'status'}>
              <RdNotice tone={result.tone} title={result.title}>{result.desc}</RdNotice>
            </div>
          )}

          {mode === 'login' ? (
            <div className="rd-pt-fields">
              <RdField label="이메일" error={errors.email}>
                {(p) => (
                  <span className="rd-pt-iconinput">
                    <span className="rd-pt-iconinput__icon"><IconMail size={18} /></span>
                    <RdInput {...p} type="email" placeholder="partner@example.com" autoComplete="username" value={form.email} onChange={set('email')} />
                  </span>
                )}
              </RdField>
              <RdField label="비밀번호" error={errors.password}>
                {(p) => (
                  <span className="rd-pt-iconinput">
                    <span className="rd-pt-iconinput__icon"><IconLockSmall size={18} /></span>
                    <RdInput {...p} type="password" autoComplete="current-password" value={form.password} onChange={set('password')} />
                  </span>
                )}
              </RdField>
            </div>
          ) : (
            <>
              <section className="rd-pt-sec">
                <h2 className="rd-pt-sec__title">계정</h2>
                {field('email', '이메일', { type: 'email', autoComplete: 'username' })}
                <div className="rd-pt-grid2">
                  {field('password', '비밀번호 (8자 이상)', { type: 'password', autoComplete: 'new-password' })}
                  {field('passwordConfirm', '비밀번호 확인', { type: 'password', autoComplete: 'new-password' })}
                </div>
              </section>

              {type === 'FACILITY' ? (
                <section className="rd-pt-sec">
                  <h2 className="rd-pt-sec__title">사업자 정보</h2>
                  <div className="rd-pt-grid2">
                    {field('bizRegNo', '사업자등록번호', { placeholder: '000-00-00000' })}
                    {field('companyName', '상호')}
                    {field('ownerName', '대표자명')}
                    {field('contactName', '담당자명')}
                    {field('facilityPhone', '담당자 연락처', { type: 'tel' })}
                  </div>
                </section>
              ) : (
                <section className="rd-pt-sec">
                  <h2 className="rd-pt-sec__title">자격 정보</h2>
                  <div className="rd-pt-grid2">
                    <RdField label="전문 분야">
                      {(p) => (
                        <RdSelect {...p} value={form.category} onChange={set('category')}>
                          {EXPERT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                        </RdSelect>
                      )}
                    </RdField>
                    {field('expertName', '성명')}
                    {field('licenseNo', '자격증 등록번호')}
                    {field('expertPhone', '연락처', { type: 'tel' })}
                    <div className="rd-pt-span2">
                      <RdField label="등록 기관" optional>
                        {(p) => <RdInput {...p} placeholder="예: 대한변호사협회" value={form.licenseOrg} onChange={set('licenseOrg')} />}
                      </RdField>
                    </div>
                    <div className="rd-pt-span2">
                      <RdField label="사무실 주소" optional>
                        {(p) => (
                          <div className="rd-pt-addr">
                            <RdInput {...p} placeholder="주소 검색으로 입력하거나 직접 입력 (예: ..., 0층)" value={form.officeAddress} onChange={set('officeAddress')} />
                            <RdButton kind="secondary" place="row" onClick={() => setSearching(true)}>
                              <span className="rd-pt-addr__btn"><IconSearch size={18} />주소 검색</span>
                            </RdButton>
                          </div>
                        )}
                      </RdField>
                    </div>
                    <div className="rd-pt-span2">
                      <RdField label="소개" optional>
                        {(p) => <textarea {...p} className="rd-input rd-input--area" rows={4} value={form.bio} onChange={set('bio')} />}
                      </RdField>
                    </div>
                  </div>
                </section>
              )}
            </>
          )}

          <RdButtonRow place="screen">
            <RdButton type="submit" busy={busy} busyText="처리 중…">{mode === 'login' ? '로그인' : '가입 신청'}</RdButton>
          </RdButtonRow>
        </form>

        <p className="rd-pt-enter__review rd-pt-enter__review--mob">
          <IconInfo size={20} />
          <span>가입 신청 후 운영자 심사를 거쳐 승인되면 로그인하실 수 있습니다.</span>
        </p>
      </div>
      {searching && (
        <AddressSearchModal
          onSelect={(a) => setForm((f) => ({ ...f, officeAddress: a.roadAddress || a.jibunAddress }))}
          onClose={() => setSearching(false)}
        />
      )}
    </PartnerRoot>
  );
}
