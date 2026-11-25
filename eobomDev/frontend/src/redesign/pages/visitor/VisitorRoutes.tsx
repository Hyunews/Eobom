import React from 'react';
import { AuthProvider } from '../../auth/AuthProvider';
import { VisitorObituaryPage } from './VisitorObituaryPage';
import { VisitorMemorialPage } from './VisitorMemorialPage';
import { VisitorExtendPage } from './VisitorExtendPage';
import { VisitorInvitePage } from './VisitorInvitePage';
import './visitor.css';

// 조문객 화면 — 껍데기(헤더·메뉴·바닥글)가 없는 화면이라 RdLayout 밖에서 연다(RootApp이 네 주소를 각각 건다).
// 🔴 이미 나간 링크(카톡 공유 부고장 · 연장 메일 · 초대 링크)가 그대로 열려야 한다 — 주소 모양 고정:
// /o/:slug · /m/:slug · /memorial-extend/:token · /invite/:token (00-44 §9-5-3 10-9 표).
// 로그인이 필요한 곳(방명록 쓰기·내 글 삭제·초대 수락)이 있어 로그인 상태·창은 AuthProvider가 맡는다.

const frame = (page: React.ReactElement) => <AuthProvider>{page}</AuthProvider>;

export const visitorRoutes = {
  obituary: frame(<VisitorObituaryPage />),
  memorial: frame(<VisitorMemorialPage />),
  extend: frame(<VisitorExtendPage />),
  invite: frame(<VisitorInvitePage />),
};
