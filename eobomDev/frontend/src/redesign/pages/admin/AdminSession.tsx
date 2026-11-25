import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { registerSessionExpiredHandler } from '../../../lib/api';
import { clearSession, getDisplayName, getToken, setSession } from '../../../lib/storage';
import { adminApi } from './adminApi';
import { PV_ADMIN, type AdminBadges, type AdminDashboard, type AdminNotification, type AdminRole, badgesOf } from './adminData';

// 00-44 §9-5-3 10-8 · 운영자 로그인 상태. 지금 AdminPage의 `token`·`adminName` + `registerSessionExpiredHandler('ADMIN')`를 옮긴 것.
// 저장 키·저장소(localStorage `eobom_admin_*`)는 지금 `lib/storage.ts` 그대로 — 이미 로그인한 운영자의 세션이 이어져야 한다(00-34 §4.2).
// 등급(SUPERADMIN · OPERATOR)은 저장하지 않고 로그인한 뒤 `GET /api/admin/me`로 읽는다 — 화면이 열쇠 버튼을 흐리게 하는 근거일 뿐이고, 막는 것은 서버다.

export interface AdminSessionInfo {
  name: string;
  role: AdminRole;
}

interface Value {
  /** 등급까지 알게 된 로그인 상태. 저장된 로그인이 있지만 등급을 아직 못 읽었으면 null + `checking` */
  session: AdminSessionInfo | null;
  checking: boolean;
  dashboard: AdminDashboard | null;
  badges: AdminBadges;
  notifications: AdminNotification[];
  signIn: (token: string, refreshToken: string, admin: { name: string; role: AdminRole }) => void;
  signOut: () => void;
  /** 홈 건수 · 알림을 다시 읽는다. 홈은 실패를 보이려고 던지는 쪽(`loadDashboard`)을 쓴다 */
  loadDashboard: () => Promise<AdminDashboard>;
  refreshBell: () => Promise<void>;
  readAll: () => Promise<void>;
}

const Ctx = createContext<Value | null>(null);

export function useAdminSession(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAdminSession은 AdminSessionProvider 안에서만 쓴다');
  return v;
}

export function AdminSessionProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [session, setSessionState] = useState<AdminSessionInfo | null>(null);
  // 저장된 로그인이 있으면 처음에는 등급을 묻는 중이다(깜빡임 없이 입구로 보내지 않기 위해)
  const [checking, setChecking] = useState<boolean>(() => !!getToken('ADMIN'));
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);

  const signIn = useCallback((token: string, refreshToken: string, admin: { name: string; role: AdminRole }) => {
    setSession('ADMIN', { displayName: admin.name, token, refreshToken });
    setSessionState({ name: admin.name, role: admin.role });
    setChecking(false);
  }, []);

  const signOut = useCallback(() => {
    clearSession('ADMIN');
    setSessionState(null);
    setDashboard(null);
    setNotifications([]);
    setChecking(false);
  }, []);

  // apiFetch가 ADMIN 토큰으로 401을 받으면 부르는 콜백(00-34 §6). 로그아웃하고 로그인 화면으로 보내며 안내 글을 router state로 싣는다(alert 안 씀).
  const expiredRef = useRef((_message: string) => {});
  expiredRef.current = (message: string) => {
    signOut();
    navigate(PV_ADMIN.login, { replace: true, state: { notice: message } });
  };
  useEffect(() => {
    registerSessionExpiredHandler('ADMIN', (m) => expiredRef.current(m));
    return () => registerSessionExpiredHandler('ADMIN', undefined);
  }, []);

  // 저장된 로그인이 있으면 등급을 읽는다
  useEffect(() => {
    if (!checking) return;
    let alive = true;
    adminApi<{ name: string; role: AdminRole }>('/api/admin/me')
      .then((r) => {
        if (!alive) return;
        setSessionState({ name: r.data.name || getDisplayName('ADMIN') || '', role: r.data.role });
        setChecking(false);
      })
      .catch((e) => {
        if (!alive) return;
        // 401이면 만료 처리가 이미 끝났다. 그 밖의 오류(서버 꺼짐)는 로그인을 지우지 않고 입구로 보낸다.
        if (!(e as { expired?: boolean }).expired) {
          setSessionState(null);
          setChecking(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [checking]);

  const loadDashboard = useCallback(async () => {
    const r = await adminApi<AdminDashboard>('/api/admin/dashboard');
    setDashboard(r.data);
    return r.data;
  }, []);

  const refreshBell = useCallback(async () => {
    const r = await adminApi<{ items: AdminNotification[] }>('/api/admin/notifications');
    setNotifications(Array.isArray(r.data?.items) ? r.data.items : []);
  }, []);

  const readAll = useCallback(async () => {
    await adminApi('/api/admin/notifications/read-all', { method: 'POST' });
    setNotifications((list) => list.map((n) => ({ ...n, unread: false })));
  }, []);

  // 로그인 상태가 되면 메뉴 숫자(홈 건수)와 알림 종을 읽는다. 실패해도 화면은 열린다(숫자·알림만 안 보인다).
  const role = session?.role;
  useEffect(() => {
    if (!role) return;
    loadDashboard().catch(() => {});
    refreshBell().catch(() => {});
  }, [role, loadDashboard, refreshBell]);

  const badges = useMemo(() => badgesOf(dashboard), [dashboard]);
  const value = useMemo(
    () => ({ session, checking, dashboard, badges, notifications, signIn, signOut, loadDashboard, refreshBell, readAll }),
    [session, checking, dashboard, badges, notifications, signIn, signOut, loadDashboard, refreshBell, readAll],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** 로그인 전이면 로그인 화면으로 보낸다. 등급을 읽는 동안은 빈 화면. */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const { session, checking } = useAdminSession();
  if (checking) return null;
  if (!session) return <Navigate to={PV_ADMIN.login} replace />;
  return <>{children}</>;
}
