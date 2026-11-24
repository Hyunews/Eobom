import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RdTextLink } from '../../parts/RdButtons';
import { ExpertShellFor, PartnerMain } from './partnerCommon';
import { PartnerTitle } from './PartnerShell';
import { usePartnerSession } from './PartnerSession';
import { partnerApi } from './partnerApi';
import { EXPERT_STATUS_LABEL, PV_PARTNER, type ExpertStatus } from './partnerData';

// 8단계 묶음 11 · /preview/partner/expert/home — 전문가 홈. 정본: 02-03 §7.3-1 · 판 6-10.
// 숫자 칸 3칸(사업자 홈과 같은 짜임) — "수락 전 상담" = 접수 건수(갈색, 링크 받은 상담) · "승인 상태" = 승인됨(완료색) · "소비자 화면 공개" = 공개 중/비공개(링크 내 프로필 둘 다).
// 메뉴 옆 갈색 숫자도 "수락 전 상담"과 같은 뜻. 숫자는 지금 받는 목록에서 센다(새 API 없음).
// 🔄 10-7: 실서버 연결 — 수락 전 상담 = 상담 목록(접수만) 건수 · 승인 상태·공개 = GET /api/expert/me.

type Info = { waiting: number; status: ExpertStatus; published: boolean };

export function ExpertHomePage() {
  const navigate = useNavigate();
  const { refreshBadge } = usePartnerSession();
  const [info, setInfo] = useState<Info | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [waiting, me] = await Promise.all([refreshBadge(), partnerApi<{ status: ExpertStatus; isPublished: boolean }>('/api/expert/me')]);
        if (alive) setInfo({ waiting, status: me.data.status, published: me.data.isPublished });
      } catch (e) {
        if (alive && !(e as { expired?: boolean }).expired) setFailed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [refreshBadge]);

  const go = (to: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    navigate(to);
  };

  const cells = info && [
    { name: '수락 전 상담', value: String(info.waiting), tone: info.waiting > 0 ? 'is-warm' : '', to: PV_PARTNER.expertConsults, link: '받은 상담' },
    { name: '승인 상태', value: EXPERT_STATUS_LABEL[info.status] ?? info.status, tone: info.status === 'APPROVED' ? 'is-done' : '', to: PV_PARTNER.expertProfile, link: '내 프로필' },
    { name: '소비자 화면 공개', value: info.published ? '공개 중' : '비공개', tone: '', to: PV_PARTNER.expertProfile, link: '내 프로필' },
  ];

  return (
    <ExpertShellFor current="home">
      <PartnerMain>
        <PartnerTitle>홈</PartnerTitle>
        {!info && !failed && <p className="rd-pt-line" role="status">불러오는 중…</p>}
        {failed && <p className="rd-pt-line rd-pt-line--err" role="alert">불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>}
        {cells && (
          <div className="rd-pt-stats">
            {cells.map((c, i) => (
              <div className="rd-pt-stat" key={`${c.name}-${i}`}>
                <div className="rd-pt-stat__text">
                  <span className="rd-pt-stat__name">{c.name}</span>
                  <RdTextLink href={c.to} onClick={go(c.to)}>{c.link}</RdTextLink>
                </div>
                <b className={`rd-pt-stat__num${c.tone ? ` ${c.tone}` : ''}`}>{c.value}</b>
              </div>
            ))}
          </div>
        )}
      </PartnerMain>
    </ExpertShellFor>
  );
}
