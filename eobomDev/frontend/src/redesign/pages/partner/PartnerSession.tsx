import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { registerSessionExpiredHandler } from '../../../lib/api';
import { clearSession, getDisplayName, getPartnerType, getToken, setSession } from '../../../lib/storage';
import { PV_PARTNER } from './partnerData';
import { partnerApi } from './partnerApi';

// 00-44 §9-5-3 10-7 · 파트너 로그인 상태(사업자·전문가 공용). 지금 PartnerPortalPage의 `loggedIn` + `registerSessionExpiredHandler('PARTNER')`를 옮긴 것.
// 저장 키·저장소(localStorage `eobom_biz_*`)는 지금 `lib/storage.ts`를 그대로 쓴다 — 이미 로그인한 파트너의 세션이 이어져야 한다(00-34 §4.2).
// 이용자 로그인(`AuthProvider`)과는 별개다 — 회원 토큰과 파트너 토큰은 따로 산다.

export type PartnerType = 'FACILITY' | 'EXPERT';
export interface PartnerSessionInfo {
  type: PartnerType;
  name: string;
}

interface Value {
  session: PartnerSessionInfo | null;
  /** 메뉴 옆 갈색 숫자 — 사업자 = 응답 전 문의(접수·전달됨), 전문가 = 수락 전 상담(접수). 아직 모르면 null */
  badge: number | null;
  signIn: (info: PartnerSessionInfo, token: string, refreshToken: string) => void;
  signOut: () => void;
  /** 숫자를 서버에서 다시 센다. 실패하면 던진다(홈이 "불러오지 못했습니다"를 보이려고) */
  refreshBadge: () => Promise<number>;
}

const Ctx = createContext<Value | null>(null);

export function usePartnerSession(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePartnerSession은 PartnerSessionProvider 안에서만 쓴다');
  return v;
}

const readSession = (): PartnerSessionInfo | null => {
  const type = getPartnerType();
  const name = getDisplayName('PARTNER');
  if (!getToken('PARTNER') || !name || (type !== 'FACILITY' && type !== 'EXPERT')) return null;
  return { type, name };
};

/**
 * 응답 전 문의 수 — 접수 + 전달됨. 새 API 없이 지금 목록 API의 `count`로 센다(00-44 §9-5-3 10-7 · 01-05 §14-3).
 * 🔴 순서가 중요하다: 목록을 부르면 서버가 접수 건을 전달됨으로 바꾼다(01-05 §4.3). "전달됨"을 먼저 세고 "접수"를 나중에 세야 한 건이 두 번 세어지지 않는다.
 */
async function countWaitingLeads(): Promise<number> {
  const notified = await partnerApi('/api/partner/leads?status=NOTIFIED&page=1&pageSize=1');
  const requested = await partnerApi('/api/partner/leads?status=REQUESTED&page=1&pageSize=1');
  return (notified.count ?? 0) + (requested.count ?? 0);
}

async function countWaitingConsults(): Promise<number> {
  const r = await partnerApi<unknown[]>('/api/expert/consult-requests?status=REQUESTED');
  return Array.isArray(r.data) ? r.data.length : 0;
}

export function PartnerSessionProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [session, setSessionState] = useState<PartnerSessionInfo | null>(readSession);
  const [badge, setBadge] = useState<number | null>(null);

  const signIn = useCallback((info: PartnerSessionInfo, token: string, refreshToken: string) => {
    setSession('PARTNER', { displayName: info.name, token, refreshToken, type: info.type });
    setBadge(null);
    setSessionState(info);
  }, []);

  const signOut = useCallback(() => {
    clearSession('PARTNER');
    setBadge(null);
    setSessionState(null);
  }, []);

  // apiFetch가 PARTNER 토큰(사업자·전문가 공용)으로 401을 받으면 부르는 콜백(00-34 §6). 로그아웃하고 입구로 보내며 안내 글을 싣는다.
  // 🔴 alert()를 쓰지 않는다(지금 PartnerPortalPage와 같다 — 입구 결과 상자에 보인다).
  const expiredRef = useRef((message: string) => {});
  expiredRef.current = (message: string) => {
    signOut();
    navigate(PV_PARTNER.login, { replace: true, state: { notice: message } });
  };
  useEffect(() => {
    registerSessionExpiredHandler('PARTNER', (message) => expiredRef.current(message));
    return () => registerSessionExpiredHandler('PARTNER', undefined);
  }, []);

  const type = session?.type;
  const refreshBadge = useCallback(async () => {
    const n = type === 'EXPERT' ? await countWaitingConsults() : await countWaitingLeads();
    setBadge(n);
    return n;
  }, [type]);

  // 로그인돼 있으면 메뉴 숫자를 한 번 센다. 실패해도 화면은 열린다(숫자만 안 보인다).
  useEffect(() => {
    if (!type) return;
    refreshBadge().catch(() => {});
  }, [type, refreshBadge]);

  const value = useMemo(() => ({ session, badge, signIn, signOut, refreshBadge }), [session, badge, signIn, signOut, refreshBadge]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** 로그인 전이면 입구로, 다른 종류 계정이면 자기 홈으로 돌려보낸다. */
export function PartnerGate({ type, children }: { type: PartnerType; children: React.ReactNode }) {
  const { session } = usePartnerSession();
  if (!session) return <Navigate to={PV_PARTNER.login} replace />;
  if (session.type !== type) return <Navigate to={session.type === 'EXPERT' ? PV_PARTNER.expertHome : PV_PARTNER.home} replace />;
  return <>{children}</>;
}
