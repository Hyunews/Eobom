// 조문객 화면 타입 · 표시용 라벨. 10-4에서 예시 값(부고장·방명록·추모관·초대 견본)을 걷었다 — 화면은 서버 응답을 읽는다.
// ExObituary 모양은 서버 부고장 응답(GET /api/obituaries/:slug)과 같고, 관리 화면(ObituaryPage)의 "조문객 화면 미리보기" 창도 이 타입을 읽는다.

export interface ExMourner {
  name: string;
  relationship: string;
  isChief: boolean;
}

export interface ExObituary {
  deceasedName: string;
  deceasedDeathDate: string | null;
  funeralHall: string | null;
  funeralHallAddr: string | null;
  mourningRoom: string | null;
  coffinAt: string | null;
  funeralAt: string;
  burialSite: string | null;
  mourners: ExMourner[];
  contactPhone?: string;
  memorialSlug: string | null;
  updatedAt: string;
  account?: { bankName: string | null; accountNumber: string | null; holder: string | null };
}

export interface ExGuestEntry {
  id: string;
  authorName: string;
  relationToDeceased: string | null;
  message: string;
  createdAt: string;
  /** 05-01 §4.2 — 로그인한 요청일 때만 서버가 더하는 칸 */
  mine?: boolean;
}

export interface ExMemorial {
  deceasedName: string;
  deceasedDeathDate: string | null;
  portraitUrl: string | null;
  epitaph: string | null;
  tributeCount: number;
}

/** 05-01 §6.1 — 추모 문구가 비면 보이는 기본 문구(표시만, DB에 저장하지 않음). */
export const DEFAULT_EPITAPH = '늘 따뜻한 웃음으로 기억하겠습니다.';

// 지금 pages/FamilyInvitePage.tsx 안의 RELATIONSHIP_LABEL · SCOPE_LABEL 값(그 파일이 내보내지 않아 옮겨 둠) — 10-9에서 옛 쪽을 지운다.
export const RELATIONSHIP_LABEL: Record<string, string> = {
  SPOUSE: '배우자',
  CHILD: '자녀',
  PARENT: '부모',
  SIBLING: '형제자매',
  OTHER: '기타',
};

export const SCOPE_LABEL: Record<string, { label: string; hint: string }> = {
  PRIMARY: { label: '대표 지정인', hint: '엔딩노트 전달 · 정산 실행 요청' },
  VIEWER: { label: '연락 대상', hint: '사망 통지 수신 · 추모관 접근' },
};

export interface ExInvite {
  designatorName: string;
  relationship: string;
  relationshipEtc: string | null;
  scope: string;
}
