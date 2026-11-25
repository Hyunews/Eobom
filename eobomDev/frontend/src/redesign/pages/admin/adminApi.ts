import { ApiError, apiFetchRaw } from '../../../lib/api';
import { NET_ERROR, PartnerApiError, type PartnerBody } from '../partner/partnerApi';

// 00-44 §9-5-3 10-8 · 운영자 서버 호출 도우미. 파트너 쪽 `partnerApi`와 같은 짜임이고 토큰만 ADMIN이다.
// 🔴 화면에서 버튼을 숨기거나 흐리게 하는 것은 보기 편의일 뿐이다 — SUPERADMIN만 하는 일의 검사는 서버(`requireSuperAdmin`)가 한다. 서버가 403을 주면 그 글을 그대로 보인다.
// 토큰 붙이기 · 401 재발급 · 세션 만료 처리(AdminSession이 등록한 핸들러)는 지금 `lib/api.ts`가 그대로 한다.

export type AdminApiError = PartnerApiError;
export { PartnerApiError as AdminError, NET_ERROR };

export async function adminApi<T = any>(
  path: string,
  opts: { auth?: boolean; method?: string; body?: unknown } = {},
): Promise<PartnerBody<T> & Record<string, any>> {
  const { auth = true, method = 'GET', body } = opts;
  let res: Response;
  try {
    res = await apiFetchRaw(path, auth ? 'ADMIN' : undefined, {
      method,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (e) {
    throw new PartnerApiError(e instanceof ApiError ? e.baseMessage : NET_ERROR, 0);
  }
  let json: (PartnerBody<T> & Record<string, any>) | null = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (auth && res.status === 401) throw new PartnerApiError(json?.message || NET_ERROR, 401, { expired: true });
  if (!res.ok || !json || json.status !== 'success') {
    throw new PartnerApiError(json?.message || NET_ERROR, res.status, { fieldErrors: json?.fieldErrors, data: json?.data });
  }
  return json;
}

/** 쓰기 요청이 실패했을 때 창 안에 보일 글 — 세션이 끝나 이미 입구로 보냈으면 undefined(글 없음), 아니면 서버 글 */
export const failText = (e: unknown): string | undefined => {
  if (e instanceof PartnerApiError) return e.expired ? undefined : e.message || NET_ERROR;
  return NET_ERROR;
};
