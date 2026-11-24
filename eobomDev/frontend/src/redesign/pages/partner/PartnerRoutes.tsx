import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PartnerGate, PartnerSessionProvider, usePartnerSession } from './PartnerSession';
import { PartnerEntrancePage } from './PartnerEntrancePage';
import { PartnerHomePage } from './PartnerHomePage';
import { PartnerInquiriesPage } from './PartnerInquiriesPage';
import { PartnerFacilityPage } from './PartnerFacilityPage';
import { PartnerLinkPage } from './PartnerLinkPage';
import { PartnerAccountPage, PartnerSettlementPage } from './PartnerAccountPage';
import { ExpertHomePage } from './ExpertHomePage';
import { ExpertConsultsPage } from './ExpertConsultsPage';
import { ExpertProfilePage, ExpertAdsPage } from './ExpertProfilePage';
import { PV_PARTNER } from './partnerData';

// 8단계 묶음 10·11 · 파트너(장사시설 · 전문가) 미리보기 주소 모음. 🔴 이용자 헤더·바닥글이 없는 포털 화면이라 PreviewApp의 RdLayout 밖에서 연다(조문객 화면과 같다).
// 메뉴·링크 어디에도 이 주소를 넣지 않는다(00-44 §9-4 공통 조건).
// 10-7: 로그인 상태를 PartnerSessionProvider가 쥔다. 로그인 전에 안쪽 주소로 들어오면 입구로, 다른 종류 계정이면 자기 홈으로 돌려보낸다.

/** `/partner` 맨주소 — 로그인했으면 홈, 아니면 입구(즐겨찾기 대비, 00-44 §9-5-3 10-9 표) */
function PartnerBare() {
  const { session } = usePartnerSession();
  if (!session) return <Navigate to={PV_PARTNER.login} replace />;
  return <Navigate to={session.type === 'EXPERT' ? PV_PARTNER.expertHome : PV_PARTNER.home} replace />;
}

const facility = (el: React.ReactNode) => <PartnerGate type="FACILITY">{el}</PartnerGate>;
const expert = (el: React.ReactNode) => <PartnerGate type="EXPERT">{el}</PartnerGate>;

export function PartnerRoutes() {
  return (
    <PartnerSessionProvider>
      <Routes>
        <Route path="login" element={<PartnerEntrancePage />} />
        <Route path="home" element={facility(<PartnerHomePage />)} />
        <Route path="inquiries" element={facility(<PartnerInquiriesPage />)} />
        <Route path="facility" element={facility(<PartnerFacilityPage />)} />
        <Route path="link" element={facility(<PartnerLinkPage />)} />
        <Route path="account" element={facility(<PartnerAccountPage />)} />
        <Route path="settlement" element={facility(<PartnerSettlementPage />)} />
        <Route path="expert/home" element={expert(<ExpertHomePage />)} />
        <Route path="expert/consults" element={expert(<ExpertConsultsPage />)} />
        <Route path="expert/profile" element={expert(<ExpertProfilePage />)} />
        <Route path="expert/ads" element={expert(<ExpertAdsPage />)} />
        <Route path="*" element={<PartnerBare />} />
      </Routes>
    </PartnerSessionProvider>
  );
}
