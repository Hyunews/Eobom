import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../../lib/api';
import { formatKstDate } from '../../../utils/kstDate';
import { useAuth } from '../../auth/AuthProvider';
import { RdBadge, RdButton } from '../../parts/RdButtons';
import { RdList, RdListRow } from '../../parts/RdCards';
import { RdPageHead } from '../../parts/RdNav';
import { RdDialog } from '../../parts/RdModal';
import { RdState } from '../../parts/RdState';
import { CATEGORY_LABEL, CHANNEL_LABEL, CONSULT_STATUS_BADGE, CONSULT_STATUS_LABEL, LEAD_TYPE_LABEL, PV, monthDay, type ConsultItem, type StatusGroup } from './myData';
import { MyDl, MyGate, MyLine } from './myShared';
import './mypage.css';

// 10-5 · /preview/my-consultations — 4단계 판 4-8(내 상담 내역 · 상세 창). 정본: 00-36 §4.4 · §4.4-1.
// 서버: GET /api/me/leads(업체 문의) + GET /api/me/consult-requests(전문가 상담) — 지금 MyConsultationsPage와 같은 두 호출을 합쳐 최신순.
// 줄 = 제목(업체명 + 견적/상담 문의, 또는 전문가 이름 + 직역) + 둘째 줄("생전 상담 · 전화 · 10월 13일") + 상태 딱지 4종 + ›.
// 🔴 내부 상태(CONVERTED · LOST 등)는 보여주지 않고 서버가 접은 4단계만 쓴다. 상세 창은 [닫기]만이라 주 버튼이다.

const LIST_LIMIT = 100;

interface LeadRow {
  no: string;
  type: string;
  facilityName: string | null;
  summary: string;
  statusGroup: StatusGroup;
  thirdPartyConsentAt: string | null;
  createdAt: string;
}

interface ConsultRow {
  no: string;
  channel: string;
  contextType?: 'PRE_DEATH' | 'POST_DEATH'; // 02-04 §5 — 생전일 때만 화면에 표시
  expertName: string;
  category: string;
  summary: string;
  statusGroup: StatusGroup;
  thirdPartyConsentAt: string | null;
  createdAt: string;
}

export function MyConsultationsPage() {
  const navigate = useNavigate();
  const { currentUser, openLogin } = useAuth();
  const [items, setItems] = useState<ConsultItem[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [open, setOpen] = useState<ConsultItem | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    setItems(null);
    setLoadError(false);
    // 두 목록을 병렬로 — 하나가 실패해도 나머지는 보여준다(둘 다 실패해야 오류 화면).
    Promise.allSettled([
      apiFetch<LeadRow[]>('/api/me/leads', 'USER'),
      apiFetch<ConsultRow[]>('/api/me/consult-requests', 'USER'),
    ]).then(([leadsRes, consultsRes]) => {
      if (leadsRes.status === 'rejected' && consultsRes.status === 'rejected') {
        setLoadError(true);
        return;
      }
      const leads: ConsultItem[] = leadsRes.status === 'fulfilled'
        ? leadsRes.value.map((r) => ({
            key: `L-${r.no}`,
            no: r.no,
            title: `${r.facilityName ?? '비제휴 업체'} ${LEAD_TYPE_LABEL[r.type] ?? '문의'}`,
            how: '', // 업체 문의는 제목에 문의 종류가 들어가 둘째 줄에 방식이 없다
            summary: r.summary,
            statusGroup: r.statusGroup,
            consentAt: r.thirdPartyConsentAt,
            createdAt: r.createdAt,
          }))
        : [];
      const consults: ConsultItem[] = consultsRes.status === 'fulfilled'
        ? consultsRes.value.map((r) => ({
            key: `C-${r.no}`,
            no: r.no,
            // 10-5 판정 반려 ②: 전문가 이름을 되살린다 — 같은 직역 전문가에게 두 번 신청하면 직역만으로는 구분되지 않는다(지금 MyConsultationsPage.tsx와 같다)
            title: `${r.expertName} ${CATEGORY_LABEL[r.category] ?? r.category}`,
            how: `${r.contextType === 'PRE_DEATH' ? '생전 상담 · ' : ''}${CHANNEL_LABEL[r.channel] ?? r.channel}`,
            summary: r.summary,
            statusGroup: r.statusGroup,
            consentAt: r.thirdPartyConsentAt,
            createdAt: r.createdAt,
          }))
        : [];
      const merged = [...leads, ...consults].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
      // 어느 쪽이든 101건째가 왔거나 합쳐서 100건을 넘으면 잘린 것 — 100건까지만 그린다
      setTruncated(leads.length > LIST_LIMIT || consults.length > LIST_LIMIT || merged.length > LIST_LIMIT);
      setItems(merged.slice(0, LIST_LIMIT));
    });
  }, [currentUser]);

  if (!currentUser) {
    return (
      <div className="rd-container rd-screen">
        <MyGate title="내 상담 내역" screenName="내 상담 내역" onLogin={() => openLogin()} />
      </div>
    );
  }

  let body: React.ReactNode;
  if (loadError) body = <MyLine kind="error">불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</MyLine>;
  else if (items === null) body = <MyLine kind="loading">불러오는 중…</MyLine>;
  else if (items.length === 0) {
    // 빈 목록만 큰 상태 화면 틀 + [상담 신청] 주 버튼(4단계 목록 파일 지시)
    body = (
      <RdState kind="empty" title="아직 신청하신 상담이 없습니다.">
        <RdButton onClick={() => navigate(PV.counseling)}>상담 신청</RdButton>
      </RdState>
    );
  } else {
    body = (
      <>
        <RdList>
          {items.map((c) => (
            <RdListRow keepStatus
              key={c.key}
              title={c.title}
              info={[c.how, monthDay(formatKstDate(c.createdAt))].filter(Boolean).join(' · ')}
              status={<RdBadge kind={CONSULT_STATUS_BADGE[c.statusGroup]}>{CONSULT_STATUS_LABEL[c.statusGroup]}</RdBadge>}
              onClick={() => setOpen(c)}
            />
          ))}
        </RdList>
        {truncated && <p className="rd-mp-foot-note">최근 {LIST_LIMIT}건까지만 표시됩니다.</p>}
      </>
    );
  }

  return (
    <div className="rd-container rd-screen">
      <div className="rd-mp-read">
        <RdPageHead title="내 상담 내역" />
        <div>{body}</div>
      </div>

      {open && (
        <RdDialog
          width={560}
          eyebrow="내 상담 내역"
          title={open.title}
          closeX
          onClose={() => setOpen(null)}
          footer={<RdButton place="dialog" onClick={() => setOpen(null)}>닫기</RdButton>}
        >
          <MyDl
            rows={[
              { name: '접수번호', value: open.no },
              ...(open.how ? [{ name: '방식', value: open.how }] : []),
              { name: '신청일', value: formatKstDate(open.createdAt) },
              {
                name: '상태',
                value: <RdBadge kind={CONSULT_STATUS_BADGE[open.statusGroup]}>{CONSULT_STATUS_LABEL[open.statusGroup]}</RdBadge>,
              },
              ...(open.summary ? [{ name: '내용', value: open.summary, stack: true }] : []),
              // 건별 동의(제3자 제공)는 토글 대상이 아니다 — 이미 제공된 사실이라 동의한 날짜만 보여준다(00-36 §4.5·§4.8). 값이 없으면 줄이 없다
              ...(open.consentAt ? [{ name: '제3자 제공 동의', value: formatKstDate(open.consentAt) }] : []),
            ]}
          />
        </RdDialog>
      )}
    </div>
  );
}
