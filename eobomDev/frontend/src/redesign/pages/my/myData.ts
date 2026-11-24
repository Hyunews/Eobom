import type { RdBadgeKind } from '../../parts/RdButtons';

// 마이페이지·추모관 화면이 같이 쓰는 모양·규칙 함수(10-5). 값은 모두 서버 응답에서 온다.
// 규칙(상태 판정 · 날짜 줄 · 버튼 조건)은 00-36 §4.8-1·§4.8-3과 지금 코드(MyObituaryListPage · MemorialPage)의 판정을 그대로 옮긴 것이다 — 10-9에서 옛 쪽을 지운다.

// ───── 미리보기 주소 ─────
export const PV = {
  hub: '/preview/mypage',
  // 🔄 10-28 · 가족 지정 창이 바로 열리는 주소 — 엔딩노트·보관함의 [가족 지정하기]·[가족 추가]가 간다(허브가 ?dialog=family를 읽어 연다)
  family: '/preview/mypage?dialog=family',
  list: '/preview/my-obituaries-memorials',
  memorial: '/preview/memorial',
  guestbook: '/preview/my-guestbook',
  consult: '/preview/my-consultations',
  obituary: '/preview/obituary',
  endingNote: '/preview/ending-note',
  farewell: '/preview/farewell-messages',
  digital: '/preview/digital-estate',
  counseling: '/preview/counseling',
  // 묶음 8
  familyShared: '/preview/family-shared',
  login: '/preview/login',
} as const;

export const memorialManageUrl = (slug: string) => `${PV.memorial}?slug=${slug}`;

// ───── 부고장 ─────
export interface MyObit {
  id: string;
  slug: string;
  deceasedName: string;
  deceasedDeathDate: string | null;
  funeralHall: string | null;
  mourningRoom: string | null;
  funeralAt: string | null;
  createdAt: string;
  isClosed: boolean;
}

// ───── 추모관 ─────
// GET /api/me/memorials 응답의 모양 — 방명록 수·헌화 수(guestbookCount · tributeCount)는 이번 묶음에서 더한 칸이다.
export interface MyMemorial {
  id: string;
  slug: string;
  deceasedName: string;
  deceasedDeathDate: string | null;
  epitaph: string | null;
  visibility: 'LINK' | 'PRIVATE';
  createdAt: string;
  closedAt: string | null;
  hiddenAt: string | null;
  expiresAt: string | null;
  frozenAt: string | null;
  purgeAt: string | null;
  canExtend: boolean; // 서버 판정(00-20 §8.1-4 ②-가) — 화면은 이것만 본다
  guestbookCount: number;
  tributeCount: number;
}

export type MemorialState = 'running' | 'frozen' | 'closed' | 'hidden';

/** 지금 코드(MyObituaryListPage)의 판정과 같은 우선순위 — 운영자 내림 > 닫음 > 동결 > 운영중 */
export const memorialState = (m: MyMemorial): MemorialState => (m.hiddenAt ? 'hidden' : m.closedAt ? 'closed' : m.frozenAt ? 'frozen' : 'running');

export const MEMORIAL_STATE_LABEL: Record<MemorialState, string> = {
  running: '운영중',
  frozen: '열람만 가능',
  closed: '종료됨',
  hidden: '운영자가 비공개 처리함',
};

// 딱지 색(00-44 §6-4): 운영중 = 완료색 · 종료됨 = 회색 · 열람만 가능 = 갈색 · 운영자가 비공개 처리함 = 위험색
export const MEMORIAL_STATE_BADGE: Record<MemorialState, RdBadgeKind> = {
  running: 'done',
  frozen: 'draft',
  closed: 'state',
  hidden: 'danger',
};

export const VISIBILITY_LABEL: Record<string, string> = { PRIVATE: '비공개', LINK: '링크로만 공개' };

/** 00-36 §4.8-3 날짜 줄 표 — 운영중 = 보존 기간 종료일 · 열람만 가능·종료됨 = 삭제 예정일 · 운영자 비공개 = 줄 없음 */
export function memorialDateLine(m: MyMemorial): { label: string; value: string } | null {
  const s = memorialState(m);
  if (s === 'running' && m.expiresAt) return { label: '보존 기간 종료일', value: m.expiresAt };
  if ((s === 'frozen' || s === 'closed') && m.purgeAt) return { label: '삭제 예정일', value: m.purgeAt };
  return null;
}

/** 00-36 §4.8-3 버튼 조건. 운영자 비공개에서 [수정]을 숨기는 것은 2026-10-16 개발자 결정(묶음 2 점검 ①) */
export function memorialButtons(m: MyMemorial) {
  const s = memorialState(m);
  const open = s === 'running' || s === 'frozen';
  return {
    // 공개 화면이 열리는 때만 — 공개 범위 LINK이고 종료됨·운영자 비공개가 아닐 때
    openCopy: open && m.visibility === 'LINK',
    edit: open,
    extend: open && m.canExtend,
    remove: s !== 'closed',
  };
}

// ───── 헌화·방명록을 남긴 추모관 (GET /api/me/visited-memorials 응답 모양) ─────
export interface VisitedMemorial {
  slug: string;
  deceasedName: string;
  tributed: boolean;
  wrote: boolean;
  lastAt: string;
}

export const visitedKind = (v: VisitedMemorial): string => (v.tributed && v.wrote ? '헌화 · 방명록' : v.wrote ? '방명록' : '헌화');

// ───── 내 상담 내역 ─────
// 아래 라벨 표는 지금 MyConsultationsPage.tsx가 내보내지 않는 것을 복사해 둔 것이다(10-9에서 옛 쪽을 지운다).
export type StatusGroup = 'RECEIVED' | 'IN_PROGRESS' | 'DONE' | 'CLOSED';

export const CONSULT_STATUS_LABEL: Record<StatusGroup, string> = {
  RECEIVED: '접수됨',
  IN_PROGRESS: '진행 중',
  DONE: '완료',
  CLOSED: '종료',
};

export const CONSULT_STATUS_BADGE: Record<StatusGroup, RdBadgeKind> = {
  RECEIVED: 'state',
  IN_PROGRESS: 'draft',
  DONE: 'done',
  CLOSED: 'faint', // 끝난 상태는 회색 딱지(00-44 §6-4)
};

export const LEAD_TYPE_LABEL: Record<string, string> = { QUOTE: '견적 문의', CONSULT: '상담 문의' };
export const CHANNEL_LABEL: Record<string, string> = { ALIMTALK: '알림톡', PHONE: '전화', VIDEO: '화상', VISIT: '방문' };
export const CATEGORY_LABEL: Record<string, string> = {
  LAWYER: '상속 변호사',
  JUDICIAL_SCRIVENER: '상속 법무사',
  TAX_ACCOUNTANT: '상속세 세무사',
  ADMINISTRATIVE_SCRIVENER: '행정사',
  FUNERAL_DIRECTOR: '장례 지도사',
};

export interface ConsultItem {
  key: string;
  no: string;
  title: string;
  how: string; // "생전 상담 · 전화" 꼴
  summary: string;
  statusGroup: StatusGroup;
  consentAt: string | null;
  createdAt: string;
}

// ───── 날짜 ─────
// 목록 줄 날짜는 "2026-10-02" 꼴(시안) — 서버가 주는 ISO도 formatKstDate가 같은 꼴로 바꾼다. 상담 줄 둘째 줄만 "10월 13일".
export const monthDay = (iso: string): string => {
  const [, m, d] = iso.split('-');
  return `${Number(m)}월 ${Number(d)}일`;
};
