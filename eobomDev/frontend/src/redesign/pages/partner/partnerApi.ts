import { ApiError, apiFetchRaw } from '../../../lib/api';
import { formatPhoneForDisplay } from '../../../config';

// 00-44 §9-5-3 10-7 · 파트너(사업자·전문가) 서버 호출 도우미.
// 🔴 apiFetch(봉투만 풀어 주는 함수)를 쓰지 않는 이유 — 목록 응답의 `count`·`totalPages`는 봉투 밖에 있고, 칸별 오류(`fieldErrors`)·로그인 거부 사유(`data.rejectReason`)도 봉투 `data` 밖/안에서 읽어야 한다.
// 토큰 붙이기 · 401 재발급 · 세션 만료 처리(PartnerSession이 등록한 핸들러)는 지금 `lib/api.ts`가 그대로 한다.

export const NET_ERROR = '서버와 통신 중 오류가 발생했습니다.';

export class PartnerApiError extends Error {
  readonly status: number;
  /** 서버가 칸별로 보낸 오류 글(PATCH /api/partner/facilities/:id) */
  readonly fieldErrors: Record<string, string>;
  /** 로그인 거부 응답의 data(반려 사유 등) */
  readonly data: any;
  /** 세션이 만료돼 이미 로그아웃·입구 이동까지 끝난 경우 — 호출부는 오류 글을 보이지 않는다 */
  readonly expired: boolean;
  constructor(message: string, status: number, opts: { fieldErrors?: Record<string, string>; data?: any; expired?: boolean } = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = opts.fieldErrors ?? {};
    this.data = opts.data;
    this.expired = !!opts.expired;
  }
}

export interface PartnerBody<T = any> {
  status: 'success' | 'error';
  data: T;
  message?: string;
  count?: number;
  page?: number;
  totalPages?: number;
  // 로그인 성공 응답만 봉투 밖에 토큰을 싣는다(partnerController · expertController login)
  accessToken?: string;
  refreshToken?: string;
  partner?: any;
  expert?: any;
}

/**
 * 파트너 API 호출. audience를 주면 PARTNER 토큰을 붙인다(로그인·가입은 audience 없이).
 * 성공이 아니면 PartnerApiError를 던진다.
 */
export async function partnerApi<T = any>(
  path: string,
  opts: { auth?: boolean; method?: string; body?: unknown } = {},
): Promise<PartnerBody<T>> {
  const { auth = true, method = 'GET', body } = opts;
  let res: Response;
  try {
    res = await apiFetchRaw(path, auth ? 'PARTNER' : undefined, {
      method,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (e) {
    throw new PartnerApiError(e instanceof ApiError ? e.baseMessage : NET_ERROR, 0);
  }
  let json: PartnerBody<T> | null = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  // 401 = apiFetch가 재발급을 시도했고 안 돼서 만료 처리(핸들러)까지 끝난 상태
  if (auth && res.status === 401) throw new PartnerApiError(json?.message || NET_ERROR, 401, { expired: true });
  if (!res.ok || !json || json.status !== 'success') {
    throw new PartnerApiError(json?.message || NET_ERROR, res.status, {
      fieldErrors: (json as any)?.fieldErrors,
      data: json?.data,
    });
  }
  return json;
}

/** 오류에서 보일 글 — 서버 글이 있으면 그것, 없으면 fallback */
export const errText = (e: unknown, fallback = NET_ERROR) => (e instanceof PartnerApiError && e.message ? e.message : fallback);

/** 전화 보이는 글 — 숫자만 저장돼 있으면 하이픈을 넣고, 가려진 값(010-****-1234)은 그대로 */
export const phoneText = (v: string | null | undefined) => (v ? formatPhoneForDisplay(v) : '');
