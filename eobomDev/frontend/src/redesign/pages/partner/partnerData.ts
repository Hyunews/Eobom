// 8단계 묶음 10 · 파트너 장사시설 미리보기 값. 정본: 01-05 §14 · 판 6-1~6-9.
// 🔄 10-7: 미리보기가 지어낸 예시 값(시설·문의·상담·이름)은 지웠다 — 화면은 서버 응답을 읽는다. 여기엔 이름표·고르기 목록·규칙만 남는다.

export const PV_PARTNER = {
  login: '/preview/partner/login',
  home: '/preview/partner/home',
  inquiries: '/preview/partner/inquiries',
  facility: '/preview/partner/facility',
  link: '/preview/partner/link',
  account: '/preview/partner/account',
  settlement: '/preview/partner/settlement',
  // 묶음 11 · 전문가 — 같은 틀, 메뉴만 다르다
  expertHome: '/preview/partner/expert/home',
  expertConsults: '/preview/partner/expert/consults',
  expertProfile: '/preview/partner/expert/profile',
  expertAds: '/preview/partner/expert/ads',
  site: '/preview',
} as const;

// ───── 메뉴 (01-05 §14-1) ─────
export interface PartnerMenuItem {
  key: string;
  label: string;
  to: string;
  /** 응답 전 문의 수 같은 갈색 숫자 */
  badge?: number;
  /** 결정 대기 — 자물쇠 그림 + 보조 글색 */
  locked?: boolean;
}

/** 장사시설 사업자 메뉴. 🔴 제휴 혜택 안내·유품 정리 업체 유형은 넣지 않는다(01-01 §3.3 · 03-03 §8 결정 대기). 전문가 메뉴는 묶음 11. */
export const facilityMenu = (waitingInquiries: number): PartnerMenuItem[] => [
  { key: 'home', label: '홈', to: PV_PARTNER.home },
  { key: 'inquiries', label: '받은 문의', to: PV_PARTNER.inquiries, badge: waitingInquiries },
  { key: 'facility', label: '내 시설', to: PV_PARTNER.facility },
  { key: 'link', label: '시설 연동', to: PV_PARTNER.link },
  { key: 'account', label: '계정 정보', to: PV_PARTNER.account },
  { key: 'settlement', label: '정산', to: PV_PARTNER.settlement, locked: true },
];

// ───── 전문가 (02-03 §7.3-1) ─────
/** 전문가 메뉴. 위 이름 = 성명, 그림 = 저울. 유료 상담·광고는 결정 대기라 자물쇠 + 보조 글색 */
export const expertMenu = (waitingConsults: number): PartnerMenuItem[] => [
  { key: 'home', label: '홈', to: PV_PARTNER.expertHome },
  { key: 'consults', label: '받은 상담', to: PV_PARTNER.expertConsults, badge: waitingConsults },
  { key: 'profile', label: '내 프로필', to: PV_PARTNER.expertProfile },
  { key: 'ads', label: '유료 상담·광고', to: PV_PARTNER.expertAds, locked: true },
];

/** 상담 신청 상태 — 글자 하나로(02-03 §7.3-1): 접수 · 수락됨 · 상담 완료 · 취소됨 · 무효 처리. 코드 값은 지금과 같다 */
export type ConsultStatus = 'REQUESTED' | 'ACCEPTED' | 'COMPLETED' | 'CANCELLED' | 'INVALID';
export type ConsultChannel = 'ALIMTALK' | 'PHONE' | 'VIDEO' | 'VISIT';
export const CONSULT_STATUS_LABEL: Record<ConsultStatus, string> = {
  REQUESTED: '접수',
  ACCEPTED: '수락됨',
  COMPLETED: '상담 완료',
  CANCELLED: '취소됨',
  INVALID: '무효 처리',
};
/** 상태 색(00-44 §6-4): 접수·수락됨 = 갈색 · 상담 완료 = 완료 · 취소됨·무효 처리 = 보조 */
export const CONSULT_STATUS_TONE: Record<ConsultStatus, StatusTone> = {
  REQUESTED: 'state',
  ACCEPTED: 'state',
  COMPLETED: 'done',
  CANCELLED: 'faint',
  INVALID: 'faint',
};
/** 경로 = 한글 (MyConsultationsPage.tsx의 이름) */
export const CONSULT_CHANNEL_LABEL: Record<ConsultChannel, string> = { ALIMTALK: '알림톡', PHONE: '전화', VIDEO: '화상', VISIT: '방문' };
export const CONSULT_CONTEXT_LABEL = { PRE_DEATH: '생전 상담', POST_DEATH: '사후 상담' } as const;
export const CONSULT_FILTER: { value: '' | ConsultStatus; label: string }[] = [
  { value: '', label: '전체 상태' },
  ...(Object.keys(CONSULT_STATUS_LABEL) as ConsultStatus[]).map((value) => ({ value, label: CONSULT_STATUS_LABEL[value] })),
];

export interface ConsultItem {
  /** 상태 변경 API가 쓰는 값(신청 번호가 아니다) */
  id: string;
  requestNo: string;
  status: ConsultStatus;
  applicantName: string;
  applicantPhone: string;
  channel: ConsultChannel;
  context: keyof typeof CONSULT_CONTEXT_LABEL;
  content: string;
}
export type ExpertStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export const EXPERT_STATUS_LABEL: Record<ExpertStatus, string> = { PENDING: '심사 대기', APPROVED: '승인됨', REJECTED: '반려됨' };
export const EXPERT_STATUS_BADGE: Record<ExpertStatus, 'faint' | 'done' | 'danger'> = { PENDING: 'faint', APPROVED: 'done', REJECTED: 'danger' };

// ───── 받은 문의 (01-05 §14-4 · §4.3) ─────
export type LeadStatus = 'REQUESTED' | 'NOTIFIED' | 'RESPONDED' | 'CONVERTED' | 'LOST' | 'INVALID';
export type LeadType = 'QUOTE' | 'CONSULT' | 'CALL';
/** 상태 색(00-44 §6-4): 접수·전달됨·응답완료 = 갈색(처리할 차례) · 성사 = 완료 · 무산·무효 처리 = 보조 */
export type StatusTone = 'state' | 'done' | 'faint';

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  REQUESTED: '접수',
  NOTIFIED: '전달됨',
  RESPONDED: '응답완료',
  CONVERTED: '성사',
  LOST: '무산',
  INVALID: '무효 처리',
};
export const LEAD_STATUS_TONE: Record<LeadStatus, StatusTone> = {
  REQUESTED: 'state',
  NOTIFIED: 'state',
  RESPONDED: 'state',
  CONVERTED: 'done',
  LOST: 'faint',
  INVALID: 'faint',
};
export const LEAD_TYPE_LABEL: Record<LeadType, string> = { QUOTE: '업체 상담', CONSULT: '상담신청', CALL: '전화클릭' };

/** 목록 위 상태 고르기 — 맨 위 "전체 상태" (코드 값은 지금 코드와 같다) */
export const LEAD_FILTER: { value: '' | LeadStatus; label: string }[] = [
  { value: '', label: '전체 상태' },
  { value: 'REQUESTED', label: '접수' },
  { value: 'NOTIFIED', label: '전달됨' },
  { value: 'RESPONDED', label: '응답완료' },
  { value: 'CONVERTED', label: '성사' },
  { value: 'LOST', label: '무산' },
  { value: 'INVALID', label: '무효 처리' },
];

export interface LeadItem {
  leadNo: string;
  type: LeadType;
  status: LeadStatus;
  facilityName: string;
  applicantName: string;
  applicantPhone: string;
  message?: string;
}

/** 무산 사유 4개 — 이 순서·이 글자(01-05 §4.3). ④ 기타만 글 칸이 열리고 이때 글은 필수. 🔴 허수·장난은 넣지 않는다(INVALID는 운영자만). */
export const LOST_REASONS: { value: 'CONDITION' | 'NO_CONTACT' | 'PLAN_CHANGED' | 'OTHER'; label: string }[] = [
  { value: 'CONDITION', label: '조건(가격, 수용인원 등)이 맞지 않음' },
  { value: 'NO_CONTACT', label: '신청자와 연락이 닿지 않음' },
  { value: 'PLAN_CHANGED', label: '신청자의 계획 변경' },
  { value: 'OTHER', label: '기타(직접 입력)' },
];

// ───── 내 시설 (01-05 §14-5) ─────
export const RELIGIONS = ['종교 없음', '불교', '개신교', '천주교', '원불교', '기타'];
export const AMENITIES = ['식당', '매점', '주차장', '유족대기실', '장애인편의시설'];
/** 숨김 사유 이름(운영자가 고른 코드 → 사업자 화면의 "숨긴 사유: …" 한 줄) */
export const INTRO_HIDE_LABEL: Record<string, string> = {
  EXTERNAL_CONTACT: '이어봄 밖 연락 유도',
  PRICE: '가격 글',
  DEFAMATION: '다른 업체 비방·욕설',
};

export interface MyFacility {
  id: string;
  /** 지역 윗글 */
  region: string;
  name: string;
  kind: string;
  address: string;
  phone: string;
  /** 운영주체(공설/사설) — 서버 tags에서 읽는다 */
  owner: string;
  intro: string;
  religion: string;
  capacity: string;
  amenities: string[];
  /** 운영자가 숨겼으면 사유 코드 */
  hiddenReason?: string;
}

// ───── 시설 연동 (01-05 §14-6) ─────
export type ClaimStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export const CLAIM_LABEL: Record<ClaimStatus, string> = { PENDING: '심사 대기', APPROVED: '승인됨', REJECTED: '반려됨' };
/** 상태 색: 심사 대기 = 보조 · 승인됨 = 완료 · 반려됨 = 위험 */
export const CLAIM_TONE: Record<ClaimStatus, 'faint' | 'done' | 'danger'> = { PENDING: 'faint', APPROVED: 'done', REJECTED: 'danger' };
// ───── 입구 (01-05 §14-2) ─────
export const EXPERT_CATEGORIES = [
  { value: 'LAWYER', label: '상속 전문 변호사' },
  { value: 'JUDICIAL_SCRIVENER', label: '상속 법무사' },
  { value: 'TAX_ACCOUNTANT', label: '상속세 전문 세무사' },
  { value: 'ADMINISTRATIVE_SCRIVENER', label: '행정사' },
  { value: 'FUNERAL_DIRECTOR', label: '장례·장지 지도사' },
];

/** 이어봄 밖으로 이끄는 소개 글을 저장 때 막는 규칙(01-05 §14-5) — 서버(backend/src/utils/facilityIntro.ts)와 같은 글. 미리보기가 같은 규칙으로 칸 오류를 보여준다. */
const PHONE_PATTERNS = [/(?:\+?82[-.\s]?)?\(?0\d{1,2}\)?[-.\s]*\d{3,4}[-.\s]*\d{4}/, /\b1[5-9]\d{2}[-.\s]?\d{4}\b/];
const LINK_PATTERN = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|co\.kr|net|org|kr|io|me|biz|info|kakao)\b)/i;
const KAKAO_PATTERN = /카톡|카카오|오픈\s*채팅|kakao/i;
export function blockedIntroMessage(text: string): string | null {
  if (PHONE_PATTERNS.some((re) => re.test(text))) return '소개 글에는 전화번호를 쓸 수 없습니다.';
  if (LINK_PATTERN.test(text)) return '소개 글에는 홈페이지 주소를 쓸 수 없습니다.';
  if (KAKAO_PATTERN.test(text)) return '소개 글에는 카카오톡·오픈채팅 안내를 쓸 수 없습니다.';
  return null;
}
export const INTRO_MAX = 1000;
