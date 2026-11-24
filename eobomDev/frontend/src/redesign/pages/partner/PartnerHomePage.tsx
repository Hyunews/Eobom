import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RdTextLink } from '../../parts/RdButtons';
import { PartnerMain, PartnerShellFor } from './partnerCommon';
import { PartnerTitle } from './PartnerShell';
import { usePartnerSession } from './PartnerSession';
import { partnerApi } from './partnerApi';
import { PV_PARTNER } from './partnerData';

// 8단계 묶음 10 · /preview/partner/home — 홈. 정본: 01-05 §14-3 · 판 6-4.
// 숫자 칸 3칸 — 칸마다 이름 · 숫자(명조 32) · 메뉴 이름 글 링크. 그 밖엔 아무것도 두지 않는다.
// "새 문의 건수"라는 이름을 쓰지 않는다(확정 ⑧) — 목록을 여는 순간 접수가 전달됨이 되므로 "응답 전 문의"(접수·전달됨, [응답 완료로 표시] 전).
// 숫자는 지금 받는 목록에서 센다(새 API 없음). 🔄 10-7: 응답 전 문의 = 문의 목록 API의 건수(접수+전달됨) · 연동 시설 수 = 내 시설 목록 길이 · 심사 대기 수 = 연동 신청 목록에서 심사 대기만.

type Counts = { waiting: number; facilities: number; pendingClaims: number };

export function PartnerHomePage() {
  const navigate = useNavigate();
  const { refreshBadge } = usePartnerSession();
  const [counts, setCounts] = useState<Counts | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [waiting, facs, claims] = await Promise.all([
          refreshBadge(),
          partnerApi<unknown[]>('/api/partner/facilities'),
          partnerApi<{ status: string }[]>('/api/partner/claims'),
        ]);
        if (!alive) return;
        setCounts({
          waiting,
          facilities: Array.isArray(facs.data) ? facs.data.length : 0,
          pendingClaims: Array.isArray(claims.data) ? claims.data.filter((c) => c.status === 'PENDING').length : 0,
        });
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

  const cells = counts && [
    { name: '응답 전 문의', value: counts.waiting, to: PV_PARTNER.inquiries, link: '받은 문의', warm: counts.waiting > 0 },
    { name: '연동 시설 수', value: counts.facilities, to: PV_PARTNER.facility, link: '내 시설', warm: false },
    { name: '연동 신청 심사 대기 수', value: counts.pendingClaims, to: PV_PARTNER.link, link: '시설 연동', warm: false },
  ];

  return (
    <PartnerShellFor current="home">
      <PartnerMain>
        <PartnerTitle>홈</PartnerTitle>
        {!counts && !failed && <p className="rd-pt-line" role="status">불러오는 중…</p>}
        {failed && <p className="rd-pt-line rd-pt-line--err" role="alert">불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>}
        {cells && (
          <div className="rd-pt-stats">
            {cells.map((c) => (
              <div className="rd-pt-stat" key={c.name}>
                <div className="rd-pt-stat__text">
                  <span className="rd-pt-stat__name">{c.name}</span>
                  <RdTextLink href={c.to} onClick={go(c.to)}>{c.link}</RdTextLink>
                </div>
                <b className={`rd-pt-stat__num${c.warm ? ' is-warm' : ''}`}>{c.value}</b>
              </div>
            ))}
          </div>
        )}
      </PartnerMain>
    </PartnerShellFor>
  );
}
