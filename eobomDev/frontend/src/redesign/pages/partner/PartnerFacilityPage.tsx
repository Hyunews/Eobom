import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CONTACT_EMAIL } from '../../../config';
import { RdBadge, RdButton, RdButtonRow, RdTextLink } from '../../parts/RdButtons';
import { RdCheck, RdField, RdInput, RdSelect, RdTextarea } from '../../parts/RdInputs';
import { RdNotice } from '../../parts/RdNotices';
import { RdState } from '../../parts/RdState';
import { useRdToast } from '../../parts/RdModal';
import { IconImage } from '../../parts/icons';
import { PartnerMain, PartnerShellFor } from './partnerCommon';
import { PartnerTitle } from './PartnerShell';
import { PartnerApiError, NET_ERROR, partnerApi, phoneText } from './partnerApi';
import {
  AMENITIES, INTRO_HIDE_LABEL, INTRO_MAX, PV_PARTNER, RELIGIONS, blockedIntroMessage,
  type MyFacility,
} from './partnerData';

// 8단계 묶음 10 · /preview/partner/facility — 내 시설 정보. 정본: 01-05 §14-5 · 판 6-6.
// 시설이 둘 이상이면 위에 시설 고르기 탭(모바일은 세로로 쌓음) — 한 곳씩 보인다. 시설 카드 안 세 구역:
//   공공 데이터 기준 정보(보기만) · 고칠 수 있는 정보(소개 글·종교·수용 규모·부대시설, 저장하면 유족 화면에 바로 반영) · 사진(자리만 + "결정 대기").
// 🔴 가격 글 칸은 만들지 않는다(2026-09-10 지시). 사진 업로드·대표·삭제 버튼 없음(§6.1 주 — 사진 결정 대기).
// 🔄 10-7: 실서버 연결 — GET /api/partner/facilities · PATCH /api/partner/facilities/:id(칸별 오류는 서버 글을 그 칸 아래에 보인다).

type Phase = 'loading' | 'ready' | 'fail';

interface Draft {
  intro: string;
  religion: string;
  capacity: string;
  amenities: string[];
}
const draftOf = (f: MyFacility): Draft => ({ intro: f.intro, religion: f.religion, capacity: f.capacity, amenities: f.amenities });

/** 서버 시설 → 화면 값. 서버는 시설 하나의 주소를 `location` 한 칸으로 갖고, 수용 규모는 "300명" 꼴 글이다. */
const toFacility = (f: any): MyFacility => {
  const tags: string[] = Array.isArray(f.tags) ? f.tags : [];
  const cap = /^s*(d+)s*명?s*$/.exec(f.guests ?? '');
  return {
    id: f.id,
    region: String(f.location ?? '').split(/s+/).slice(0, 2).join(' '),
    name: f.name,
    kind: f.type ?? '',
    address: f.location ?? '',
    phone: phoneText(f.phone) || '-',
    owner: tags.includes('공설') ? '공설' : tags.includes('사설') ? '사설' : '-',
    intro: f.intro ?? '',
    // 공공 데이터가 넣은 값("전체 종교" 등)이 고르기 목록에 없으면 비워 둔다 — 목록 밖 값을 저장하지 않는다
    religion: RELIGIONS.includes(f.religion) ? f.religion : '',
    // "100~300명" 같은 범위 글은 숫자 한 칸으로 못 보이므로 비워 둔다(저장하면 숫자로 덮인다)
    capacity: cap ? cap[1] : '',
    amenities: Array.isArray(f.amenities) ? f.amenities.filter((a: string) => AMENITIES.includes(a)) : [],
    hiddenReason: f.introHiddenAt ? f.introHiddenReason ?? undefined : undefined,
  };
};

export function PartnerFacilityPage() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>('loading');
  const [list, setList] = useState<MyFacility[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ intro: '', religion: '', capacity: '', amenities: [] });
  const [errors, setErrors] = useState<{ intro?: string; capacity?: string; religion?: string }>({});
  const [saving, setSaving] = useState(false);
  const [failText, setFailText] = useState<string | null>(null);
  const toast = useRdToast();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await partnerApi<any[]>('/api/partner/facilities');
        if (!alive) return;
        const mapped = (Array.isArray(r.data) ? r.data : []).map(toFacility);
        setList(mapped);
        setSel((cur) => (cur && mapped.some((f) => f.id === cur) ? cur : mapped[0]?.id ?? null));
        setPhase('ready');
      } catch (e) {
        if (alive && !(e as { expired?: boolean }).expired) setPhase('fail');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const fac = list.find((f) => f.id === sel) ?? list[0] ?? null;

  // 시설을 바꾸면 그 시설의 저장된 값으로 되돌린다
  useEffect(() => {
    if (fac) setDraft(draftOf(fac));
    setErrors({});
    setFailText(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fac?.id]);

  const dirty = !!fac && JSON.stringify(draft) !== JSON.stringify(draftOf(fac));

  const save = async () => {
    if (!fac) return;
    const next: typeof errors = {};
    const blocked = draft.intro.trim() ? blockedIntroMessage(draft.intro) : null;
    if (blocked) next.intro = blocked; // 저장 때 막는 것: 전화번호 모양 · 홈페이지 · 카톡·카카오·오픈채팅(01-05 §14-5)
    if (draft.capacity.trim() && !/^[0-9]+$/.test(draft.capacity.trim())) next.capacity = '수용 규모는 숫자로 입력해주세요.';
    setErrors(next);
    setFailText(null);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    try {
      // 비어 있는 종교·수용 규모는 보내지 않는다(서버가 목록 밖 값·0을 거절한다). 소개 글은 비워서 지울 수 있다.
      const r = await partnerApi<any>(`/api/partner/facilities/${encodeURIComponent(fac.id)}`, {
        method: 'PATCH',
        body: {
          intro: draft.intro.trim(),
          ...(draft.religion ? { religion: draft.religion } : {}),
          ...(draft.capacity.trim() ? { capacity: draft.capacity.trim() } : {}),
          amenities: draft.amenities,
        },
      });
      const updated = toFacility({ ...r.data, tags: r.data.tags ?? [] });
      setList((all) => all.map((f) => (f.id === updated.id ? updated : f)));
      setDraft(draftOf(updated));
      toast.show('저장했습니다. 유족 화면에 바로 반영됩니다.');
    } catch (e) {
      if ((e as { expired?: boolean }).expired) return;
      if (e instanceof PartnerApiError && Object.keys(e.fieldErrors).length > 0) {
        const fe = e.fieldErrors;
        setErrors({ intro: fe.intro, capacity: fe.capacity, religion: fe.religion });
        if (fe.amenities) setFailText(fe.amenities);
      } else {
        setFailText(e instanceof PartnerApiError && e.message ? e.message : NET_ERROR);
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleAmenity = (a: string) =>
    setDraft((d) => ({ ...d, amenities: d.amenities.includes(a) ? d.amenities.filter((x) => x !== a) : [...d.amenities, a] }));

  let body: React.ReactNode;
  if (phase === 'loading') body = <p className="rd-pt-line" role="status">불러오는 중…</p>;
  else if (phase === 'fail') body = <p className="rd-pt-line rd-pt-line--err" role="alert">불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>;
  else if (!fac) {
    // 빈 화면 문구는 코드 그대로 — 메뉴가 갈려 "위에서"가 어긋나지만 그대로(2026-10-19 개발자 "지금대로", §14-8)
    body = (
      <RdState kind="empty" title="아직 연동된 시설이 없습니다. 위에서 검색 후 연동을 신청해주세요." link={<RdTextLink href={PV_PARTNER.link} onClick={(e) => { e.preventDefault(); navigate(PV_PARTNER.link); }}>시설 연동</RdTextLink>} />
    );
  } else {
    body = (
      <>
        {list.length > 1 && (
          <div className="rd-pt-factabs" role="tablist" aria-label="내 시설 고르기">
            {list.map((f) => (
              <button key={f.id} type="button" role="tab" aria-selected={f.id === fac.id} className="rd-pt-factab" onClick={() => setSel(f.id)}>
                {f.name}
              </button>
            ))}
          </div>
        )}
        <article className="rd-pt-fac">
          <div className="rd-pt-fac__head">
            <span className="rd-pt-fac__region">{fac.region}</span>
            <h3 className="rd-pt-fac__name">{fac.name}</h3>
          </div>

          <section className="rd-pt-facsec" aria-labelledby="fd-pub">
            <h4 className="rd-pt-facsec__title" id="fd-pub">공공 데이터 기준 정보</h4>
            <dl className="rd-pt-dl">
              {[
                ['시설명', fac.name], ['종류', fac.kind], ['주소', fac.address], ['전화', fac.phone], ['운영주체', fac.owner],
              ].map(([k, v]) => (
                <div className="rd-pt-dl__row" key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <p className="rd-pt-facsec__note">
              공공 데이터 기준 · 고치려면 <a className="rd-link rd-pt-inlinelink" href={`mailto:${CONTACT_EMAIL}`}><span>문의</span></a>
            </p>
          </section>

          <section className="rd-pt-facsec" aria-labelledby="fd-edit">
            <h4 className="rd-pt-facsec__title" id="fd-edit">고칠 수 있는 정보</h4>
            {fac.hiddenReason && (
              <RdNotice tone="caution" title={`운영자가 소개 글을 숨겼습니다. (숨긴 사유: ${INTRO_HIDE_LABEL[fac.hiddenReason]})`}>
                소개 글을 고쳐서 저장하면 숨김이 풀리고 다시 바로 반영됩니다.
              </RdNotice>
            )}
            <div className="rd-pt-facform">
              <RdField label="소개 글" error={errors.intro}>
                {(p) => (
                  <RdTextarea
                    {...p}
                    rows={4}
                    maxLength={INTRO_MAX}
                    value={draft.intro}
                    onChange={(e) => {
                      setDraft((d) => ({ ...d, intro: e.target.value }));
                      setErrors((er) => ({ ...er, intro: undefined }));
                    }}
                  />
                )}
              </RdField>
              <div className="rd-pt-grid2 rd-pt-grid2--wide">
                <RdField label="종교" error={errors.religion}>
                  {(p) => (
                    <RdSelect {...p} value={draft.religion} onChange={(e) => setDraft((d) => ({ ...d, religion: e.target.value }))}>
                      {!RELIGIONS.includes(draft.religion) && <option value="">선택</option>}
                      {RELIGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                    </RdSelect>
                  )}
                </RdField>
                <RdField label="수용 규모" error={errors.capacity}>
                  {(p) => (
                    <div className="rd-pt-unit">
                      <RdInput
                        {...p}
                        inputMode="numeric"
                        value={draft.capacity}
                        onChange={(e) => {
                          setDraft((d) => ({ ...d, capacity: e.target.value }));
                          setErrors((er) => ({ ...er, capacity: undefined }));
                        }}
                      />
                      <span>명</span>
                    </div>
                  )}
                </RdField>
              </div>
              <fieldset className="rd-pt-amen">
                <legend className="rd-field__label">부대시설</legend>
                <div className="rd-pt-amen__list">
                  {AMENITIES.map((a) => (
                    <RdCheck key={a} label={a} checked={draft.amenities.includes(a)} onChange={() => toggleAmenity(a)} />
                  ))}
                </div>
              </fieldset>
            </div>
            {failText && <p className="rd-field__error" role="alert">{failText}</p>}
            <RdButtonRow place="screen">
              <RdButton kind="secondary" disabled={!dirty || saving} onClick={() => { setDraft(draftOf(fac)); setErrors({}); setFailText(null); }}>취소</RdButton>
              <RdButton busy={saving} busyText="저장 중…" onClick={save}>저장</RdButton>
            </RdButtonRow>
          </section>

          <section className="rd-pt-facsec" aria-labelledby="fd-photo">
            <div className="rd-pt-facsec__titlerow">
              <h4 className="rd-pt-facsec__title" id="fd-photo">사진</h4>
              <RdBadge kind="state">결정 대기</RdBadge>
            </div>
            <div className="rd-pt-photoslot" role="img" aria-label="사진 칸 (비어 있음)"><IconImage size={26} /></div>
          </section>
        </article>
      </>
    );
  }

  return (
    <PartnerShellFor current="facility">
      <PartnerMain>
        <PartnerTitle>내 시설 정보</PartnerTitle>
        {body}
      </PartnerMain>
      {toast.node}
    </PartnerShellFor>
  );
}
