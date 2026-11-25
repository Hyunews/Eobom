import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { RdButton } from '../../parts/RdButtons';
import { RdField, RdInput } from '../../parts/RdInputs';
import { RdNotice } from '../../parts/RdNotices';
import { IconMail } from '../../parts/icons';
import { IconLockSmall, IconShield, PartnerRoot } from '../partner/PartnerShell';
import { AdminTopBar } from './AdminShell';
import { useAdminSession } from './AdminSession';
import { NET_ERROR, adminApi } from './adminApi';
import { PV_ADMIN } from './adminData';
import '../partner/partner.css';
import './admin.css';

// 8단계 묶음 12 · /preview/admin/login — 운영자 로그인. 정본: 00-37 §4.1 틀 · 판 6-13 · 00-44 §5-2(이 화면만 좁은 폭).
// 가운데 카드 420: 방패 + "운영자 로그인" · 이메일 · 비밀번호 · [로그인]. 위 바에는 종이 없다. 로그인되면 홈으로(A-3).
// 공개 가입·비밀번호 찾기 없음(계정은 seed-admin.ts로만, 00-37 §2.3).
// 🔄 10-8: 실서버 연결 — POST /api/admin/login. 서버 글(틀림 · 5회 실패 잠금)은 서버가 보낸 그대로 보인다. 세션이 끝나 돌아오면 안내 글을 보인다.

export function AdminLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, signIn } = useAdminSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null);
  const [busy, setBusy] = useState(false);

  // 이미 로그인돼 있으면 로그인 화면을 건너뛴다
  useEffect(() => {
    if (session) navigate(PV_ADMIN.home, { replace: true });
  }, [session, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    const next = {
      email: email.trim() ? undefined : '확인이 필요한 항목입니다.',
      password: password ? undefined : '확인이 필요한 항목입니다.',
    };
    setErrors(next);
    if (next.email || next.password) return;
    setBusy(true);
    try {
      const r = await adminApi('/api/admin/login', { auth: false, method: 'POST', body: { email: email.trim(), password } });
      if (!r.accessToken || !r.refreshToken || !r.admin) {
        setServerError(NET_ERROR);
        return;
      }
      signIn(r.accessToken, r.refreshToken, { name: r.admin.name, role: r.admin.role });
      navigate(PV_ADMIN.home);
    } catch (err) {
      setServerError(err instanceof Error && err.message ? err.message : NET_ERROR);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PartnerRoot>
      <AdminTopBar />
      <main className="rd-ad-login">
        <form className="rd-ad-login__card" onSubmit={submit} noValidate>
          <div className="rd-ad-login__head">
            <IconShield size={26} />
            <h1 className="rd-ad-login__title">운영자 로그인</h1>
          </div>
          {serverError && <RdNotice tone="caution" title={serverError} />}
          <div className="rd-pt-fields">
            <RdField label="이메일" error={errors.email}>
              {(p) => (
                <span className="rd-pt-iconinput">
                  <span className="rd-pt-iconinput__icon"><IconMail size={18} /></span>
                  <RdInput {...p} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
                </span>
              )}
            </RdField>
            <RdField label="비밀번호" error={errors.password}>
              {(p) => (
                <span className="rd-pt-iconinput">
                  <span className="rd-pt-iconinput__icon"><IconLockSmall size={18} /></span>
                  <RdInput {...p} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </span>
              )}
            </RdField>
          </div>
          <RdButton type="submit" kind="primary" place="screen" busy={busy} busyText="로그인 중…">로그인</RdButton>
        </form>
      </main>
    </PartnerRoot>
  );
}
