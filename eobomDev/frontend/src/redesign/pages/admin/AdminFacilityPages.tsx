import React, { useEffect, useState } from 'react';
import { RdButton } from '../../parts/RdButtons';
import { RdConfirmDialog, RdDangerDialog, RdDialog, useRdToast } from '../../parts/RdModal';
import { RdField, RdRadioGroup } from '../../parts/RdInputs';
import { RdState } from '../../parts/RdState';
import { StatusText } from '../partner/partnerCommon';
import { phoneText } from '../partner/partnerApi';
import { AdminShellFor, AdminTitle } from './AdminShell';
import {
  AdminBackLink, AdminDetailCard, AdminFilterRow, AdminKv, AdminListScreen, AdminNote, AdminPager, AdminRowText, AdminViewNotice,
  ReasonDialog, type AdminPhase,
} from './AdminKit';
import { adminApi, failText } from './adminApi';
import {
  CONSULT_CHANNEL_LABEL, CONSULT_FILTER, CONSULT_STATUS_LABEL, CONSULT_STATUS_TONE, EXPERT_CATEGORY_LABEL, INTRO_HIDE_LABEL,
  LEAD_FILTER, LEAD_LABEL, LEAD_TONE, LEAD_TYPE_LABEL, LOST_REASON_LABEL, ADMIN_PAGE_SIZE, ymd, ymdHm,
  type ConsultAdminRow, type FacilityAdminRow, type LeadAdminRow, type LeadStatus,
} from './adminLabels';
import { useAdminList } from './useAdminData';

// 8단계 묶음 13 · 시설·상담 묶음 — 전체 시설(소개 글 숨김) · 업체 문의 · 상담 신청. 정본: 01-05 §14-5·§14-9 · 02-03 §7.4 · 판 6-16·6-17·6-23.
// 서버: GET /admin/facilities(+/:id) · PATCH …/intro-hide · …/intro-unhide / GET /admin/leads · PATCH …/billable / GET /admin/consult-requests.
// 🔄 10-8: 실서버 연결 — 업체 문의·상담 신청·시설 카드는 서버가 쪽을 나눠 준다(문의·상담 20건, 시설 카드 9개). 처리가 끝나면 다시 받는다.

// ───────────── 전체 시설 ─────────────
/** 전체 시설 카드는 한 쪽 9개(3×3) — 01-05 §14-9. */
const FACILITY_PAGE_SIZE = 9;

interface FacilityListRow {
  id: string;
  name: string;
  type: string;
  location: string;
  linked: boolean;
  introHidden: boolean;
}
const mapFacilityList = (rows: any[]): FacilityListRow[] =>
  rows.map((r) => ({ id: r.id, name: r.name, type: r.type ?? '', location: r.location ?? '', linked: !!r.linked, introHidden: !!r.introHiddenAt }));

const toFacilityDetail = (r: any): FacilityAdminRow => ({
  id: r.id,
  name: r.name,
  type: r.type ?? '',
  location: r.location ?? '',
  linked: !!r.linked,
  partnerName: r.partnerName ?? null,
  religion: r.religion ?? '',
  capacity: r.guests ?? '',
  amenities: Array.isArray(r.amenities) ? r.amenities : [],
  intro: r.intro ?? null,
  introHidden: r.introHiddenAt ? { at: r.introHiddenAt, reason: r.introHiddenReason, note: r.introHiddenNote ?? null } : null,
});

const badgeOf = (f: { linked: boolean; introHidden: unknown }) =>
  f.introHidden ? { tone: 'faint' as const, text: '숨김됨' } : f.linked ? { tone: 'done' as const, text: '연동됨' } : { tone: 'faint' as const, text: '미연동' };

const hiddenLine = (f: FacilityAdminRow) =>
  f.introHidden ? `숨긴 사유: ${INTRO_HIDE_LABEL[f.introHidden.reason] ?? f.introHidden.reason}${f.introHidden.note ? ` (${f.introHidden.note})` : ''}` : null;

type FacilityDlg = { kind: 'hide' | 'unhide'; id: string; name: string } | null;

export function AdminFacilitiesPage() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [dlg, setDlg] = useState<FacilityDlg>(null);
  const [version, setVersion] = useState(0); // 숨기기·되돌리기 뒤 상세·목록을 다시 받는다
  const toast = useRdToast();
  const qs = new URLSearchParams({ page: String(page), pageSize: String(FACILITY_PAGE_SIZE) });
  if (q) qs.set('q', q);
  // version은 주소에 싣지 않고 reload로 다시 받는다
  const { rows, meta, phase, reload, reset } = useAdminList(`/api/admin/facilities?${qs.toString()}`, mapFacilityList);

  const done = (msg: string) => {
    setDlg(null);
    toast.show(msg);
    setVersion((v) => v + 1);
    reload();
  };

  const dialogs = (
    <>
      {toast.node}
      {dlg?.kind === 'hide' && (
        <HideIntroDialog
          name={dlg.name}
          onClose={() => setDlg(null)}
          onSubmit={async (reason, note) => {
            try {
              await adminApi(`/api/admin/facilities/${encodeURIComponent(dlg.id)}/intro-hide`, { method: 'PATCH', body: { reason, note } });
            } catch (e) {
              return failText(e);
            }
            done('소개 글을 숨겼습니다.');
          }}
        />
      )}
      {dlg?.kind === 'unhide' && (
        <ReasonDialog
          eyebrow={`${dlg.name} 소개 글`}
          title="되돌리기"
          desc="사유를 입력해 주세요(운영 기록에 남습니다). 되돌리면 소개 글이 유족 화면에 다시 보입니다."
          label="되돌리는 사유"
          onClose={() => setDlg(null)}
          onSubmit={async (t) => {
            try {
              await adminApi(`/api/admin/facilities/${encodeURIComponent(dlg.id)}/intro-unhide`, { method: 'PATCH', body: { reason: t } });
            } catch (e) {
              return failText(e);
            }
            done('소개 글을 되돌렸습니다.');
          }}
        />
      )}
    </>
  );

  const paging = { page: meta.page, total: meta.totalPages, count: meta.count, onChange: (p: number) => { reset(); setPage(p); } };

  // 시설을 고르면 목록 380 + 상세(판 6-16 "전체 시설 상세"), 아직 안 골랐으면 카드 격자 3열
  if (pickedId) {
    return (
      <AdminListScreen
        current="facilities"
        title="전체 시설"
        phase={phase}
        paging={paging}
        initialId={pickedId}
        above={<AdminBackLink onClick={() => setPickedId(null)}>전체 시설 카드로</AdminBackLink>}
        resetKey={q}
        items={rows.map((f) => {
          const b = badgeOf(f);
          return { id: f.id, node: <AdminRowText top={f.name} tone={b.tone} status={b.text} lines={[`${f.type} · ${f.location}`]} /> };
        })}
        renderDetail={(id) => <FacilityDetail key={`${id}-${version}`} id={id} onDlg={(kind, name) => setDlg({ kind, id, name })} />}
        emptyTitle="해당하는 시설이 없습니다."
        extra={dialogs}
      />
    );
  }

  return (
    <AdminShellFor current="facilities">
      <div className="rd-ad-screen">
        <AdminTitle>
          전체 시설 <span className="rd-pt-count">총 {phase === 'ready' ? meta.count : 0}건</span>
        </AdminTitle>
        <div className="rd-ad-filters">
          <AdminFilterRow search={q} onSearch={(v) => { reset(); setQ(v); setPage(1); }} searchLabel="시설명 검색" placeholder="시설명 검색 (예: OO장례식장)" />
        </div>
        <AdminViewNotice view={phase} />
        {phase === 'ready' && rows.length === 0 ? (
          <RdState kind="empty" title="해당하는 시설이 없습니다." />
        ) : (
          phase === 'ready' && (
            <>
              <ul className="rd-ad-cards">
                {rows.map((f) => {
                  const b = badgeOf(f);
                  return (
                    <li key={f.id}>
                      <button type="button" className="rd-ad-card" onClick={() => setPickedId(f.id)}>
                        <span className="rd-ad-card__top">
                          <b>{f.name}</b>
                          <StatusText tone={b.tone}>{b.text}</StatusText>
                        </span>
                        <span className="rd-ad-card__line">{f.type}</span>
                        <span className="rd-ad-card__line">{f.location}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <AdminPager page={meta.page} total={meta.totalPages} count={meta.count} onChange={paging.onChange} />
            </>
          )
        )}
        {dialogs}
      </div>
    </AdminShellFor>
  );
}

/** 고른 시설의 상세 — 서버에서 한 건을 받는다(GET /admin/facilities/:id). 소개 글은 이 응답에만 있다. */
function FacilityDetail({ id, onDlg }: { id: string; onDlg: (kind: 'hide' | 'unhide', name: string) => void }) {
  const [f, setF] = useState<FacilityAdminRow | null>(null);
  const [phase, setPhase] = useState<AdminPhase>('loading');
  useEffect(() => {
    let alive = true;
    adminApi<any>(`/api/admin/facilities/${encodeURIComponent(id)}`)
      .then((r) => {
        if (!alive) return;
        setF(toFacilityDetail(r.data));
        setPhase('ready');
      })
      .catch((e) => alive && !(e as { expired?: boolean }).expired && setPhase('fail'));
    return () => {
      alive = false;
    };
  }, [id]);

  if (phase !== 'ready' || !f) return <AdminViewNotice view={phase} />;
  const b = badgeOf(f);
  return (
    <AdminDetailCard title={f.name} tone={b.tone} status={b.text}>
      <AdminKv
        rows={[
          ['종류', f.type],
          ['주소', f.location],
          ['연동 사업자', f.partnerName ?? '—'],
          ['종교', f.religion],
          ['수용 규모', f.capacity],
          ['부대시설', f.amenities.length ? f.amenities.join(' · ') : '—'],
        ]}
      />
      {/* 연동하지 않아 소개 글이 없는 시설은 소개 글 줄·[숨기기]를 그리지 않는다(01-05 §14-5 ③) */}
      {f.linked && f.intro && (
        <>
          <div className="rd-ad-intro">
            <h3 className="rd-ad-intro__title">소개 글</h3>
            <p className="rd-pt-detail__msg">{f.intro}</p>
          </div>
          {f.introHidden && <AdminNote label={hiddenLine(f) ?? ''}>{ymd(f.introHidden.at)}에 숨김. 유족 화면에서는 소개 칸이 보이지 않습니다.</AdminNote>}
          <div className="rd-ad-actions">
            <span className="rd-ad-actions__gap" />
            {f.introHidden ? (
              <RdButton place="row" onClick={() => onDlg('unhide', f.name)}>되돌리기</RdButton>
            ) : (
              <RdButton kind="danger" place="row" onClick={() => onDlg('hide', f.name)}>숨기기</RdButton>
            )}
          </div>
        </>
      )}
    </AdminDetailCard>
  );
}

/** 소개 글 숨기기 — 사유 고르기(필수) 3개 + 덧붙일 말(선택). 안 고르면 창 안 오류 글. "기타" 없음("3개만" 규칙을 화면이 지킨다). 위험 버튼. */
function HideIntroDialog({ name, onClose, onSubmit }: { name: string; onClose: () => void; onSubmit: (reason: string, note: string) => Promise<string | void> }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!reason) return setError('사유를 골라야 처리할 수 있습니다.');
    setBusy(true);
    const refused = await onSubmit(reason, note.trim());
    setBusy(false);
    if (typeof refused === 'string') setError(refused);
  };
  return (
    <RdDialog
      form
      width={560}
      danger
      eyebrow={`${name} 소개 글`}
      title="숨기기"
      onClose={() => !busy && onClose()}
      closeX
      footer={
        <>
          <RdButton kind="secondary" place="dialog" disabled={busy} onClick={onClose}>취소</RdButton>
          <RdButton kind="danger" place="dialog" busy={busy} busyText="처리 중…" onClick={submit}>숨기기</RdButton>
        </>
      }
    >
      <div className="rd-pt-dlgbody">
        <p className="rd-dialog__desc">숨기면 유족 화면에서 소개 칸이 사라집니다. 사업자가 고쳐 저장하면 숨김이 풀립니다.</p>
        <RdRadioGroup
          legend="숨기는 사유"
          name="intro-hide-reason"
          value={reason}
          options={Object.entries(INTRO_HIDE_LABEL).map(([value, label]) => ({ value, label }))}
          onChange={(v) => { setReason(v); setError(null); }}
        />
        {error && <p className="rd-field__error" role="alert">{error}</p>}
        <RdField label="덧붙일 말" optional>
          {(p) => <textarea {...p} className="rd-input rd-input--area" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />}
        </RdField>
      </div>
    </RdDialog>
  );
}

// ───────────── 업체 문의 ─────────────
const toLead = (r: any): LeadAdminRow => {
  const history: any[] = Array.isArray(r.statusHistory) ? r.statusHistory : [];
  const lostEntry = [...history].reverse().find((h) => h?.status === 'LOST');
  return {
    id: r.id,
    leadNo: r.leadNo,
    type: r.type,
    status: r.status as LeadStatus,
    facilityName: r.facility?.name ?? '',
    partnerName: r.partner?.companyName ?? null,
    applicantName: r.applicantName ?? '',
    applicantPhone: phoneText(r.applicantPhone),
    message: r.payload?.message ?? null,
    lostReason: r.lostReason ?? null,
    lostNote: lostEntry?.note ?? null,
    billable: !!r.billable,
    createdAt: r.createdAt,
  };
};
const mapLeads = (rows: any[]) => rows.map(toLead);

export function AdminLeadsPage() {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ page: String(page), pageSize: String(ADMIN_PAGE_SIZE) });
  if (status) qs.set('status', status);
  if (q) qs.set('q', q);
  const { rows, meta, phase, reload, reset } = useAdminList(`/api/admin/leads?${qs.toString()}`, mapLeads);
  const [dlg, setDlg] = useState<{ kind: 'invalid' | 'billable'; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useRdToast();

  const find = (id: string) => rows.find((r) => r.id === id)!;

  const detail = (id: string) => {
    const r = find(id);
    const canBill = r.status === 'CONVERTED' && !r.billable;
    return (
      <AdminDetailCard title={r.leadNo} tone={LEAD_TONE[r.status]} status={LEAD_LABEL[r.status]}>
        <AdminKv
          rows={[
            ['시설', r.facilityName],
            ['유형', LEAD_TYPE_LABEL[r.type] ?? r.type],
            ['신청자', `${r.applicantName} · ${r.applicantPhone}`],
            ['문의 내용', r.message ?? '—'],
            ...(r.status === 'LOST' && r.lostReason
              ? ([['무산 사유', `${LOST_REASON_LABEL[r.lostReason] ?? r.lostReason}${r.lostNote ? ` — ${r.lostNote}` : ''}`]] as [string, React.ReactNode][])
              : []),
            ['접수', ymdHm(r.createdAt)],
          ]}
        />
        {r.billable && <AdminNote label="청구 대상:">확정되었습니다.</AdminNote>}
        <div className="rd-ad-actions">
          <span className="rd-ad-actions__gap" />
          <RdButton kind="danger" place="row" disabled={r.status === 'INVALID' || r.billable} onClick={() => setDlg({ kind: 'invalid', id: r.id })}>무효 처리</RdButton>
          <RdButton
            place="row"
            disabled={!canBill}
            disabledReason={!canBill && !r.billable ? '성사된 문의만 확정할 수 있습니다.' : undefined}
            onClick={() => setDlg({ kind: 'billable', id: r.id })}
          >
            청구 대상 확정
          </RdButton>
        </div>
      </AdminDetailCard>
    );
  };

  const act = async (id: string, action: 'INVALID' | 'CONFIRM', okMsg: string) => {
    setBusy(true);
    try {
      await adminApi(`/api/admin/leads/${encodeURIComponent(id)}/billable`, { method: 'PATCH', body: { action } });
      toast.show(okMsg);
      reload();
    } catch (e) {
      const m = failText(e);
      if (m) toast.show(m, 'warn');
    } finally {
      setBusy(false);
      setDlg(null);
    }
  };

  const target = dlg ? rows.find((r) => r.id === dlg.id) ?? null : null;
  return (
    <AdminListScreen
      current="leads"
      title="업체 문의"
      phase={phase}
      paging={{ page: meta.page, total: meta.totalPages, count: meta.count, onChange: (p) => { reset(); setPage(p); } }}
      resetKey={`${status}|${q}`}
      filters={
        <AdminFilterRow
          search={q}
          onSearch={(v) => { reset(); setQ(v); setPage(1); }}
          searchLabel="리드 번호 검색"
          placeholder="리드 번호 검색 (예: EB-261023-0004)"
          select={status}
          onSelect={(v) => { reset(); setStatus(v); setPage(1); }}
          options={LEAD_FILTER}
          selectLabel="문의 상태"
        />
      }
      items={rows.map((r) => ({
        id: r.id,
        node: <AdminRowText top={r.leadNo} tone={LEAD_TONE[r.status]} status={LEAD_LABEL[r.status]} lines={[`${LEAD_TYPE_LABEL[r.type] ?? r.type} · ${r.facilityName}`, `${r.applicantName} · ${r.applicantPhone}`, r.message]} />,
      }))}
      renderDetail={detail}
      emptyTitle="해당하는 업체 문의가 없습니다."
      extra={
        <>
          {toast.node}
          {target && dlg?.kind === 'invalid' && (
            <RdDangerDialog
              title="무효 처리"
              desc={`${target.leadNo}을 허수·중복·장난으로 확정합니다. 무효 처리한 문의는 되돌릴 수 없고 청구 대상에서 빠집니다.`}
              doLabel="무효 처리"
              busyText="처리 중…"
              busy={busy}
              onCancel={() => setDlg(null)}
              onDo={() => act(target.id, 'INVALID', '무효 처리했습니다.')}
            />
          )}
          {target && dlg?.kind === 'billable' && (
            <RdConfirmDialog
              title="청구 대상으로 확정할까요?"
              desc={`${target.leadNo} · ${target.facilityName}. 확정해도 금액은 정해지지 않습니다. 금액은 정산 단계에서 정해집니다.`}
              keepLabel="취소"
              doLabel="확정"
              onKeep={() => setDlg(null)}
              onDo={() => act(target.id, 'CONFIRM', '청구 대상으로 확정했습니다.')}
            />
          )}
        </>
      }
    />
  );
}

// ───────────── 상담 신청(조회만) ─────────────
const toConsult = (r: any): ConsultAdminRow => ({
  id: r.id,
  consultNo: r.requestNo,
  status: r.status,
  applicantName: r.applicantName ?? null,
  applicantPhone: phoneText(r.applicantPhone),
  channel: r.channel,
  kind: r.contextType === 'PRE_DEATH' ? '생전 상담' : '사후 상담',
  expertName: r.expert?.name ?? '',
  expertCategory: r.expert?.category ?? r.categorySnapshot,
  content: r.content ?? '',
  createdAt: r.createdAt,
});
const mapConsults = (rows: any[]) => rows.map(toConsult);

export function AdminConsultsPage() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ page: String(page), pageSize: String(ADMIN_PAGE_SIZE) });
  if (status) qs.set('status', status);
  const { rows, meta, phase, reset } = useAdminList(`/api/admin/consult-requests?${qs.toString()}`, mapConsults);
  return (
    <AdminListScreen
      current="consults"
      title="상담 신청"
      phase={phase}
      paging={{ page: meta.page, total: meta.totalPages, count: meta.count, onChange: (p) => { reset(); setPage(p); } }}
      resetKey={status}
      filters={<AdminFilterRow select={status} onSelect={(v) => { reset(); setStatus(v); setPage(1); }} options={CONSULT_FILTER} selectLabel="상담 상태" />}
      items={rows.map((r) => ({
        id: r.id,
        node: (
          <AdminRowText
            top={r.applicantName ?? '(비회원)'}
            tone={CONSULT_STATUS_TONE[r.status]}
            status={CONSULT_STATUS_LABEL[r.status] ?? r.status}
            lines={[`${r.applicantPhone} · ${CONSULT_CHANNEL_LABEL[r.channel] ?? r.channel} · ${r.kind}`, `${r.expertName} (${EXPERT_CATEGORY_LABEL[r.expertCategory] ?? r.expertCategory})`]}
          />
        ),
      }))}
      renderDetail={(id) => {
        const r = rows.find((c) => c.id === id)!;
        return (
          <AdminDetailCard title={r.consultNo} tone={CONSULT_STATUS_TONE[r.status]} status={CONSULT_STATUS_LABEL[r.status] ?? r.status}>
            <AdminKv
              rows={[
                ['신청자', r.applicantName ?? '(비회원)'],
                ['전화', r.applicantPhone],
                ['경로', CONSULT_CHANNEL_LABEL[r.channel] ?? r.channel],
                ['구분', r.kind],
                ['전문가', `${r.expertName} (${EXPERT_CATEGORY_LABEL[r.expertCategory] ?? r.expertCategory})`],
                ['상담 내용', r.content],
                ['접수', ymdHm(r.createdAt)],
              ]}
            />
            <AdminNote>상담 신청은 조회만 합니다. 처리는 전문가가 합니다.</AdminNote>
          </AdminDetailCard>
        );
      }}
      emptyTitle="해당하는 상담 신청이 없습니다."
    />
  );
}
