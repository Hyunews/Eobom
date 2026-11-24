import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { KAKAO_CHANNEL_CHAT_URL } from '../../../config';
import { apiFetch, apiFetchRaw } from '../../../lib/api';
import { useAuth } from '../../auth/AuthProvider';
import { AuthLinkDialog, ConsentDialog, ProfileDialog } from './AccountDialogs';
import { LINK_RESULT_KEY, type LinkResult } from './accountData';
import { FamilyDialog } from './FamilyDialog';
import { WithdrawDialog } from './WithdrawDialog';
import { RdBadge } from '../../parts/RdButtons';
import { RdButton } from '../../parts/RdButtons';
import { RdList } from '../../parts/RdCards';
import { IconChevronRight, IconMail, IconSend, IconUser, IconUsers } from '../../parts/icons';
import {
  IconBook, IconBubble, IconExternal, IconFlower, IconGear, IconInbox, IconPhoneHeart, IconQuill, IconShield, MyGate, MySec,
} from './myShared';
import { PV } from './myData';
import './mypage.css';

// 10-5 · 마이페이지 허브 — 프로필·건수는 /api/auth/me · /api/me/summary(지금 MyPage.tsx와 같은 두 호출). 정본: 00-36 §4.1.
// 10-6 · 내 정보 · 가족 지정 · 계정 연동 · 개인정보·동의 · 탈퇴 창은 각자 서버를 부른다. 지금 App.tsx의 열림 상태를 허브가 이어받는다.
// 🔄 10-28 가족 지정 창은 `?dialog=family` 주소로 바로 열린다(PV.family) — 엔딩노트·보관함의 [가족 지정하기]·[가족 추가]가 이 주소로 온다.

type DlgKind = 'profile' | 'family' | 'auth' | 'consent' | 'withdraw';

interface Row {
  icon: React.ReactNode;
  name: string;
  /** 미리보기 안의 화면 */
  to?: string;
  /** 바깥 링크(새 창) */
  external?: string;
  /** 누르면 여는 창 */
  dialog?: DlgKind;
}

const SECTION_ME: Row[] = [
  { icon: <IconUser size={22} />, name: '내 정보', dialog: 'profile' },
  { icon: <IconUsers size={22} />, name: '가족 지정', dialog: 'family' },
];
const SECTION_LEFT: Row[] = [
  { icon: <IconBook />, name: '디지털 엔딩노트', to: PV.endingNote },
  { icon: <IconMail size={22} />, name: '유족 메시지 보관함', to: PV.farewell },
  { icon: <IconPhoneHeart />, name: '디지털 정산', to: PV.digital },
  { icon: <IconFlower />, name: '내 부고장 · 추모관', to: PV.list },
  { icon: <IconQuill />, name: '내가 남긴 방명록', to: PV.guestbook },
];
const SECTION_SHARED: Row[] = [{ icon: <IconInbox />, name: '나를 가족으로 지정한 분', to: PV.familyShared }];
const SECTION_ACTIVITY: Row[] = [
  { icon: <IconSend size={22} />, name: '내 상담 내역', to: PV.consult },
  { icon: <IconBubble />, name: '카카오톡으로 문의하기', external: KAKAO_CHANNEL_CHAT_URL },
  { icon: <IconShield />, name: '개인정보·동의', dialog: 'consent' },
];

function NavRows({ rows, onOpen }: { rows: Row[]; onOpen: (kind: DlgKind) => void }) {
  return (
    <RdList>
      {rows.map((r) => {
        const inner = (
          <>
            <span className="rd-navrow__icon">{r.icon}</span>
            <span className="rd-row__main">
              <span className="rd-navrow__name">{r.name}</span>
            </span>
            <span className="rd-row__chev">{r.external ? <IconExternal /> : <IconChevronRight />}</span>
          </>
        );
        return (
          <li className="rd-list__li" key={r.name}>
            {r.to ? (
              <Link className="rd-row rd-row--nav rd-mp-navrow" to={r.to}>{inner}</Link>
            ) : r.external ? (
              <a className="rd-row rd-row--nav rd-mp-navrow" href={r.external} target="_blank" rel="noopener noreferrer">{inner}</a>
            ) : (
              <button type="button" className="rd-row rd-row--nav rd-mp-navrow" onClick={() => r.dialog && onOpen(r.dialog)}>{inner}</button>
            )}
          </li>
        );
      })}
    </RdList>
  );
}

interface MyProfile {
  name: string;
  email: string | null;
  profileImage: string | null;
  role: string;
}

interface MySummary {
  leadCount: number;
  consultCount: number;
  obituaryCount: number;
}

export function MyHubPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { currentUser, openLogin, logout } = useAuth();
  const [dlg, setDlg] = useState<DlgKind | null>(null);
  const [linkResult, setLinkResult] = useState<LinkResult | null>(null);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [summary, setSummary] = useState<MySummary | null>(null);

  // 로그인 전에는 API를 치지 않는다(00-34 §2.4). /api/auth/me는 {status, user} 모양이라 apiFetchRaw로 읽는다.
  useEffect(() => {
    if (!currentUser) {
      setProfile(null);
      setSummary(null);
      return;
    }
    apiFetchRaw('/api/auth/me', 'USER')
      .then((res) => res.json())
      .then((data) => {
        if (data.status === 'success') {
          setProfile({ name: data.user.name, email: data.user.email ?? null, profileImage: data.user.profileImage ?? null, role: data.user.role || 'USER' });
        }
      })
      .catch(() => { /* 실패하면 헤더에 이미 보이는 이름만으로 화면을 유지한다 */ });
    apiFetch<MySummary>('/api/me/summary', 'USER').then(setSummary).catch(() => { /* 실패하면 0으로 보인다 */ });
  }, [currentUser]);

  // 소셜 계정 연동을 마치고 돌아온 결과(AuthProvider가 담아 둔다)가 있으면 계정 연동 창을 그 결과와 함께 연다 — 지금 App.tsx와 같다
  useEffect(() => {
    if (!currentUser) return;
    const raw = sessionStorage.getItem(LINK_RESULT_KEY);
    if (!raw) return;
    sessionStorage.removeItem(LINK_RESULT_KEY);
    try {
      setLinkResult(JSON.parse(raw) as LinkResult);
      setDlg('auth');
    } catch {
      /* 읽지 못하면 창을 열지 않는다 */
    }
  }, [currentUser]);

  // ?dialog=family — 가족 지정 창이 바로 열리는 주소
  useEffect(() => {
    if (currentUser && params.get('dialog') === 'family') setDlg('family');
  }, [currentUser, params]);

  const open = (kind: DlgKind) => setDlg(kind);
  const close = () => {
    const fromParam = dlg === 'family' && params.get('dialog') === 'family';
    setDlg(null);
    setLinkResult(null);
    if (fromParam) {
      // 엔딩노트·보관함에서 건너온 것이면 왔던 쪽으로 돌려보낸다. 주소로 바로 들어왔으면 허브에 남는다.
      if ((location.state as { back?: boolean } | null)?.back) navigate(-1);
      else setParams({}, { replace: true });
    }
  };

  if (!currentUser) {
    // 이 화면엔 쪽 제목이 없다 — 공통 틀 "마이페이지는 로그인 후 이용 가능합니다."
    return (
      <div className="rd-container rd-screen">
        <MyGate screenName="마이페이지" onLogin={() => openLogin()} />
      </div>
    );
  }

  const name = profile?.name || currentUser.split(' (')[0];
  const email = profile ? profile.email || '이메일 정보 없음' : '';
  const consultCount = (summary?.consultCount ?? 0) + (summary?.leadCount ?? 0);
  const obituaryCount = summary?.obituaryCount ?? 0;

  return (
    <div className="rd-container rd-screen">
      <div className="rd-mp-read">
        <div className="rd-mp-head">
          <div className="rd-mp-avatar" role="img" aria-label="프로필 사진">
            {profile?.profileImage ? <img src={profile.profileImage} alt="" /> : name.charAt(0)}
          </div>
          <div className="rd-mp-head__body">
            <div className="rd-mp-head__name">
              <h1 className="rd-t-title">{name} 님</h1>
              <span className="rd-mp-head__badge"><RdBadge kind="draft">{profile?.role === 'ADMIN' ? 'ADMIN' : 'MEMBER'}</RdBadge></span>
            </div>
            <p className="rd-mp-head__email">{email}</p>
          </div>
          {/* 계정 연동 창(4-4). 데스크톱 = 아이콘 + 글자, 모바일 = 아이콘만 */}
          <RdButton kind="secondary" aria-label="계정 연동" onClick={() => open('auth')}>
            <IconGear />
            <span className="rd-mp-desk">계정 연동</span>
          </RdButton>
        </div>

        {/* 숫자 줄 — 상담·부고장 모두 숫자 + ›, 각각 아래 목록의 같은 이름 줄로 가는 두 번째 입구 */}
        <div className="rd-mp-statwrap">
          <dl className="rd-stats rd-mp-stats">
            <div className="rd-stats__cell">
              <dt><IconSend size={16} />상담</dt>
              <dd>{consultCount}</dd>
            </div>
            <div className="rd-stats__cell">
              <dt><IconFlower size={16} />부고장</dt>
              <dd>{obituaryCount}</dd>
            </div>
          </dl>
          {/* 각 칸 절반을 덮는 링크 — dt·dd를 링크로 감싸지 않으려고 dl 밖에 둔다 */}
          <Link className="rd-mp-stat__link rd-mp-stat__link--left" to={PV.consult} aria-label={`상담 ${consultCount}건, 내 상담 내역으로`}>
            <span aria-hidden="true"><IconChevronRight /></span>
          </Link>
          <Link className="rd-mp-stat__link" to={PV.list} aria-label={`부고장 ${obituaryCount}건, 내 부고장·추모관으로`}>
            <span aria-hidden="true"><IconChevronRight /></span>
          </Link>
        </div>

        {/* 나 — 구간 제목 없음(4단계 확정) */}
        <section className="rd-mp-sec"><NavRows rows={SECTION_ME} onOpen={open} /></section>
        <MySec title="내가 남긴 것"><NavRows rows={SECTION_LEFT} onOpen={open} /></MySec>
        <MySec title="나에게 공유된 것"><NavRows rows={SECTION_SHARED} onOpen={open} /></MySec>
        <MySec title="내 활동과 계정"><NavRows rows={SECTION_ACTIVITY} onOpen={open} /></MySec>

        <div className="rd-mp-bottom">
          <button type="button" onClick={logout}>로그아웃</button>
          <button type="button" className="rd-mp-bottom__danger" onClick={() => open('withdraw')}>회원 탈퇴</button>
        </div>
      </div>

      {dlg === 'profile' && <ProfileDialog onClose={close} />}
      {dlg === 'family' && <FamilyDialog onClose={close} />}
      {dlg === 'auth' && <AuthLinkDialog initialResult={linkResult} onClose={close} />}
      {dlg === 'consent' && <ConsentDialog onClose={close} onGoWithdrawal={() => open('withdraw')} />}
      {dlg === 'withdraw' && <WithdrawDialog onClose={close} onGoExport={() => navigate(PV.farewell)} onDone={() => { close(); logout(); }} />}
    </div>
  );
}
