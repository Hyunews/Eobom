import { RELATIONSHIP_LABEL } from '../../../components/endingNote/constants';

// 10-6 · 내 정보 나머지 화면(창 5개 · 나에게 공유된 것)이 같이 쓰는 모양·규칙 함수. 값은 모두 서버 응답에서 온다.
// 규칙(가족 지정 상태 글 · 조사 · 지정 문구)은 지금 코드(MyPageFamilyDesignation · FamilySharedPage)의 판정을 그대로 옮긴 것이다 —
// 두 파일이 내보내지 않아 새 쪽에 두고, 10-9에서 옛 쪽을 지운다. 관계 이름표는 지금 코드의 RELATIONSHIP_LABEL을 가져다 쓴다.

export { RELATIONSHIP_LABEL };

/** 로그인 창 미리보기(`/preview/login`)가 응답 시간을 흉내 내는 짧은 지연 — 10-9에서 그 미리보기와 함께 지운다 */
export const FAKE_MS = 700;

// ───── 내 정보(4-2) ─────
export const CONTACT_TIME_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: '선택 안 함' },
  { value: 'ANYTIME', label: '언제나 괜찮음' },
  { value: 'MORNING', label: '오전' },
  { value: 'AFTERNOON', label: '오후' },
  { value: 'EVENING', label: '저녁' },
];

export interface ProfileData {
  name: string;
  email: string | null;
  contactPhone: string | null; // 마스킹된 값
  addressZonecode: string | null;
  addressRoad: string | null;
  addressDetail: string | null; // 마스킹된 값
  contactTimePref: string | null;
}

// ───── 가족 지정(4-3) ─────
export const FAMILY_RELATIONS: { value: string; label: string }[] = [
  { value: 'SPOUSE', label: '배우자' },
  { value: 'CHILD', label: '자녀' },
  { value: 'PARENT', label: '부모' },
  { value: 'SIBLING', label: '형제자매' },
  { value: 'OTHER', label: '기타' },
];

export const FAMILY_SCOPES: { value: string; label: string; hint: string }[] = [
  { value: 'VIEWER', label: '연락 대상', hint: '사망 통지 수신 · 추모관 접근' },
  { value: 'PRIMARY', label: '대표 지정인', hint: '엔딩노트 전달 · 정산 실행 요청' },
];
const SCOPE_LABEL: Record<string, string> = Object.fromEntries(FAMILY_SCOPES.map((o) => [o.value, o.label]));
export const scopeLabel = (v: string) => SCOPE_LABEL[v] || v;

export interface FamilyItem {
  id: string;
  name: string;
  phone: string; // 마스킹된 값
  email: string | null;
  relationship: string;
  relationshipEtc: string | null;
  scope: string;
  priority: number;
  status: string;
  tokenExpiresAt: string | null;
  declinedAt: string | null;
  acceptedAt: string | null;
}

export const FAMILY_MAX = 10;

/** 지금 코드(MyPageFamilyDesignation.statusLabel)와 같은 판정 — ✅ 이모지만 완료색 표시로 바꿨다(화면에서 따로 그린다) */
export const familyStatusText = (item: FamilyItem): string => {
  if (item.status === 'ACCEPTED') return '수락 완료';
  if (item.status === 'DECLINED') {
    return item.acceptedAt ? '지금은 보지 않으십니다 · 다시 알리기 가능' : '거절됨 · 다시 알리기 가능';
  }
  if (item.status === 'PENDING') {
    const expired = item.tokenExpiresAt && new Date(item.tokenExpiresAt).getTime() < Date.now();
    return expired ? '링크 만료 · 다시 알리기 필요' : '알림 발송됨 · 수락 대기 중';
  }
  return '아직 알리지 않음';
};

export const familyRelationText = (relationship: string, etc: string | null) =>
  `${RELATIONSHIP_LABEL[relationship] || relationship}${relationship === 'OTHER' && etc ? `(${etc})` : ''}`;

// ───── 계정 연동(4-4) ─────
export const PROVIDERS = ['KAKAO', 'NAVER', 'GOOGLE'] as const;
export const PROVIDER_DOT: Record<string, string> = { KAKAO: '#FEE500', NAVER: '#03C75A', GOOGLE: '#4285F4' };

/** 소셜 계정 연동을 마치고 돌아온 결과 — AuthProvider가 돌아온 주소(`/#mypage?linkSuccess=…`)를 읽어 담아 두고, 허브가 계정 연동 창을 다시 연다 */
export const LINK_RESULT_KEY = 'rd-link-result';
export interface LinkResult {
  ok: boolean;
  text: string;
}
// 지금 App.tsx의 표와 같다
export const LINK_ERROR_MESSAGES: Record<string, string> = {
  auth_failed: '소셜 인증에 실패했습니다. 다시 시도해주세요.',
  already_own: '이미 연동되어 있는 계정이에요.',
  already_linked_elsewhere: '이미 다른 계정에 연동된 소셜 계정이에요.',
  server_error: '서버 오류로 연동에 실패했습니다. 잠시 후 다시 시도해주세요.',
};
export const LINK_ERROR_FALLBACK = '연동에 실패했습니다.';

// ───── 회원 탈퇴(4-10~12) ─────
export interface WithdrawPreview {
  graceDays: number;
  deletionScheduledAt: string | null;
  willDelete: { letters: number; voices: number; endingNoteItems: number; guestbookEntries: number; familyDesignations: number };
  willClose: { memorials: number; obituaries: number };
  willRemain: { consultations: number };
}

// ───── 나에게 공유된 것(4-13~4-14) ─────
export interface SharedEntry {
  section: string;
  value: unknown;
  updatedAt: string;
}
export interface SharedLetter {
  id: string;
  title: string | null;
  body: string;
  hasAudio: boolean;
  createdAt: string;
}
export type RequestState =
  | { status: 'NONE' }
  | { status: 'REQUESTED'; id: string; isMine: boolean; requestedAt: string; canCancel: boolean }
  | { status: 'REJECTED'; reason: string };

export interface SharedPerson {
  id: string;
  ownerName: string;
  relationship: string;
  relationshipEtc: string | null;
  scope: string | null;
  acceptedAt: string | null;
  released: boolean;
  request: RequestState;
  /** 열린 요청의 id — 아직 수락하지 않은 가족 조회에 쓴다(VERIFIED일 때만) */
  verifiedRequestId: string | null;
  entries: SharedEntry[];
  letters: SharedLetter[];
}

/** 열린 뒤 "아직 수락하지 않은 가족" 줄 */
export interface PendingPerson {
  id: string;
  name: string;
  relationship: string;
  relationshipEtc: string | null;
  linkExpired: boolean;
}

// 지금 코드(FamilySharedPage)와 같은 조사 규칙
const SCOPE_PHRASE: Record<string, string> = { PRIMARY: '주 연락자', VIEWER: '열람자' };
const withRo = (word: string): string => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}로`;
  const jong = code % 28;
  return jong === 0 || jong === 8 ? `${word}로` : `${word}으로`;
};
/** 관계 이름 — 기타면 직접 입력한 이름을 쓴다(지금 FamilySharedPage.relationLabel과 같다) */
export const relationOf = (relationship: string, etc?: string | null) =>
  relationship === 'OTHER' && etc ? etc : RELATIONSHIP_LABEL[relationship] ?? relationship;

export const designationPhrase = (p: SharedPerson): string => {
  const base = `나를 ${withRo(relationOf(p.relationship, p.relationshipEtc))} 지정`;
  const scope = p.scope ? SCOPE_PHRASE[p.scope] : undefined;
  return scope ? `${base} · ${scope}` : base;
};
