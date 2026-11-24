import React, { useEffect, useState } from 'react';
import { AddressSearchModal } from '../../../components/AddressSearchModal';
import { RdBadge, RdButton, RdButtonRow } from '../../parts/RdButtons';
import { RdCheck, RdField, RdInput, RdTextarea } from '../../parts/RdInputs';
import { useRdToast } from '../../parts/RdModal';
import { IconSearch } from '../../parts/icons';
import { ExpertShellFor, PartnerMain } from './partnerCommon';
import { PartnerTitle } from './PartnerShell';
import { errText, partnerApi, phoneText } from './partnerApi';
import {
  EXPERT_CATEGORIES, EXPERT_STATUS_BADGE, EXPERT_STATUS_LABEL, INTRO_MAX, blockedIntroMessage,
  type ExpertStatus,
} from './partnerData';

// 8단계 묶음 11 · /preview/partner/expert/profile(내 프로필) · /preview/partner/expert/ads(유료 상담·광고 자리). 정본: 02-03 §7.3-1 · §5.3 · 판 6-11 · 6-12.
// 맨 위 상태 딱지(심사 대기 · 승인됨 · 반려됨, 테두리) → 보기만: 전문 분야 · 자격증 등록번호 → 입력 칸: 연락처 · 사무실 주소([주소 검색]) · 소개(여러 줄)
// → 맨 아래 "소비자 화면 공개" 체크 칸(승인됨일 때만 보임) → [저장]. 자격 정보(직역·성명·번호·등록 기관)는 못 고친다.
// 🔴 판 6-11 "심사 대기" 화면·6-12 "반려됨" 카드는 따로 만들지 않는다(02-03 §7.3-1 ✅ 10-21) — 로그인 중 상태가 바뀐 드문 경우만 딱지로 보인다.
// 🔄 10-7: 실서버 연결 — GET·PATCH /api/expert/me. 주소 검색 = 지금 AddressSearchModal.

type Phase = 'loading' | 'ready' | 'fail';
const EMPTY = { contactPhone: '', officeAddress: '', bio: '', isPublished: false };
type Form = typeof EMPTY;
type Fixed = { category: string; licenseNo: string; status: ExpertStatus };

const toForm = (d: any): Form => ({
  contactPhone: phoneText(d.contactPhone),
  officeAddress: d.officeAddress ?? '',
  bio: d.bio ?? '',
  isPublished: !!d.isPublished,
});
const toFixed = (d: any): Fixed => ({ category: d.category, licenseNo: d.licenseNo, status: d.status as ExpertStatus });

export function ExpertProfilePage() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [fixed, setFixed] = useState<Fixed>({ category: '', licenseNo: '', status: 'PENDING' });
  const [saved, setSaved] = useState<Form>(EMPTY);
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<'contactPhone' | 'bio', string>>>({});
  const [saving, setSaving] = useState(false);
  const [searching, setSearching] = useState(false);
  const [failText, setFailText] = useState<string | null>(null);
  const toast = useRdToast();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await partnerApi<any>('/api/expert/me');
        if (!alive) return;
        setFixed(toFixed(r.data));
        const f = toForm(r.data);
        setSaved(f);
        setForm(f);
        setPhase('ready');
      } catch (e) {
        if (alive && !(e as { expired?: boolean }).expired) setPhase('fail');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const status: ExpertStatus = fixed.status;
  const showForm = phase === 'ready';

  const setText = (k: 'contactPhone' | 'officeAddress' | 'bio') => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    // 서버 규칙(expertController.ts updateMe): 연락처는 숫자 9~11자리(utils/phone.ts) · 소개 글은 전화번호·링크·카톡 안내를 저장 때 막는다(사업자와 같은 규칙)
    const digits = form.contactPhone.replace(/[^0-9]/g, '');
    if (form.contactPhone.trim() && (digits.length < 9 || digits.length > 11)) next.contactPhone = '연락처는 숫자 9~11자리여야 합니다.';
    const blocked = form.bio.trim() ? blockedIntroMessage(form.bio) : null;
    if (blocked) next.bio = blocked.replace('소개 글', '소개');
    setErrors(next);
    setFailText(null);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    try {
      // 공개 칸은 승인됨일 때만 보이고 보낸다(서버도 미승인의 공개 켜기를 거절한다)
      const r = await partnerApi<any>('/api/expert/me', {
        method: 'PATCH',
        body: {
          contactPhone: form.contactPhone.trim(),
          officeAddress: form.officeAddress.trim(),
          bio: form.bio.trim(),
          ...(status === 'APPROVED' ? { isPublished: form.isPublished } : {}),
        },
      });
      setFixed(toFixed(r.data));
      const f = toForm(r.data);
      setSaved(f);
      setForm(f);
      toast.show('저장했습니다.');
    } catch (err) {
      if (!(err as { expired?: boolean }).expired) setFailText(errText(err));
    } finally {
      setSaving(false);
    }
  };

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const category = EXPERT_CATEGORIES.find((c) => c.value === fixed.category)?.label ?? fixed.category;

  return (
    <ExpertShellFor current="profile">
      <PartnerMain>
        {/* 상태 딱지는 입력 박스의 오른쪽 위 바깥(제목 줄 오른쪽 끝 = 박스 오른쪽 끝) */}
        <div className="rd-pt-profilehead">
          <PartnerTitle aside={showForm ? <RdBadge kind={EXPERT_STATUS_BADGE[status]}>{EXPERT_STATUS_LABEL[status]}</RdBadge> : undefined}>내 프로필</PartnerTitle>
        </div>
        {phase === 'loading' && <p className="rd-pt-line" role="status">불러오는 중…</p>}
        {phase === 'fail' && <p className="rd-pt-line rd-pt-line--err" role="alert">불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>}
        {showForm && (
          <form className="rd-pt-card rd-pt-card--form" onSubmit={save} noValidate>
            <section className="rd-pt-sec">
              <h2 className="rd-pt-sec__title">자격 정보</h2>
              <dl className="rd-pt-dl">
                {[['전문 분야', category], ['자격증 등록번호', fixed.licenseNo]].map(([k, v]) => (
                  <div className="rd-pt-dl__row" key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="rd-pt-sec">
              <h2 className="rd-pt-sec__title">연락처·소개</h2>
              <RdField label="연락처" error={errors.contactPhone}>
                {(p) => <RdInput {...p} type="tel" value={form.contactPhone} onChange={setText('contactPhone')} />}
              </RdField>
              <RdField label="사무실 주소" optional>
                {(p) => (
                  <div className="rd-pt-addr">
                    <RdInput {...p} value={form.officeAddress} onChange={setText('officeAddress')} />
                    <RdButton kind="secondary" place="row" onClick={() => setSearching(true)}>
                      <span className="rd-pt-addr__btn"><IconSearch size={18} />주소 검색</span>
                    </RdButton>
                  </div>
                )}
              </RdField>
              <RdField label="소개" optional error={errors.bio}>
                {(p) => <RdTextarea {...p} rows={5} maxLength={INTRO_MAX} value={form.bio} onChange={setText('bio')} />}
              </RdField>
              {status === 'APPROVED' && (
                <RdCheck
                  label="소비자 화면 공개"
                  checked={form.isPublished}
                  onChange={() => setForm((f) => ({ ...f, isPublished: !f.isPublished }))}
                />
              )}
            </section>
            {failText && <p className="rd-field__error" role="alert">{failText}</p>}
            <RdButtonRow place="screen">
              <RdButton type="submit" disabled={!dirty} busy={saving} busyText="저장 중…">저장</RdButton>
            </RdButtonRow>
          </form>
        )}
      </PartnerMain>
      {toast.node}
      {searching && (
        <AddressSearchModal
          onSelect={(a) => setForm((f) => ({ ...f, officeAddress: a.roadAddress || a.jibunAddress }))}
          onClose={() => setSearching(false)}
        />
      )}
    </ExpertShellFor>
  );
}

export function ExpertAdsPage() {
  return (
    <ExpertShellFor current="ads">
      <PartnerMain>
        <PartnerTitle>유료 상담·광고</PartnerTitle>
        {/* 판 6-12: 자물쇠 그림 48 + 제목 "준비 중" 한 장. 칸·금액 없음. 🔒 02-03 §2.2 결제 연동 = 사장님 승인 */}
        <div className="rd-pt-soon" role="status">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="1" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          <h2 className="rd-pt-soon__title">준비 중</h2>
        </div>
      </PartnerMain>
    </ExpertShellFor>
  );
}
