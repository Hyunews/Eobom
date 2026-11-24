import { useEffect, useState } from 'react';
import { BACKEND_URL, GEOLOCATION_FALLBACK, LOCATION_FEATURE_ENABLED } from '../../../config';

// 10단계 묶음 10-3 · 유품 정리 업체 검색과 장사시설 검색이 같이 쓰는 위치 확인.
// 지금 화면(pages/PickupPage.tsx · pages/FacilityPage.tsx)의 위치 감지를 옮겼다 — 정본 01-01 §6.
// 로그인 전(enabled=false)에는 위치 권한 창도 API도 부르지 않는다(00-34 §2.4).

export interface Coords {
  lat: number;
  lng: number;
}

export interface DetectedLocation extends Coords {
  /** 실제 위치를 못 잡아 기본 위치(서울 중구)로 대신한 경우 true */
  fallback: boolean;
}

/** 현위치(허용 안 되면 기본 위치) 한 번 확인. 확인되기 전에는 null. */
export function useDetectedLocation(enabled: boolean): DetectedLocation | null {
  const [detected, setDetected] = useState<DetectedLocation | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const apply = (c: Coords, fallback: boolean) => setDetected({ ...c, fallback });

    // 위치 기능이 꺼져 있거나 https·localhost가 아니면 브라우저가 위치 확인을 막는다 — 기본 위치로 대신한다
    if (!(LOCATION_FEATURE_ENABLED && navigator.geolocation && window.isSecureContext)) {
      apply(GEOLOCATION_FALLBACK, true);
      return;
    }

    // 정확도는 IP 수준이면 충분하다. timeout 없이 두면 권한 창을 무시했을 때 영영 안 끝나서 8초로 자른다.
    const request = () =>
      navigator.geolocation.getCurrentPosition(
        (pos) => apply({ lat: pos.coords.latitude, lng: pos.coords.longitude }, false),
        () => apply(GEOLOCATION_FALLBACK, true),
        { timeout: 8000, maximumAge: 300000, enableHighAccuracy: false },
      );

    // 거부는 브라우저가 기억한다 — 미리 상태를 보고 'denied'면 팝업을 다시 띄우지 않고 바로 기본 위치로 간다.
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((s) => (s.state === 'denied' ? apply(GEOLOCATION_FALLBACK, true) : request()))
        .catch(request);
    } else {
      request();
    }
  }, [enabled]);

  return detected;
}

export interface ReverseRegion {
  /** "인천 연수구" 같은 화면 표시 이름 */
  region: string;
  province: string;
  district: string;
}

/** 좌표 → 지역 이름. 실패하면 null. province는 서버가 드롭다운 표시명으로 이미 바꿔 내려준다. */
export async function reverseGeocode(c: Coords): Promise<ReverseRegion | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/geo/reverse?lat=${c.lat}&lng=${c.lng}`);
    const data = await res.json();
    return data.status === 'success' ? (data.data as ReverseRegion) : null;
  } catch {
    return null;
  }
}
