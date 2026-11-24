import React, { useEffect, useMemo, useState } from 'react';
import estateVendors from '../../../mockData/estateVendors.json';
import { LOCATION_FEATURE_ENABLED } from '../../../config';
import { LoginRequired } from '../../auth/LoginRequired';
import { RdButton } from '../../parts/RdButtons';
import { RdPageHead } from '../../parts/RdNav';
import { RdNotice } from '../../parts/RdNotices';
import { RdAlertDialog, RdDialog } from '../../parts/RdModal';
import { RdState } from '../../parts/RdState';
import { IconPin } from '../../parts/icons';
import { useIsPhone } from '../../useIsPhone';
import { LocationBox, type LocationState } from './LocationBox';
import { reverseGeocode, useDetectedLocation } from './useDetectedLocation';
import './after.css';

// 10단계 묶음 10-3 · 유품 정리 업체 검색 — 2단계 캔버스 판 2-4(기본) · 2-5(업체 창·상태).
// 업체는 지금도 예시 목업(estateVendors.json, 🔒 업체 데이터 확보 대기 — pending-approvals)이라 그대로 읽는다.
// 규칙은 지금 화면(pages/PickupPage.tsx)에서 옮겼다: 로그인 가림판 · 위치로 지역 자동 채움 · 지역·검색어 필터.
// 견적 신청은 받을 업체가 없어 지금처럼 "예시 업체" 알림만 띄운다(서버에 견적 접수 API가 없다).

interface Vendor {
  name: string;
  province: string;
  district: string;
  region: string;
  tags: string[];
}
const VENDORS = estateVendors as Vendor[];

const TITLE = '유품 정리 업체 검색';
const DESC_WEB = '지역 기반 유품 정리·수거 전문 업체와 연결해 드립니다.';
const DESC_PHONE = '유품 정리·수거 전문 업체와 연결해 드립니다.';

// 시/도 → 시/군/구. 보유 업체(예시) 데이터에서 직접 뽑아 항상 결과가 있는 지역만 고르게 한다.
const REGIONS = (() => {
  const map: Record<string, Set<string>> = {};
  for (const v of VENDORS) (map[v.province] ??= new Set()).add(v.district);
  const out: Record<string, string[]> = {};
  Object.keys(map)
    .sort((a, b) => a.localeCompare(b, 'ko'))
    .forEach((p) => (out[p] = Array.from(map[p]).sort((a, b) => a.localeCompare(b, 'ko'))));
  return out;
})();

export function PickupPage() {
  const phone = useIsPhone();
  return (
    <LoginRequired screenName={TITLE} title={TITLE} desc={phone ? DESC_PHONE : DESC_WEB}>
      <PickupBody />
    </LoginRequired>
  );
}

function PickupBody() {
  const phone = useIsPhone();
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [query, setQuery] = useState('');
  const [applied, setApplied] = useState({ province: '', district: '', query: '' });
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [example, setExample] = useState(false);
  const [locName, setLocName] = useState('');
  const [locFailed, setLocFailed] = useState(false);

  const detected = useDetectedLocation(true);

  // 위치가 잡히면 지역 이름을 보이고, 예시 업체 데이터에 있는 지역이면 지역 칸을 채워 바로 적용한다
  // (기본 위치로 대신한 경우도 같다 — 01-01 §6 R-6). 없는 지역이면 그대로 비워 둔다.
  useEffect(() => {
    if (!detected) return;
    let dead = false;
    reverseGeocode(detected).then((r) => {
      if (dead) return;
      if (!r) {
        setLocFailed(true);
        return;
      }
      setLocName(r.region);
      if (!REGIONS[r.province]) return;
      const d = REGIONS[r.province].includes(r.district) ? r.district : '';
      setProvince(r.province);
      setDistrict(d);
      setApplied((a) => ({ ...a, province: r.province, district: d }));
    });
    return () => {
      dead = true;
    };
  }, [detected]);

  const shown = useMemo(() => {
    const q = applied.query;
    return VENDORS.filter((v) => {
      if (applied.province && v.province !== applied.province) return false;
      if (applied.district && v.district !== applied.district) return false;
      if (q && !v.name.includes(q) && !v.region.includes(q)) return false;
      return true;
    });
  }, [applied]);

  const loc: LocationState = locFailed ? 'failed' : !detected || !locName ? 'checking' : detected.fallback ? 'fallback' : 'real';
  const selected = openIdx !== null ? shown[openIdx] : null;
  const apply = () => setApplied({ province, district, query: query.trim() });

  return (
    <div className="rd-container rd-screen">
      <RdPageHead title={TITLE} desc={phone ? DESC_PHONE : DESC_WEB} />

      {!phone && LOCATION_FEATURE_ENABLED && <RdNotice tone="info" title="가까운 지역 업체를 보여드리기 위해 위치 정보를 사용합니다." />}

      <LocationBox
        state={loc}
        name={locName}
        provinces={Object.keys(REGIONS)}
        districts={province ? REGIONS[province] ?? [] : []}
        province={province}
        district={district}
        onProvince={(v) => { setProvince(v); setDistrict(''); }}
        onDistrict={setDistrict}
        query={query}
        onQuery={setQuery}
        onSearch={apply}
        searchLabel="업체명·지역 검색"
        searchPlaceholder="업체명 또는 지역명으로 검색"
      />

      {/* 🔴 03-02 §6.2 · 00-14 §4-2 — 유품은 상속재산이다. 막지는 않되 견적 신청 전에 항상 보여준다. 사실만 쓴다 */}
      {phone ? (
        <RdNotice tone="caution" title="유품을 처분하면 상속포기·한정승인을 못 할 수 있습니다(민법 제1026조)." />
      ) : (
        <RdNotice tone="caution" title="유품은 상속재산입니다.">
          처분하면 단순승인으로 간주되어, 채무를 이어받을 수 있습니다(민법 제1026조). 상속포기·한정승인을 고려 중이라면 처분 전에 확인하세요.
        </RdNotice>
      )}

      {shown.length === 0 ? (
        <RdState kind="empty" title="조건에 맞는 업체가 없습니다." />
      ) : (
        <div className="rd-af-vendors">
          {shown.map((v, i) => (
            <article className="rd-card rd-card--flat rd-af-vendor" key={v.name}>
              <p className="rd-card__eyebrow rd-af-vendor__region"><IconPin size={15} />{v.region}</p>
              <h3 className="rd-card__title">
                <button type="button" className="rd-af-vendor__name" onClick={() => setOpenIdx(i)}>{v.name}</button>
              </h3>
              <div className="rd-card__foot rd-af-vendor__foot">
                <RdButton kind="secondary" place="row" className="rd-af-vendor__ask" onClick={() => setExample(true)}>견적 신청</RdButton>
              </div>
            </article>
          ))}
        </div>
      )}

      {selected && (
        <RdDialog
          eyebrow="예시 데이터"
          title={selected.name}
          evenButtons
          onClose={() => setOpenIdx(null)}
          footer={
            <>
              <RdButton kind="secondary" place="dialog" onClick={() => setOpenIdx(null)}>닫기</RdButton>
              <RdButton place="dialog" onClick={() => setExample(true)}>견적 신청</RdButton>
            </>
          }
        >
          <dl className="rd-dl">
            <dt>지역</dt>
            <dd>{selected.region}</dd>
            <dt>태그</dt>
            <dd>{selected.tags.map((t) => `#${t}`).join(' ')}</dd>
          </dl>
        </RdDialog>
      )}

      {example && (
        <RdAlertDialog
          title="예시 업체입니다."
          desc="실제 제휴 서비스는 준비 중이라 이 견적 신청은 접수되지 않습니다."
          onOk={() => setExample(false)}
        />
      )}
    </div>
  );
}
