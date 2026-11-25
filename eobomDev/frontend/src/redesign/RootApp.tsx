import React, { useLayoutEffect } from 'react';
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom';
import { RdLayout } from './layout/RdLayout';
import { LandingPage } from './pages/LandingPage';
import { EndingNotePage } from './pages/prep/EndingNotePage';
import { FarewellPage } from './pages/prep/FarewellPage';
import { CounselingPage } from './pages/prep/CounselingPage';
import { GuidePage } from './pages/after/GuidePage';
import { PickupPage } from './pages/after/PickupPage';
import { DigitalPage } from './pages/after/DigitalPage';
import { FacilityPage } from './pages/after/FacilityPage';
import { ObituaryPage } from './pages/after/ObituaryPage';
import { FacilityDetailPage } from './pages/after/FacilityDetailPage';
import { visitorRoutes } from './pages/visitor/VisitorRoutes';
import { PartnerRoutes } from './pages/partner/PartnerRoutes';
import { AdminRoutes } from './pages/admin/AdminRoutes';
import { MyHubPage } from './pages/my/MyHubPage';
import { MyListPage } from './pages/my/MyListPage';
import { MemorialPage } from './pages/my/MemorialPage';
import { MyGuestbookPage } from './pages/my/MyGuestbookPage';
import { MyConsultationsPage } from './pages/my/MyConsultationsPage';
import { SharedPage } from './pages/my/SharedPage';
import { TermsPage } from './pages/legal/TermsPage';
import { PrivacyPage } from './pages/legal/PrivacyPage';
import { AuthProvider } from './auth/AuthProvider';

// 10-9 — 뿌리 앱. 주소는 지금 서비스와 같다(00-44 §9-5-3 10-9 표).
//  · 조문객 4주소(/o · /m · /memorial-extend · /invite)는 이미 나간 링크라 모양을 그대로 둔다 — 틀(RdLayout) 밖.
//  · /partner · /admin 은 포털(이용자 헤더·바닥글 없음) — 맨주소는 안쪽 `*` 가 입구(로그인 또는 홈)로 보낸다.
//  · /prep · /bereaved 는 랜딩의 제1부 · 제2부 구간으로 내려간다(00-45 §2-6).
//  · 그 밖의 주소는 `/` 로 돌려보낸다.
export function RootApp() {
  useLayoutEffect(() => {
    document.body.classList.add('rd-body');
    return () => document.body.classList.remove('rd-body');
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/o/:slug" element={visitorRoutes.obituary} />
        <Route path="/m/:slug" element={visitorRoutes.memorial} />
        <Route path="/memorial-extend/:token" element={visitorRoutes.extend} />
        <Route path="/invite/:token" element={visitorRoutes.invite} />
        <Route path="/partner/*" element={<PartnerRoutes />} />
        <Route path="/admin/*" element={<AdminRoutes />} />
        <Route path="/prep" element={<Navigate to="/#part1-title" replace />} />
        <Route path="/bereaved" element={<Navigate to="/#part2-title" replace />} />
        <Route
          path="*"
          element={
            <AuthProvider>
              <RdLayout>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/ending-note" element={<EndingNotePage />} />
                  <Route path="/farewell-messages" element={<FarewellPage />} />
                  <Route path="/counseling" element={<CounselingPage />} />
                  <Route path="/care-guide" element={<GuidePage />} />
                  <Route path="/pickup" element={<PickupPage />} />
                  <Route path="/digital-estate" element={<DigitalPage />} />
                  <Route path="/obituary" element={<ObituaryPage />} />
                  <Route path="/facility" element={<FacilityPage />} />
                  <Route path="/facility/:id" element={<FacilityDetailPage />} />
                  {/* /memorial 은 ?slug= 가 있으면 관리, 없으면 만들기 */}
                  <Route path="/mypage" element={<MyHubPage />} />
                  <Route path="/my-obituaries-memorials" element={<MyListPage />} />
                  <Route path="/memorial" element={<MemorialPage />} />
                  <Route path="/my-guestbook" element={<MyGuestbookPage />} />
                  <Route path="/my-consultations" element={<MyConsultationsPage />} />
                  <Route path="/family-shared" element={<SharedPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </RdLayout>
            </AuthProvider>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
