import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../../lib/api';
import { formatKstDate } from '../../../utils/kstDate';
import { useAuth } from '../../auth/AuthProvider';
import { RdList } from '../../parts/RdCards';
import { RdPageHead } from '../../parts/RdNav';
import { IconChevronRight } from '../../parts/icons';
import { visitorPath } from '../visitor/visitorParts';
import { MyGate, MyLine } from './myShared';
import './mypage.css';

// 10-5 · /preview/my-guestbook — 4단계 판 4-7(내가 남긴 방명록). 정본: 00-36 §4.7 · 4단계 확정 ⑨.
// 서버: GET /api/me/guestbook-entries(지금 MyGuestbookPage와 같은 호출).
// 🔴 이 화면은 읽기만 한다 — 줄 오른쪽 [삭제]와 삭제 창이 없다(확정 ⑨). 내 글 삭제는 추모관 공개 화면의 내가 쓴 글 줄에서 한다(10-4).
// 글은 데스크톱 최대 두 줄 · 모바일 한 줄로 줄임. 한도 안내는 잘렸을 때만(100건 초과, 서버가 101건째를 내려줌).

const LIST_LIMIT = 100; // 지금 MyGuestbookPage와 같은 값

interface GuestbookEntry {
  id: string;
  message: string;
  createdAt: string;
  memorial: { slug: string; deceasedName: string; isClosed: boolean };
}

export function MyGuestbookPage() {
  const { currentUser, openLogin } = useAuth();
  const [entries, setEntries] = useState<GuestbookEntry[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    setEntries(null);
    setLoadError(false);
    apiFetch<GuestbookEntry[]>('/api/me/guestbook-entries', 'USER')
      .then((rows) => {
        setTruncated(rows.length > LIST_LIMIT);
        setEntries(rows.slice(0, LIST_LIMIT));
      })
      .catch(() => setLoadError(true));
  }, [currentUser]);

  if (!currentUser) {
    // 이 화면엔 부제가 없다 — 쪽 제목만
    return (
      <div className="rd-container rd-screen">
        <MyGate title="내가 남긴 방명록" screenName="내가 남긴 방명록" onLogin={() => openLogin()} />
      </div>
    );
  }

  let body: React.ReactNode;
  if (loadError) body = <MyLine kind="error">불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</MyLine>;
  else if (entries === null) body = <MyLine kind="loading">불러오는 중…</MyLine>;
  else if (entries.length === 0) body = <MyLine kind="empty">아직 남기신 글이 없습니다.</MyLine>;
  else {
    body = (
      <>
        <RdList>
          {entries.map((g) => (
            <li className="rd-list__li" key={g.id}>
              <Link className="rd-row" to={visitorPath(`m/${g.memorial.slug}`)}>
                <span className="rd-row__main">
                  <span className="rd-row__title">故 {g.memorial.deceasedName}</span>
                  <span className="rd-mp-msg">{g.message}</span>
                  <span className="rd-row__info">{formatKstDate(g.createdAt)}</span>
                </span>
                <span className="rd-row__chev"><IconChevronRight /></span>
              </Link>
            </li>
          ))}
        </RdList>
        {truncated && <p className="rd-mp-foot-note">최근 {LIST_LIMIT}건까지만 표시됩니다.</p>}
      </>
    );
  }

  return (
    <div className="rd-container rd-screen">
      <div className="rd-mp-read">
        <RdPageHead title="내가 남긴 방명록" />
        <div>{body}</div>
      </div>
    </div>
  );
}
