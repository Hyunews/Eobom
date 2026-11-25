import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi } from './adminApi';
import type { AdminPhase } from './AdminKit';

// 00-44 §9-5-3 10-8 · 운영자 화면 공통 — 목록을 서버에서 받아 두고 다시 받는 훅.
// 처리(승인·반려·정지 등)가 끝나면 `reload()`로 서버의 값을 다시 받는다(지금 AdminPage가 처리 뒤 `loadQueue()`를 다시 부르는 것과 같다).

/**
 * GET `path`를 받아 `map`으로 화면 값으로 바꾼다. 응답의 `data`는 배열일 수도, 객체(사망 확인 · 파기 대상)일 수도 있어 그대로 넘긴다. `path`가 바뀌면 다시 받는다. 세션 만료(401)는 AdminSession이 이미 입구로 보냈으므로 오류 상태로 두지 않는다.
 * 🔴 `map`은 컴포넌트 밖에 둔 함수를 넘긴다(렌더마다 새 함수를 만들면 무한히 다시 받는다).
 */
export function useAdminList<T>(path: string | null, map: (data: any, body: Record<string, any>) => T[]) {
  const [rows, setRows] = useState<T[]>([]);
  const [meta, setMeta] = useState<{ count: number; page: number; totalPages: number }>({ count: 0, page: 1, totalPages: 1 });
  const [phase, setPhase] = useState<AdminPhase>('loading');
  const [tick, setTick] = useState(0);
  const mapRef = useRef(map);
  mapRef.current = map;

  useEffect(() => {
    if (path === null) return undefined;
    let alive = true;
    adminApi<any>(path)
      .then((r) => {
        if (!alive) return;
        const mapped = mapRef.current(r.data, r);
        setRows(mapped);
        setMeta({ count: r.count ?? mapped.length, page: r.page ?? 1, totalPages: r.totalPages ?? 1 });
        setPhase('ready');
      })
      .catch((e) => {
        if (alive && !(e as { expired?: boolean }).expired) setPhase('fail');
      });
    return () => {
      alive = false;
    };
  }, [path, tick]);

  /** 처리 뒤 다시 받기 — 화면을 "불러오는 중"으로 되돌리지 않고 값만 바꾼다 */
  const reload = useCallback(() => setTick((n) => n + 1), []);
  /** 거르기가 바뀌어 새로 받을 때 "불러오는 중"을 보이려고 */
  const reset = useCallback(() => setPhase('loading'), []);
  return { rows, meta, phase, reload, reset, setRows };
}
