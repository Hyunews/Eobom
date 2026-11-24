import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../../auth/AuthProvider';
import { VisitorObituaryPage } from './VisitorObituaryPage';
import { VisitorMemorialPage } from './VisitorMemorialPage';
import { VisitorExtendPage } from './VisitorExtendPage';
import { VisitorInvitePage } from './VisitorInvitePage';
import { HOME_HREF } from './visitorParts';
import './visitor.css';

// 조문객 화면 주소 모음. 🔴 껍데기(헤더·메뉴·바닥글)가 없는 화면이라 PreviewApp의 RdLayout 밖에서 연다.
// 🔴 이미 나간 링크(카톡 공유 부고장 · 연장 메일 · 초대 링크)가 10-9 뒤에도 그대로 열려야 한다 — 주소 모양을
// /o/:slug · /m/:slug · /memorial-extend/:token · /invite/:token 그대로 두고 앞에 /preview/visitor 만 붙였다(00-44 §9-5-3 10-9 표).
// 10-9는 이 앞머리만 걷으면 된다(visitorParts.tsx의 PREVIEW).
// 로그인이 필요한 곳(방명록 쓰기·내 글 삭제·초대 수락)이 있어 로그인 상태·창은 AuthProvider가 맡는다.

export function VisitorRoutes() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="o/:slug" element={<VisitorObituaryPage />} />
        <Route path="m/:slug" element={<VisitorMemorialPage />} />
        <Route path="memorial-extend/:token" element={<VisitorExtendPage />} />
        <Route path="invite/:token" element={<VisitorInvitePage />} />
        <Route path="*" element={<Navigate to={HOME_HREF} replace />} />
      </Routes>
    </AuthProvider>
  );
}
