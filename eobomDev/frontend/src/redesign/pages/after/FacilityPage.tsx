import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BACKEND_URL, LOCATION_FEATURE_ENABLED } from '../../../config';
import { scrollPageTo } from '../../../lib/scroll';
import { LoginRequired } from '../../auth/LoginRequired';
import { RdButton } from '../../parts/RdButtons';
import { RdPagerNumbered } from '../../parts/RdCards';
import { RdChips, RdInput, RdSelect } from '../../parts/RdInputs';
import { RdPageHead } from '../../parts/RdNav';
import { RdNotice } from '../../parts/RdNotices';
import { RdAlertDialog, RdDialog } from '../../parts/RdModal';
import { RdState } from '../../parts/RdState';
import { IconChevronRight, IconGrid, IconHome, IconList, IconMap, IconPin, IconSend, IconSliders, IconSearch } from '../../parts/icons';
import { useIsPhone } from '../../useIsPhone';
import { TAG_CATALOG, TAG_GROUP_LABEL, isFilterableTag, tagsForGroup, type SelectedTags, type TagGroup } from '../../../components/facility/tagCatalog';
import { InquiryDialog } from './InquiryDialog';
import { LocationBox, type LocationState } from './LocationBox';
import { MapDialog } from './MapDialog';
import { reverseGeocode, useDetectedLocation, type Coords, type ReverseRegion } from './useDetectedLocation';
import './after.css';

// 10단계 묶음 10-3 · 장사시설 검색 — 2단계 캔버스 판 2-6(카드형) · 2-7(리스트형) · 2-8(상태·필터 판) + 상담 창(2-9) · 지도 창(2-10).
// 서버 `GET /api/facilities`(서버 쪽 필터·쪽 넘김) · `GET /api/geo/regions` · `GET /api/geo/geocode` · `GET /api/geo/reverse`.
// 규칙은 지금 화면(pages/FacilityPage.tsx)에서 옮겼다 — 정본 01-01 §6(위치·지역 자동 채움) · 01-06 §3(태그 걸러보기).
// 시설명을 누르면 업체 자세히 보기(/preview/facility/:id)로 간다.

const TITLE = '장사시설 검색';
const CATEGORY_LABEL: Record<string, string> = { 전체: '전체', 장례식장: '장례식장', '묘지/수목장': '묘지/봉안당/수목장' };
const TAG_GROUPS: TagGroup[] = ['owner', 'kind'];

// 쪽당 건수 — 지금 코드 값(카드 24/8 · 리스트 30/15). 카드 24는 3열이라 3의 배수, 모바일은 카드가 길어 8로 줄였다(2026-09-10)
const pageSizeOf = (view: 'card' | 'list', phone: boolean) => (view === 'list' ? (phone ? 15 : 30) : phone ? 8 : 24);

interface Facility {
  id: string;
  name: string;
  type: string;
  location: string;
  lat?: number;
  lng?: number;
  tags: string[];
  distanceKm?: number;
  /** 담당 업체가 없으면 문의를 받을 곳이 없다 */
  partnerId?: string | null;
}

type Load = { kind: 'loading' } | { kind: 'ok' } | { kind: 'failed' };

const labelOf = (t: string) => TAG_CATALOG[t].label;

function TagRows({ category, selected, onChange }: { category: string; selected: SelectedTags; onChange: (n: SelectedTags) => void }) {
  const any = (selected.owner?.length ?? 0) + (selected.kind?.length ?? 0) > 0;
  return (
    <div className="rd-af-tags">
      {TAG_GROUPS.map((g) => {
        const values = tagsForGroup(g, category);
        return (
          <div className="rd-af-tags__row" key={g}>
            <span className="rd-af-tags__name">{TAG_GROUP_LABEL[g]}</span>
            <RdChips
              label={TAG_GROUP_LABEL[g]}
              multiple
              options={values.map((v) => `#${labelOf(v)}`)}
              value={(selected[g] ?? []).filter((v) => values.includes(v)).map((v) => `#${labelOf(v)}`)}
              onChange={(next) => onChange({ ...selected, [g]: values.filter((v) => next.includes(`#${labelOf(v)}`)) })}
            />
            {g === 'kind' && any && (
              <button type="button" className="rd-af-tags__clear" onClick={() => onChange({})}>모두 해제</button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** 모바일 필터 판 안의 칩: # 없이, 한 줄 옆으로 밀어 넘김 */
function SheetChips({ group, category, selected, onChange }: { group: TagGroup; category: string; selected: SelectedTags; onChange: (n: SelectedTags) => void }) {
  const values = tagsForGroup(group, category);
  return (
    <div className="rd-af-sheet__group">
      <p className="rd-af-sheet__name">{TAG_GROUP_LABEL[group]}</p>
      <RdChips
        label={TAG_GROUP_LABEL[group]}
        multiple
        options={values.map(labelOf)}
        value={(selected[group] ?? []).filter((v) => values.includes(v)).map(labelOf)}
        onChange={(next) => onChange({ ...selected, [group]: values.filter((v) => next.includes(labelOf(v))) })}
      />
    </div>
  );
}

export function FacilityPage() {
  return (
    <LoginRequired screenName={TITLE} title={TITLE}>
      <FacilityBody />
    </LoginRequired>
  );
}

function FacilityBody() {
  const phone = useIsPhone();

  // 태그 걸러보기(01-06 §3) — 분류마다 여러 값(같은 분류는 또는, 분류끼리는 그리고). 주소창 쿼리(?owner=공설&kind=전문,자연장)에 남겨 새로고침·공유해도 같은 결과가 나온다.
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTags = (): SelectedTags => {
    const init: SelectedTags = {};
    for (const g of TAG_GROUPS) {
      const values = (searchParams.get(g) ?? '').split(',').filter((v) => isFilterableTag(v) && TAG_CATALOG[v].group === g);
      if (values.length > 0) init[g] = values;
    }
    return init;
  };

  // 휴대폰은 리스트형이 기본(좁은 화면에서 카드는 길어서), 데스크톱은 카드형
  const [view, setView] = useState<'card' | 'list'>(phone ? 'list' : 'card');
  const [page, setPage] = useState(1);
  // 위 칸들은 "고르는 중" 값이고, applied는 [검색]을 눌러 실제로 적용된 값이다(2026-08-20 지시)
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [category, setCategory] = useState('전체');
  const [query, setQuery] = useState('');
  const [tags, setTags] = useState<SelectedTags>(initialTags);
  const [applied, setApplied] = useState(() => ({ province: '', district: '', category: '전체', query: '', tags: initialTags() }));
  const [searching, setSearching] = useState(false);
  const [sheet, setSheet] = useState(false);

  const [items, setItems] = useState<Facility[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [tick, setTick] = useState(0);

  const [mapOf, setMapOf] = useState<Facility | null>(null);
  const [inquiry, setInquiry] = useState<Facility | null>(null);
  const [noLeads, setNoLeads] = useState(false);

  // 위치 — 반경 필터 대신 항상 이 위치 기준 가까운 순으로 정렬한다
  const detected = useDetectedLocation(true);
  const [userLoc, setUserLoc] = useState<Coords | null>(null);
  const [isFallback, setIsFallback] = useState(false);
  const [locName, setLocName] = useState('');
  const [locFailed, setLocFailed] = useState(false);
  const [locError, setLocError] = useState<string | undefined>(undefined);
  const [regions, setRegions] = useState<Record<string, string[]>>({});
  const [initialRegion, setInitialRegion] = useState<ReverseRegion | null>(null);
  const firstReverse = useRef(true); // 첫 위치(=감지 위치)의 역지오코딩만 지역 자동 채움 대상
  const autoApplied = useRef(false); // 자동 채움은 첫 화면 1회
  const touched = useRef(false); // 사람이 지역·검색을 건드렸으면 자동 채움이 덮어쓰지 않는다

  useEffect(() => {
    if (!detected) return;
    setUserLoc({ lat: detected.lat, lng: detected.lng });
    setIsFallback(detected.fallback);
  }, [detected]);

  // 현위치가 바뀔 때마다(최초 감지 + 지역을 골라 검색) 대략적인 지역 이름을 보인다
  useEffect(() => {
    if (!userLoc) return;
    let dead = false;
    reverseGeocode(userLoc).then((r) => {
      if (dead) return;
      // 개발 모드(StrictMode)는 효과를 두 번 돌려 첫 응답을 버리므로 "첫 번째" 표시는 응답을 받은 때 소비한다
      const isFirst = firstReverse.current;
      firstReverse.current = false;
      if (!r) {
        setLocFailed(true);
        if (isFirst) autoApplied.current = true; // 지역을 못 잡으면 필터 없음
        return;
      }
      setLocFailed(false);
      setLocName(r.region);
      if (isFirst) setInitialRegion(r);
    });
    return () => {
      dead = true;
    };
  }, [userLoc]);

  // 시/도 → 시/군/구 고르기 목록(실제 보유 시설 기준)
  useEffect(() => {
    fetch(`${BACKEND_URL}/api/geo/regions`)
      .then((res) => res.json())
      .then((data) => {
        if (data.status === 'success') setRegions(data.data);
      })
      .catch(() => {
        // 실패해도 목록 조회에는 영향 없음
      });
  }, []);

  // 01-01 §6 R-1·R-4·R-5 — 역지오코딩 결과와 지역 목록이 둘 다 준비되면 1회 적용한다.
  // 시/군/구가 목록에 없으면 시/도만, 시/도도 없으면 필터 없음(넓혀 가기). 사람이 이미 손댔으면 건너뛴다.
  useEffect(() => {
    if (autoApplied.current || !initialRegion) return;
    if (Object.keys(regions).length === 0) return;
    autoApplied.current = true;
    if (touched.current) return;
    const districts = regions[initialRegion.province];
    if (!districts) return;
    const d = districts.includes(initialRegion.district) ? initialRegion.district : '';
    setProvince(initialRegion.province);
    setDistrict(d);
    setApplied((a) => ({ ...a, province: initialRegion.province, district: d }));
    setPage(1);
  }, [initialRegion, regions]);

  const pageSize = pageSizeOf(view, phone);
  // 쪽 크기가 바뀌면(카드형↔리스트형, 폭 경계) 이전 쪽 번호가 범위 밖일 수 있어 1쪽으로 되돌린다
  useEffect(() => {
    setPage(1);
  }, [phone, view]);

  // 조건·쪽이 바뀔 때마다 서버에 그대로 맡겨 다시 조회한다. 먼저 나간 응답이 늦게 와서 나중 응답을 덮어쓰지 않게 막는다.
  useEffect(() => {
    const params = new URLSearchParams();
    if (applied.category !== '전체') params.set('category', applied.category);
    if (applied.tags.owner?.length) params.set('owner', applied.tags.owner.join(','));
    if (applied.tags.kind?.length) params.set('kind', applied.tags.kind.join(','));
    if (applied.query.trim()) params.set('q', applied.query.trim());
    if (applied.province) params.set('province', applied.province);
    if (applied.district) params.set('district', applied.district);
    if (userLoc) {
      params.set('lat', String(userLoc.lat));
      params.set('lng', String(userLoc.lng));
    }
    params.set('page', String(page));
    params.set('pageSize', String(pageSize));

    let dead = false;
    setLoad({ kind: 'loading' });
    fetch(`${BACKEND_URL}/api/facilities?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (dead) return;
        if (data.status !== 'success') throw new Error('facilities');
        setItems(data.data);
        setTotalCount(data.count);
        setTotalPages(data.totalPages);
        setLoad({ kind: 'ok' });
      })
      .catch(() => !dead && setLoad({ kind: 'failed' }));
    return () => {
      dead = true;
    };
  }, [applied, userLoc, page, pageSize, tick]);

  // 걸러 둔 태그를 주소창에 남긴다(새로고침·공유)
  useEffect(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const g of TAG_GROUPS) {
          const values = applied.tags[g];
          if (values && values.length > 0) next.set(g, values.join(','));
          else next.delete(g);
        }
        return next;
      },
      { replace: true },
    );
  }, [applied.tags, setSearchParams]);

  const pickProvince = (v: string) => {
    touched.current = true;
    setProvince(v);
    setDistrict('');
  };
  const pickDistrict = (v: string) => {
    touched.current = true;
    setDistrict(v);
  };

  // [검색] — 고르던 값을 실제 검색 조건으로 반영한다. 시/군/구가 "선택 안함"이어도 실행된다:
  // 시/도만 있으면 시/도 단위로, 시/도도 없으면 감지된(또는 기본) 위치로 거리순만 정렬한다.
  const run = async (close?: boolean) => {
    touched.current = true;
    setSearching(true);
    setLocError(undefined);
    try {
      let nextProvince = '';
      let nextDistrict = '';
      if (province) {
        const q = district ? `${province} ${district}` : province;
        try {
          const res = await fetch(`${BACKEND_URL}/api/geo/geocode?query=${encodeURIComponent(q)}`);
          const data = await res.json();
          if (!res.ok || data.status !== 'success') {
            setLocError(data.message || '해당 위치를 찾을 수 없습니다.');
            return;
          }
          setUserLoc({ lat: data.data.lat, lng: data.data.lng });
          setIsFallback(false); // 직접 지정한 위치이므로 더 이상 기본값이 아니다
          nextProvince = province;
          nextDistrict = district;
        } catch {
          setLocError('위치 검색 중 오류가 발생했습니다.');
          return;
        }
      } else if (detected) {
        setUserLoc({ lat: detected.lat, lng: detected.lng });
        setIsFallback(detected.fallback);
      }
      // 구분을 바꿨는데 그 구분에 없는 시설 종류(예: 장례식장으로 바꿨는데 봉안당)가 남아 있으면 뺀다
      const fit = tagsForGroup('kind', category);
      const keptKind = (tags.kind ?? []).filter((t) => fit.includes(t));
      const nextTags = keptKind.length === (tags.kind ?? []).length ? tags : { ...tags, kind: keptKind };
      setTags(nextTags);
      setApplied({ province: nextProvince, district: nextDistrict, category, query, tags: nextTags });
      setPage(1);
      if (close) setSheet(false);
    } finally {
      setSearching(false);
    }
  };

  const loc: LocationState = locFailed ? 'failed' : !userLoc || !locName ? 'checking' : isFallback ? 'fallback' : 'real';

  const provinces = Object.keys(regions).sort((a, b) => a.localeCompare(b, 'ko'));
  const districts = province ? regions[province] ?? [] : [];
  const cur = Math.min(page, totalPages);

  const summary = [
    loc === 'checking' ? '위치 확인 중...' : loc === 'failed' ? '위치 확인 실패' : locName,
    applied.category === '전체' ? '전체' : CATEGORY_LABEL[applied.category],
    [...(applied.tags.owner ?? []), ...(applied.tags.kind ?? [])].map(labelOf).join('·'),
  ].filter(Boolean).join(' · ');
  const hasFilter = !!applied.province || applied.category !== '전체' || (applied.tags.owner?.length ?? 0) + (applied.tags.kind?.length ?? 0) > 0;

  // 문의는 시설의 담당 업체(partnerId)에게만 전달된다. 담당 업체가 없는 시설은 받을 곳이 없어 알림만 띄운다(2026-09-30 개발자 결정)
  const ask = (x: Facility) => (x.partnerId ? setInquiry(x) : setNoLeads(true));

  const goPage = useCallback((p: number) => {
    setPage(p);
    scrollPageTo(0, 'smooth');
  }, []);

  const catSelect = (
    <RdSelect aria-label="구분" value={category} onChange={(e) => { setCategory(e.target.value); setTags((t) => ({ ...t, kind: [] })); }}>
      {Object.keys(CATEGORY_LABEL).map((c) => (
        <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
      ))}
    </RdSelect>
  );

  // 칩은 바로 걸러진다(데스크톱·시설 카드의 태그). 휴대폰 필터 판 안의 칩은 [적용하고 검색]에서 함께 적용한다.
  const applyTagsNow = (next: SelectedTags) => {
    setTags(next);
    setApplied((a) => ({ ...a, tags: next }));
    setPage(1);
  };

  const body = (() => {
    if (load.kind === 'loading') return <RdState kind="working" title="검색 중..." />;
    if (load.kind === 'failed') return <RdState kind="offline" title="서버에 연결하지 못했습니다"><RdButton place="row" onClick={() => setTick((t) => t + 1)}>다시 시도</RdButton></RdState>;
    if (items.length === 0) return <RdState kind="empty" title="조건에 맞는 시설이 없습니다." />;
    return null;
  })();

  const headCount = load.kind === 'ok' ? totalCount : 0;

  return (
    <div className="rd-container rd-screen">
      <RdPageHead title={TITLE} icon={<IconHome />} />

      {!phone && (
        <>
          {/* 🔴 00-21 §0.2-1 — 위치 수집을 이용자가 알 수 있는 자리. 위치 기능이 켜져 있으면 항상 보인다 */}
          {LOCATION_FEATURE_ENABLED && (
            <RdNotice tone="info" title="가까운 장례식장을 먼저 보여드리기 위해 현재 위치를 사용합니다. 허용하지 않아도 아래에서 지역을 직접 선택할 수 있습니다." />
          )}
          <LocationBox
            state={loc}
            name={locName}
            provinces={provinces}
            districts={districts}
            province={province}
            district={district}
            onProvince={pickProvince}
            onDistrict={pickDistrict}
            query={query}
            onQuery={setQuery}
            onSearch={() => run()}
            busy={searching}
            searchLabel="시설명·지역 검색"
            searchPlaceholder="시설 이름 또는 지역명으로 검색"
            extra={catSelect}
            error={locError}
          />
          <TagRows category={category} selected={tags} onChange={applyTagsNow} />
        </>
      )}

      {phone && (
        <div className="rd-af-msearch">
          <div className="rd-af-msearch__row">
            <RdInput
              aria-label="시설명·지역 검색"
              placeholder="시설 이름 또는 지역명으로 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') run(); }}
            />
            <button type="button" className="rd-af-msearch__filter" aria-label={hasFilter ? '필터 열기, 조건 적용 중' : '필터 열기'} onClick={() => setSheet(true)}>
              <IconSliders />
              {hasFilter && <span className="rd-af-msearch__dot" aria-hidden="true" />}
            </button>
          </div>
          <button type="button" className="rd-af-msearch__sum" onClick={() => setSheet(true)}>
            <IconPin size={17} />
            <span>{summary}</span>
            <IconChevronRight />
          </button>
        </div>
      )}

      <div className="rd-af-count">
        <p>
          총 <b>{headCount}개</b> 시설이 검색되었습니다. ({cur}/{totalPages} 페이지)
        </p>
        <div className="rd-af-view" role="group" aria-label="보기 방식">
          <button type="button" aria-pressed={view === 'card'} onClick={() => setView('card')}><IconGrid />카드형</button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}><IconList />리스트형</button>
        </div>
      </div>

      {body ?? (
        <>
          {view === 'card' ? (
            <div className="rd-af-facs">
              {items.map((x) => (
                <article className="rd-card rd-card--flat rd-af-fac" key={x.id}>
                  <div className="rd-af-fac__top">
                    <span className="rd-card__eyebrow">{x.type === '묘지/수목장' ? '묘지/봉안당/수목장' : x.type}</span>
                    {typeof x.distanceKm === 'number' && (
                      <span className="rd-af-km" title="지도상 직선거리입니다. 실제 이동 거리는 카카오맵에서 확인해주세요.">{x.distanceKm.toFixed(1)} km</span>
                    )}
                  </div>
                  <h3 className="rd-card__title">
                    <Link className="rd-af-fac__name" to={`/preview/facility/${x.id}`} state={{ distanceKm: x.distanceKm }}>{x.name}</Link>
                  </h3>
                  <p className="rd-af-fac__addr">{x.location}</p>
                  {!phone && (
                    <div className="rd-af-fac__tags">
                      {x.tags.filter(isFilterableTag).map((t) => {
                        const g = TAG_CATALOG[t].group;
                        const on = !!tags[g]?.includes(t);
                        return (
                          <button
                            type="button"
                            key={t}
                            className="rd-chip rd-af-fac__tag"
                            aria-pressed={on}
                            title={`"${labelOf(t)}" 태그로 걸러보기`}
                            onClick={() => applyTagsNow({ ...tags, [g]: on ? (tags[g] ?? []).filter((v) => v !== t) : [...(tags[g] ?? []), t] })}
                          >
                            <span>#{labelOf(t)}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="rd-card__foot rd-af-fac__foot">
                    <RdButton kind="secondary" place="row" className="rd-af-fac__btn" onClick={() => setMapOf(x)}><IconMap />카카오 지도</RdButton>
                    <RdButton place="row" className="rd-af-fac__btn" onClick={() => ask(x)}><IconSend />상담</RdButton>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <ul className="rd-list rd-af-flist">
              {items.map((x) => (
                <li className="rd-list__li rd-af-frow" key={x.id}>
                  <div className="rd-af-frow__main">
                    <Link className="rd-af-fac__name rd-af-frow__name" to={`/preview/facility/${x.id}`} state={{ distanceKm: x.distanceKm }}>{x.name}</Link>
                    <span className="rd-af-frow__addr">{!phone && <IconPin size={14} />}{x.location}</span>
                  </div>
                  <RdButton kind="secondary" place="row" className="rd-af-frow__btn" aria-label={`${x.name} 카카오 지도`} onClick={() => setMapOf(x)}>
                    <IconMap size={18} />{!phone && '카카오 지도'}
                  </RdButton>
                  <RdButton place="row" className="rd-af-frow__btn" aria-label={`${x.name} 상담`} onClick={() => ask(x)}>
                    <IconSend size={18} />{!phone && '상담'}
                  </RdButton>
                </li>
              ))}
            </ul>
          )}
          {totalPages > 1 && <RdPagerNumbered page={cur} total={totalPages} onChange={goPage} />}
        </>
      )}

      {sheet && (
        <RdDialog
          title="필터"
          onClose={() => setSheet(false)}
          footer={<RdButton place="dialog" busy={searching} busyText="검색 중..." onClick={() => run(true)}><IconSearch />적용하고 검색</RdButton>}
        >
          <div className="rd-formstack">
            <LocationBox
              state={loc}
              name={locName}
              provinces={provinces}
              districts={districts}
              province={province}
              district={district}
              onProvince={pickProvince}
              onDistrict={pickDistrict}
              query={query}
              onQuery={setQuery}
              onSearch={() => run(true)}
              searchLabel="시설명·지역 검색"
              searchPlaceholder="시설 이름 또는 지역명으로 검색"
              error={locError}
              compact
            />
            <div className="rd-af-sheet__group">
              <p className="rd-af-sheet__name">구분</p>
              {catSelect}
            </div>
            <SheetChips group="owner" category={category} selected={tags} onChange={setTags} />
            <SheetChips group="kind" category={category} selected={tags} onChange={setTags} />
          </div>
        </RdDialog>
      )}

      {mapOf && <MapDialog facility={mapOf} userLocation={userLoc} onClose={() => setMapOf(null)} />}
      {inquiry && <InquiryDialog facilityId={inquiry.id} name={inquiry.name} onClose={() => setInquiry(null)} />}
      {noLeads && <RdAlertDialog title="이 시설은 아직 문의를 받지 않습니다." onOk={() => setNoLeads(false)} />}
    </div>
  );
}
