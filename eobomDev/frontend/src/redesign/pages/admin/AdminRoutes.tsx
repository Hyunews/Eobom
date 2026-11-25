import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminGate, AdminSessionProvider, useAdminSession } from './AdminSession';
import { AdminLoginPage } from './AdminLoginPage';
import { AdminHomePage } from './AdminHomePage';
import { AdminClaimsPage, AdminExpertsPage, AdminPartnersPage } from './AdminReviewPages';
import { AdminConsultsPage, AdminFacilitiesPage, AdminLeadsPage } from './AdminFacilityPages';
import { AdminMembersPage, AdminMemorialsPage, AdminObituariesPage } from './AdminMemberPages';
import { AdminDeathPage, AdminPurgePage } from './AdminAfterDeathPages';
import { AdminAccountsPage, AdminAuditPage, AdminRatesPage, AdminSettlementPage } from './AdminRecordPages';
import { PV_ADMIN } from './adminData';
import '../partner/partner.css';
import './admin.css';

// 8단계 묶음 12·13 · 운영자 미리보기 주소 모음. 🔴 이용자 헤더·바닥글이 없는 포털 화면이라 PreviewApp의 RdLayout 밖에서 연다(파트너 화면과 같다).
// 메뉴·링크 어디에도 이 주소를 넣지 않는다(00-44 §9-4 공통 조건). 주소 = /preview/admin/<메뉴 key> (adminData.ts adminMenuGroups).
// 🔄 10-8: 로그인 상태를 AdminSessionProvider가 쥔다. 로그인 전에 안쪽 주소로 오면 로그인 화면으로 보낸다. 🔴 이 가림은 화면일 뿐 — 서버가 모든 /api/admin 요청에서 토큰·등급을 다시 검사한다.

/** `/admin` 맨주소 — 로그인했으면 홈, 아니면 로그인 화면(즐겨찾기 대비, 00-44 §9-5-3 10-9 표) */
function AdminBare() {
  const { session, checking } = useAdminSession();
  if (checking) return null;
  return <Navigate to={session ? PV_ADMIN.home : PV_ADMIN.login} replace />;
}

const gated = (el: React.ReactNode) => <AdminGate>{el}</AdminGate>;

export function AdminRoutes() {
  return (
    <AdminSessionProvider>
      <Routes>
        <Route path="login" element={<AdminLoginPage />} />
        <Route path="home" element={gated(<AdminHomePage />)} />
        <Route path="partners" element={gated(<AdminPartnersPage />)} />
        <Route path="experts" element={gated(<AdminExpertsPage />)} />
        <Route path="claims" element={gated(<AdminClaimsPage />)} />
        <Route path="facilities" element={gated(<AdminFacilitiesPage />)} />
        <Route path="leads" element={gated(<AdminLeadsPage />)} />
        <Route path="consults" element={gated(<AdminConsultsPage />)} />
        <Route path="members" element={gated(<AdminMembersPage />)} />
        <Route path="memorials" element={gated(<AdminMemorialsPage />)} />
        <Route path="obituaries" element={gated(<AdminObituariesPage />)} />
        <Route path="death" element={gated(<AdminDeathPage />)} />
        <Route path="purge" element={gated(<AdminPurgePage />)} />
        <Route path="rates" element={gated(<AdminRatesPage />)} />
        <Route path="settlement" element={gated(<AdminSettlementPage />)} />
        <Route path="audit" element={gated(<AdminAuditPage />)} />
        <Route path="accounts" element={gated(<AdminAccountsPage />)} />
        <Route path="*" element={<AdminBare />} />
      </Routes>
    </AdminSessionProvider>
  );
}
