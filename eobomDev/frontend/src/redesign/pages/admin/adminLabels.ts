// 8단계 묶음 13 · 운영자 화면 미리보기 값. 정본: 00-37 §4.1 · 01-05 §14-9 · 02-03 §7.4 · 00-41 §5.3 · 판 6-15~6-25.
// 🔄 10-8: 미리보기가 지어낸 예시 행(이름·번호·건수)은 지웠다 — 화면은 서버 응답을 읽는다. 여기엔 타입 · 이름표 · 고르기 목록 · 날짜 글 도우미만 남는다.

export type Tone = 'state' | 'done' | 'faint' | 'danger';

/** 2026.10.23 */
export function ymd(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}
/** 2026.10.23 14:05 */
export function ymdHm(iso: string): string {
  const d = new Date(iso);
  return `${ymd(iso)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
/** 10월 23일 */
export function monthDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 목록 쪽당 건수 — 지금 AdminPage·서버 기본값과 같다(20). 시설 격자만 따로(9, 01-05 §14-9) */
export const ADMIN_PAGE_SIZE = 20;

// ───────────── 심사 — 사업자 / 전문가 / 시설 연동 ─────────────
export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
export const REVIEW_LABEL: Record<ReviewStatus, string> = { PENDING: '심사 대기', APPROVED: '승인됨', REJECTED: '반려됨', SUSPENDED: '정지됨' };
/** 갈색 = 처리할 차례 · 완료 = 승인됨 · 🔴 위험 = 운영자·심사가 막은 상태(반려됨 · 정지됨) — 00-37 §4.1 상태 색 */
export const REVIEW_TONE: Record<ReviewStatus, Tone> = { PENDING: 'state', APPROVED: 'done', REJECTED: 'danger', SUSPENDED: 'danger' };
export const REVIEW_FILTER = [
  { value: '', label: '전체 상태' },
  { value: 'PENDING', label: '심사 대기' },
  { value: 'APPROVED', label: '승인됨' },
  { value: 'REJECTED', label: '반려됨' },
  { value: 'SUSPENDED', label: '정지됨' },
];

export interface PartnerRow {
  id: string;
  companyName: string;
  bizRegNo: string;
  ownerName: string;
  contactName: string;
  contactPhone: string;
  email: string;
  status: ReviewStatus;
  rejectReason: string | null;
  suspendReason: string | null;
  createdAt: string;
}

export const EXPERT_CATEGORY_LABEL: Record<string, string> = {
  LAWYER: '변호사',
  JUDICIAL_SCRIVENER: '상속 법무사',
  TAX_ACCOUNTANT: '세무사',
  ADMINISTRATIVE_SCRIVENER: '행정사',
  FUNERAL_DIRECTOR: '장례지도사',
};
export interface ExpertRow {
  id: string;
  name: string;
  category: keyof typeof EXPERT_CATEGORY_LABEL;
  licenseNo: string;
  licenseOrg: string | null;
  contactPhone: string;
  officeAddress: string | null;
  bio: string | null;
  email: string;
  status: ReviewStatus;
  isPublished: boolean;
  rejectReason: string | null;
  suspendReason: string | null;
  createdAt: string;
}

export type ClaimStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export interface ClaimRow {
  id: string;
  facilityName: string;
  region: string;
  partnerName: string;
  note: string | null;
  status: ClaimStatus;
  createdAt: string;
}
export const CLAIM_LABEL: Record<ClaimStatus, string> = { PENDING: '심사 대기', APPROVED: '승인됨', REJECTED: '반려됨' };
export const CLAIM_TONE: Record<ClaimStatus, Tone> = { PENDING: 'state', APPROVED: 'done', REJECTED: 'danger' };
export const CLAIM_FILTER = [
  { value: '', label: '전체 상태' },
  { value: 'PENDING', label: '심사 대기' },
  { value: 'APPROVED', label: '승인됨' },
  { value: 'REJECTED', label: '반려됨' },
];

// ───────────── 전체 시설 — 소개 글 숨김 ─────────────
export const INTRO_HIDE_LABEL: Record<string, string> = {
  EXTERNAL_CONTACT: '이어봄 밖 연락 유도',
  PRICE: '가격 글',
  DEFAMATION: '다른 업체 비방·욕설',
};
export interface FacilityAdminRow {
  id: string;
  name: string;
  type: string;
  location: string;
  linked: boolean;
  partnerName: string | null;
  religion: string;
  capacity: string;
  amenities: string[];
  intro: string | null;
  introHidden: { at: string; reason: keyof typeof INTRO_HIDE_LABEL; note: string | null } | null;
}

// ───────────── 업체 문의 ─────────────
export type LeadStatus = 'REQUESTED' | 'NOTIFIED' | 'RESPONDED' | 'CONVERTED' | 'LOST' | 'INVALID';
export const LEAD_LABEL: Record<LeadStatus, string> = { REQUESTED: '접수', NOTIFIED: '전달됨', RESPONDED: '응답완료', CONVERTED: '성사', LOST: '무산', INVALID: '무효 처리' };
/** 접수 · 전달됨 · 응답완료 = 갈색(처리할 차례) · 성사 = 완료 · 무산 · 무효 처리 = 보조 — 01-05 §14-4 */
export const LEAD_TONE: Record<LeadStatus, Tone> = { REQUESTED: 'state', NOTIFIED: 'state', RESPONDED: 'state', CONVERTED: 'done', LOST: 'faint', INVALID: 'faint' };
export const LEAD_FILTER = [{ value: '', label: '전체 상태' }, ...(Object.keys(LEAD_LABEL) as LeadStatus[]).map((v) => ({ value: v, label: LEAD_LABEL[v] }))];
export const LEAD_TYPE_LABEL: Record<string, string> = { QUOTE: '업체 상담', CONSULT: '상담신청', CALL: '전화클릭' };
export const LOST_REASON_LABEL: Record<string, string> = {
  CONDITION: '조건(가격, 수용인원 등)이 맞지 않음',
  NO_CONTACT: '신청자와 연락이 닿지 않음',
  PLAN_CHANGED: '신청자의 계획 변경',
  OTHER: '기타',
};
export interface LeadAdminRow {
  id: string;
  leadNo: string;
  type: keyof typeof LEAD_TYPE_LABEL;
  status: LeadStatus;
  facilityName: string;
  partnerName: string | null;
  applicantName: string;
  applicantPhone: string;
  message: string | null;
  lostReason: keyof typeof LOST_REASON_LABEL | null;
  lostNote: string | null;
  billable: boolean;
  createdAt: string;
}

// ───────────── 상담 신청(조회만) ─────────────
export const CONSULT_STATUS_LABEL: Record<string, string> = { REQUESTED: '접수', ACCEPTED: '수락됨', COMPLETED: '상담 완료', CANCELLED: '취소됨', INVALID: '무효 처리' };
export const CONSULT_STATUS_TONE: Record<string, Tone> = { REQUESTED: 'state', ACCEPTED: 'state', COMPLETED: 'done', CANCELLED: 'faint', INVALID: 'faint' };
export const CONSULT_FILTER = [{ value: '', label: '전체 상태' }, ...Object.entries(CONSULT_STATUS_LABEL).map(([value, label]) => ({ value, label }))];
/** 경로 = 한글(2026-10-19 개발자, 02-03 §7.3-1) — 알림톡 · 전화 · 화상 · 방문 */
export const CONSULT_CHANNEL_LABEL: Record<string, string> = { ALIMTALK: '알림톡', PHONE: '전화', VIDEO: '화상', VISIT: '방문' };
export interface ConsultAdminRow {
  id: string;
  consultNo: string;
  status: keyof typeof CONSULT_STATUS_LABEL;
  applicantName: string | null;
  applicantPhone: string;
  channel: keyof typeof CONSULT_CHANNEL_LABEL;
  /** 구분 — 생전 상담 · 사후 상담 */
  kind: '생전 상담' | '사후 상담';
  expertName: string;
  expertCategory: keyof typeof EXPERT_CATEGORY_LABEL;
  content: string;
  createdAt: string;
}

// ───────────── 회원 ─────────────
export const VISIBILITY_LABEL: Record<string, string> = { LINK_ONLY: '링크로만 공개', PRIVATE: '비공개' };
export interface MemberRow {
  id: string;
  name: string;
  email: string | null;
  role: 'USER' | 'EXPERT' | 'ADMIN';
  createdAt: string;
  guestbookCount: number;
  memorials: { id: string; deceasedName: string; visibility: keyof typeof VISIBILITY_LABEL }[];
  obituaries: { id: string; deceasedName: string }[];
  suspendedAt: string | null;
  /** 운영자 메모 — 운영자 화면에만 보인다(회원에게는 고정 문구만) */
  suspendReason: string | null;
  /** 탈퇴 유예 중이면 파기 예정 시각 */
  deletionScheduledAt: string | null;
}

// ───────────── 추모관 · 부고장 ─────────────
export interface MemorialAdminRow {
  id: string;
  deceasedName: string;
  ownerName: string;
  visibility: keyof typeof VISIBILITY_LABEL;
  /** 운영자가 내린 시각 · 사유 */
  hidden: { at: string; reason: string } | null;
  createdAt: string;
  guestbook: { id: string; author: string; text: string; hidden: boolean }[];
}
export type ObitStatus = 'ACTIVE' | 'CLOSED' | 'AUTO_CLOSED';
export const OBIT_LABEL: Record<ObitStatus, string> = { ACTIVE: '활성', CLOSED: '종료', AUTO_CLOSED: '자동 종료' };
/** 활성 = 완료 · 종료 · 자동 종료 = 보조(누가 닫았는지는 서버가 저장하지 않아 가르지 않는다) */
export const OBIT_TONE: Record<ObitStatus, Tone> = { ACTIVE: 'done', CLOSED: 'faint', AUTO_CLOSED: 'faint' };
export interface ObituaryAdminRow {
  id: string;
  deceasedName: string;
  ownerName: string;
  status: ObitStatus;
  funeralDate: string;
  createdAt: string;
}

// ───────────── 사망 확인 ─────────────
export const DV_METHOD_LABEL: Record<string, string> = { FUNERAL_HALL: '장례식장 전화 확인', OTHER: '기타(최고 관리자만)' };
export const DV_REJECT_LABEL: Record<string, string> = {
  HALL_NOT_FOUND: '장례식장에서 확인되지 않음',
  NAME_MISMATCH: '고인 성함 불일치',
  UNREACHABLE: '연락 닿지 않음',
  OTHER: '기타',
};
export interface DeathVerificationRow {
  id: string;
  deceasedName: string;
  memberName: string;
  requestedAt: string;
  dueAt: string;
  targetAt: string;
  funeralHallName: string | null;
  funeralHallPhone: string | null;
  requesterName: string;
  requesterRelation: string;
  /** 목록 응답엔 없다 — 건을 고르면 상세 응답(GET /admin/death-verifications/:id)에서 받는다 */
  requesterPhone: string | null;
}
export type DvDeadline = 'over-due' | 'over-target' | 'ok';
export function dvDeadline(r: DeathVerificationRow, now = Date.now()): DvDeadline {
  if (new Date(r.dueAt).getTime() < now) return 'over-due';
  if (new Date(r.targetAt).getTime() < now) return 'over-target';
  return 'ok';
}
export function remaining(iso: string, now = Date.now()): string {
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const d = Math.floor(abs / 86_400_000);
  const h = Math.floor((abs % 86_400_000) / 3_600_000);
  const t = d > 0 ? `${d}일 ${h}시간` : `${h}시간`;
  return diff >= 0 ? `${t} 남음` : `${t} 지남`;
}

// ───────────── 유족메시지 파기 ─────────────
export type PurgeKind = 'V' | 'R' | 'L' | 'I';
export const PURGE_KIND_LABEL: Record<PurgeKind, string> = { V: '삭제된 음성', R: '밀려난 음성', L: '편지 통째', I: '유언장 사진' };
export const PURGE_KIND_TIP: Record<PurgeKind, string> = {
  V: '편지는 그대로 두고 음성 파일만 지운 것 — 삭제 뒤 30일이 지난 음성입니다.',
  R: '삭제 유예 중 새 음성이 들어와 옮겨진 이전 음성 — 30일이 지난 것입니다.',
  L: '본인이 편지를 통째로 지운 것 — 삭제 뒤 30일이 지난 편지입니다.',
  I: '본인이 지운 유언장 사진 묶음 — 삭제 뒤 30일이 지난 것입니다.',
};
export interface PurgeItem {
  key: string;
  kind: PurgeKind;
  /** 대상은 짧은 번호만 — 편지 제목·회원 이름은 넣지 않는다(06-05 §5.6-8-1-1) */
  target: string;
  deletedAt: string;
}
export interface ArchiveTodo {
  id: string;
  fileKey: string;
  bucket: string;
  step1At: string;
}
export interface PurgeLog {
  id: string;
  at: string;
  by: string;
  counts: Partial<Record<PurgeKind | 'unknown', number>>;
}
export const daysSince = (iso: string, now = Date.now()) => Math.floor((now - new Date(iso).getTime()) / 86_400_000);

// ───────────── 요율 등록(값은 예시) ─────────────
export const RATE_BASIS_LABEL: Record<string, string> = {
  PER_CONVERSION: '성사 건당 (예시 이름)',
  PER_LEAD: '문의 건당 (예시 이름)',
  MONTHLY_FLAT: '월 정액 (예시 이름)',
};
export interface RateRow {
  id: string;
  basis: keyof typeof RATE_BASIS_LABEL;
  amount: number | null;
  rate: number | null;
  partnerName: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  memo: string | null;
}

// ───────────── 감사로그 · 운영자 계정 ─────────────
export interface AuditRow {
  id: string;
  createdAt: string;
  adminName: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string | null;
  result: 'SUCCESS' | 'FAIL';
  ip: string | null;
  requestId: string | null;
}
export const AUDIT_ACTIONS = [
  'LOGIN', 'LOGIN_FAIL', 'LOCKED', 'LIST', 'VIEW', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'SUSPEND', 'UNSUSPEND',
  'WITHDRAW', 'HIDE', 'UNHIDE', 'CLOSE', 'PURGE', 'MEMORIALIZE', 'CONFIRM_BILLABLE', 'INVALIDATE',
];
export interface AdminAccountRow {
  id: string;
  name: string;
  email: string;
  role: 'SUPERADMIN' | 'OPERATOR';
  createdAt: string;
}
