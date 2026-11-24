import React, { useLayoutEffect } from 'react';
import { RdButton } from '../../parts/RdButtons';
import { RdState } from '../../parts/RdState';
import './visitor.css';

// 8단계 묶음 6 · 조문객 화면 공통 조각. 조문객 화면은 껍데기가 없다(헤더·메뉴·바닥글 없이 화면만, 3단계 목록 맨 위 🔴).
// 그래서 RdLayout 밖에서 열고, 토큰(.rd-root)만 직접 두른다. 값은 전부 .rd-vs 아래에 가둔다.

/** 국화 선그림 — 임시 그림(캔버스 결정 기록: 나중에 교체). 꽃잎 바깥 12 · 안쪽 12 · 가운데 점. */
export function Chrysanthemum({ size = 56, className }: { size?: number; className?: string }) {
  const outer = Array.from({ length: 12 }, (_, i) => i * 30);
  const inner = Array.from({ length: 12 }, (_, i) => i * 30 + 15);
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      stroke="#8A7E70"
      strokeWidth="1.2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <g transform="translate(32 32)">
        {outer.map((r) => (
          <ellipse key={`o${r}`} cx="0" cy="-19" rx="4.5" ry="12" transform={`rotate(${r})`} />
        ))}
        {inner.map((r) => (
          <ellipse key={`i${r}`} cx="0" cy="-10" rx="3" ry="8" transform={`rotate(${r})`} />
        ))}
        <circle cx="0" cy="0" r="2.5" />
      </g>
    </svg>
  );
}

/**
 * 조문객 화면 주소 머리. 🔴 10-9(라우트 교체)에서 PREVIEW를 ''로 바꾸면 이미 나간 링크 모양(/o/:slug · /m/:slug ·
 * /memorial-extend/:token · /invite/:token)과 같아진다 — 조문객 화면의 주소는 전부 이 상수로만 만든다.
 */
export const PREVIEW = '/preview';
export const visitorPath = (tail: string) => `${PREVIEW}/visitor/${tail}`;
export const HOME_HREF = `${PREVIEW}/landing`;

/**
 * 조문객 화면 바깥 틀. 검색에 잡히지 않게 한다 — 07-03 §6.3 · 00-13 §7.2-2(noindex, nofollow).
 * X-Robots-Tag 헤더는 서버 렌더(Phase 2)에서 붙인다 — 지금은 SPA라 클라이언트 <meta>가 최선이다.
 */
export function VisitorShell({ children }: { children: React.ReactNode }) {
  useLayoutEffect(() => {
    document.title = '이어봄';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  return (
    <div className="rd-root rd-vs">
      <main className="rd-vs-page">{children}</main>
    </div>
  );
}

/** 꼬리 — "이어봄" 글자만. */
export function VsFoot({ updated }: { updated?: string }) {
  return (
    <div className="rd-vs-foot">
      {updated && <p className="rd-vs-foot__updated">최종 수정: {updated}</p>}
      <p className="rd-vs-foot__brand">이어봄</p>
    </div>
  );
}

/** 불러오는 중 — 판 8 틀에 글자만(연장·초대는 짧은 화면이라 뼈대 대신, 3단계 확정 ②). */
export function VsLoadingText() {
  return (
    <section className="rd-state rd-vs-state" role="status" aria-busy="true">
      <p className="rd-state__desc">불러오는 중...</p>
    </section>
  );
}

/** 접속 실패 — 네 화면(부고장·추모관·연장·초대) 공통 문구. 지금 ConnectionFailed.tsx 문구와 같다. */
export function VsConnectionFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <RdState kind="offline" title="지금 연결이 원활하지 않습니다." desc="잠시 후 다시 시도해 주세요.">
      <RdButton place="row" onClick={onRetry}>다시 시도</RdButton>
    </RdState>
  );
}

/** 다른 화면으로 가는 버튼 — 모양은 RdButton(화면 안 버튼 44/48) 그대로, 마크업만 링크. 홈 = 랜딩(10-9 전까지는 미리보기 주소). */
export function VsLinkButton({ kind = 'primary', href = HOME_HREF, children }: { kind?: 'primary' | 'secondary'; href?: string; children: React.ReactNode }) {
  return (
    <a className={`rd-btn rd-btn--${kind} rd-btn--screen`} href={href}>
      <span>{children}</span>
    </a>
  );
}

export const joinClass =(...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ');
