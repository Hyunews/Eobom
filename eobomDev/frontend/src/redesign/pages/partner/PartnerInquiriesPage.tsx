import React, { useCallback, useEffect, useState } from 'react';
import { RdButton, RdButtonRow } from '../../parts/RdButtons';
import { RdField, RdRadioGroup, RdSelect } from '../../parts/RdInputs';
import { RdDialog, RdAlertDialog } from '../../parts/RdModal';
import { RdPager } from '../../parts/RdCards';
import { RdState } from '../../parts/RdState';
import { IconCheck, IconChevronLeft, IconChevronRight, IconClose } from '../../parts/icons';
import { useIsPhone } from '../../useIsPhone';
import { PartnerMain, PartnerShellFor, StatusText } from './partnerCommon';
import { PartnerTitle } from './PartnerShell';
import { usePartnerSession } from './PartnerSession';
import { errText, partnerApi, phoneText } from './partnerApi';
import {
  LEAD_FILTER, LEAD_STATUS_LABEL, LEAD_STATUS_TONE, LEAD_TYPE_LABEL, LOST_REASONS,
  type LeadItem, type LeadStatus, type LeadType,
} from './partnerData';

// 8단계 묶음 10 · /preview/partner/inquiries — 받은 문의. 정본: 01-05 §14-4 · §4.3 · 판 6-5.
// 데스크톱 = 목록 400 + 고른 건의 상세 카드 / 모바일 = 목록 화면 → 상세 화면(위 되돌아가기 "받은 업체 문의"). 줄 안에서 펼치지 않는다.
// 상세 버튼: 접수·전달됨 = [응답 완료로 표시] / 응답완료 = [무산 처리][성사 처리](보조 왼쪽 · 주 오른쪽, 코드의 성사→무산 순과 반대 — 8단계 #3). 확인 창 없음(2026-10-19 "지금대로").
// 🔄 10-7: 실서버 연결 — GET /api/partner/leads(상태 고르기 · 쪽 넘김, 쪽당 20 = 지금 BizDashboard 값) · PATCH /api/partner/leads/:leadNo/status(무산은 사유 코드 + 기타 글).
// 목록을 부르는 순간 서버가 접수를 전달됨으로 바꾼다(01-05 §4.3) — 받은 응답의 상태를 그대로 보인다.

const PAGE_SIZE = 20;

type Phase = 'loading' | 'ready' | 'fail';

/** 서버 문의 → 화면 줄. 문의 글은 payload.message(지금 BizDashboard와 같다) */
const toLead = (l: any): LeadItem => ({
  leadNo: l.leadNo,
  type: l.type as LeadType,
  status: l.status as LeadStatus,
  facilityName: l.facility?.name ?? '',
  applicantName: l.applicantName ?? '',
  applicantPhone: phoneText(l.applicantPhone),
  message: l.payload?.message || undefined,
});

/** 응답 전 문의 = 접수·전달됨(아직 [응답 완료로 표시]를 안 누른 것). 메뉴 옆 갈색 숫자와 홈 첫 칸이 같은 뜻 */
const isWaiting = (s: LeadStatus) => s === 'REQUESTED' || s === 'NOTIFIED';

export function PartnerInquiriesPage() {
  const phone = useIsPhone();
  const { refreshBadge } = usePartnerSession();
  const [phase, setPhase] = useState<Phase>('loading');
  const [rows, setRows] = useState<LeadItem[]>([]);
  const [count, setCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [filter, setFilter] = useState<'' | LeadStatus>('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [lostFor, setLostFor] = useState<LeadItem | null>(null);
  const [failBox, setFailBox] = useState<{ title: string; desc?: string } | null>(null);
  const [busyNo, setBusyNo] = useState<string | null>(null);

  const load = useCallback(async (p: number, f: '' | LeadStatus) => {
    try {
      const qs = new URLSearchParams({ page: String(p), pageSize: String(PAGE_SIZE) });
      if (f) qs.set('status', f);
      const r = await partnerApi<any[]>(`/api/partner/leads?${qs.toString()}`);
      setRows(Array.isArray(r.data) ? r.data.map(toLead) : []);
      setCount(r.count ?? 0);
      setTotalPages(r.totalPages ?? 1);
      setPhase('ready');
      refreshBadge().catch(() => {});
    } catch (e) {
      if (!(e as { expired?: boolean }).expired) setPhase('fail');
    }
  }, [refreshBadge]);

  useEffect(() => {
    void load(page, filter);
  }, [load, page, filter]);

  const current = rows.find((l) => l.leadNo === selected) ?? null;
  // 데스크톱은 항상 상세 칸에 한 건이 열려 있다. 모바일은 줄을 눌러야 상세 화면으로 간다.
  const shown = phone ? current : (current ?? rows[0] ?? null);

  useEffect(() => {
    if (phone && selected && !rows.some((l) => l.leadNo === selected)) setSelected(null);
  }, [phone, rows, selected]);

  // 응답 완료 · 성사 · 무산. 무산은 사유 코드(+ 기타면 글)를 같이 보낸다(01-05 §4.3). 서버가 허용한 전이만 받는다(409면 서버 글을 알림 창에 보인다).
  const changeStatus = async (lead: LeadItem, next: LeadStatus, lost?: { lostReason: string; note?: string }) => {
    setBusyNo(lead.leadNo);
    try {
      await partnerApi(`/api/partner/leads/${encodeURIComponent(lead.leadNo)}/status`, {
        method: 'PATCH',
        body: { status: next, ...(lost ? { lostReason: lost.lostReason, ...(lost.note ? { note: lost.note } : {}) } : {}) },
      });
      await load(page, filter);
    } catch (e) {
      if (!(e as { expired?: boolean }).expired) {
        const msg = errText(e, '');
        setFailBox({ title: '상태 변경에 실패했습니다.', desc: msg && msg !== '상태 변경에 실패했습니다.' ? msg : undefined });
      }
    } finally {
      setBusyNo(null);
    }
  };

  const body: React.ReactNode = (() => {
    if (phase === 'loading') return <p className="rd-pt-line" role="status">불러오는 중…</p>;
    if (phase === 'fail') return <p className="rd-pt-line rd-pt-line--err" role="alert">불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>;
    if (rows.length === 0) {
      return <RdState kind="empty" title="아직 받은 업체 문의가 없습니다." />;
    }
    const detail = shown && (
      <section className="rd-pt-detail" aria-label="고른 문의 상세">
        {phone && (
          <a
            className="rd-pt-back"
            href="#list"
            onClick={(e) => {
              e.preventDefault();
              setSelected(null);
            }}
          >
            <IconChevronLeft size={14} />받은 업체 문의
          </a>
        )}
        <div className="rd-pt-detail__card">
          <div className="rd-pt-detail__head">
            <h2 className="rd-pt-detail__no">{shown.leadNo}</h2>
            <StatusText tone={LEAD_STATUS_TONE[shown.status]}>{LEAD_STATUS_LABEL[shown.status]}</StatusText>
          </div>
          <div className="rd-pt-detail__who">
            <span className="rd-pt-detail__what">{LEAD_TYPE_LABEL[shown.type]} · {shown.facilityName}</span>
            <span className="rd-pt-detail__applicant">{shown.applicantName} · {shown.applicantPhone}</span>
          </div>
          {shown.message && <p className="rd-pt-detail__msg">{shown.message}</p>}
          {(isWaiting(shown.status) || shown.status === 'RESPONDED') && (
            <RdButtonRow place="screen">
              {isWaiting(shown.status) ? (
                <RdButton busy={busyNo === shown.leadNo} busyText="처리 중…" onClick={() => changeStatus(shown, 'RESPONDED')}>
                  <span className="rd-pt-btnicon"><IconCheck size={16} />응답 완료로 표시</span>
                </RdButton>
              ) : (
                <>
                  <RdButton kind="secondary" disabled={busyNo === shown.leadNo} onClick={() => setLostFor(shown)}>
                    <span className="rd-pt-btnicon"><IconClose size={16} />무산 처리</span>
                  </RdButton>
                  <RdButton busy={busyNo === shown.leadNo} busyText="처리 중…" onClick={() => changeStatus(shown, 'CONVERTED')}>
                    <span className="rd-pt-btnicon"><IconCheck size={16} />성사 처리</span>
                  </RdButton>
                </>
              )}
            </RdButtonRow>
          )}
        </div>
      </section>
    );

    // 모바일: 고른 줄이 있으면 상세 화면, 없으면 목록 화면
    if (phone && shown) return detail;

    const list = (
      <div className="rd-pt-listcol">
        <ul className="rd-pt-list">
          {rows.map((l) => (
            <li key={l.leadNo}>
              <a
                href={`#${l.leadNo}`}
                className={`rd-pt-row${!phone && shown?.leadNo === l.leadNo ? ' is-on' : ''}`}
                aria-current={!phone && shown?.leadNo === l.leadNo ? 'true' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setSelected(l.leadNo);
                }}
              >
                <span className="rd-pt-row__text">
                  <span className="rd-pt-row__top">
                    <b>{l.leadNo}</b>
                    <StatusText tone={LEAD_STATUS_TONE[l.status]}>{LEAD_STATUS_LABEL[l.status]}</StatusText>
                  </span>
                  <span className="rd-pt-row__what">{LEAD_TYPE_LABEL[l.type]} · {l.facilityName}</span>
                  <span className="rd-pt-row__who">{l.applicantName} · {l.applicantPhone}</span>
                  {l.message && <span className="rd-pt-row__msg">{l.message}</span>}
                </span>
                {phone && <span className="rd-pt-row__chev"><IconChevronRight /></span>}
              </a>
            </li>
          ))}
        </ul>
        {totalPages > 1 && <RdPager page={page} total={totalPages} onChange={setPage} />}
      </div>
    );
    return phone ? list : (
      <div className="rd-pt-split">
        {list}
        {detail}
      </div>
    );
  })();

  const inDetail = phone && shown && phase === 'ready';
  return (
    <PartnerShellFor current="inquiries">
      <PartnerMain>
        {!inDetail && (
          <PartnerTitle
            aside={
              <div className="rd-pt-filter">
                <RdSelect
                  aria-label="문의 상태"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value as '' | LeadStatus);
                    setPage(1);
                    setPhase('loading');
                    setSelected(null); // 데스크톱은 새 목록의 첫 건이 상세 칸에 열린다(shown 계산)
                  }}
                >
                  {LEAD_FILTER.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                </RdSelect>
              </div>
            }
          >
            받은 업체 문의 <span className="rd-pt-count">총 {phase === 'ready' ? count : 0}건</span>
          </PartnerTitle>
        )}
        {body}
      </PartnerMain>

      {lostFor && (
        <LostDialog
          lead={lostFor}
          onClose={() => setLostFor(null)}
          onDone={(lost) => {
            const target = lostFor;
            setLostFor(null);
            void changeStatus(target, 'LOST', lost);
          }}
        />
      )}
      {failBox && <RdAlertDialog title={failBox.title} desc={failBox.desc} onOk={() => setFailBox(null)} />}
    </PartnerShellFor>
  );
}

/** 무산 처리 창 — 입력 창(00-44 §7-6). 윗글 "#번호 · 시설명" · 제목 "무산 처리" · 사유 고르기 4개(필수) · ④면 글 칸(글 필수) · 주 버튼(위험색 아님). 오류 문구는 구현 때 정한 것. */
function LostDialog({ lead, onClose, onDone }: { lead: LeadItem; onClose: () => void; onDone: (lost: { lostReason: string; note?: string }) => void }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  const submit = () => {
    if (!reason) {
      setError('사유를 골라야 처리할 수 있습니다.');
      return;
    }
    if (reason === 'OTHER' && !note.trim()) {
      setNoteError('사유를 입력해야 처리할 수 있습니다.');
      return;
    }
    onDone({ lostReason: reason, ...(reason === 'OTHER' ? { note: note.trim() } : {}) });
  };

  return (
    <RdDialog
      form
      width={560}
      eyebrow={`${lead.leadNo} · ${lead.facilityName}`}
      title="무산 처리"
      onClose={onClose}
      closeX
      footer={
        <>
          <RdButton kind="secondary" place="dialog" onClick={onClose}>취소</RdButton>
          <RdButton place="dialog" onClick={submit}>무산 처리</RdButton>
        </>
      }
    >
      <div className="rd-pt-dlgbody">
        <RdRadioGroup
          legend="무산 사유"
          name="lost-reason"
          value={reason}
          options={LOST_REASONS}
          onChange={(v) => {
            setReason(v);
            setError(null);
          }}
        />
        {error && <p className="rd-field__error" role="alert">{error}</p>}
        {reason === 'OTHER' && (
          <RdField label="사유" error={noteError ?? undefined}>
            {(p) => (
              <textarea
                {...p}
                className="rd-input rd-input--area"
                rows={4}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setNoteError(null);
                }}
              />
            )}
          </RdField>
        )}
      </div>
    </RdDialog>
  );
}
