import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { OBITUARY_CARD_IMAGE_URL } from '../../../config';
import { apiFetch } from '../../../lib/api';
import { formatKstDate } from '../../../utils/kstDate';
import { formatObituaryCardDescription, formatObituaryCardTitle } from '../../../utils/obituaryCard';
import { copyObituaryLink, ensureKakaoShareReady, reportObituaryShare, shareViaKakao, shareViaWebShareApi } from '../../../utils/kakaoShare';
import { useAuth } from '../../auth/AuthProvider';
import { visitorPath } from '../visitor/visitorParts';
import { RdBadge, RdButton, RdButtonRow } from '../../parts/RdButtons';
import { RdInput } from '../../parts/RdInputs';
import { RdList, RdListRow } from '../../parts/RdCards';
import { RdPageHead } from '../../parts/RdNav';
import { RdDialog } from '../../parts/RdModal';
import { IconArrowOut } from '../../parts/icons';
import { MEMORIAL_STATE_BADGE, MEMORIAL_STATE_LABEL, PV, memorialManageUrl, memorialState, visitedKind, type MyMemorial, type MyObit, type VisitedMemorial } from './myData';
import { MyDl, MyGate, MyLine, MyResult, MySec } from './myShared';
import './mypage.css';

// 10-5 · /preview/my-obituaries-memorials — 4단계 판 4-6(내 부고장·추모관 세 구간 · 부고장 상세 창 · 삭제 확인).
// 서버: GET /api/me/obituaries · /api/me/memorials · /api/me/visited-memorials · DELETE /api/obituaries/:id (지금 MyObituaryListPage와 같은 호출).
// 정본: 00-36 §4.8-1. 추모관 줄을 누르면 그 추모관 관리 화면으로(상세 창은 없앤다, 확정 ⑧). 공유는 카카오 → 웹 공유 → 링크 복사 사다리.

const SUBTITLE = '부고장과 추모관을 한곳에서 확인할 수 있습니다.';
const LOAD_FAIL = '목록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.';

type Load<T> = { state: 'loading' } | { state: 'error' } | { state: 'ok'; items: T[] };

export function MyListPage() {
  const navigate = useNavigate();
  const { currentUser, openLogin, showAlert } = useAuth();
  const [obits, setObits] = useState<Load<MyObit>>({ state: 'loading' });
  const [mems, setMems] = useState<Load<MyMemorial>>({ state: 'loading' });
  const [visited, setVisited] = useState<Load<VisitedMemorial>>({ state: 'loading' });
  const [openId, setOpenId] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<{ kind: 'ok' | 'err'; text: string; showLink?: boolean } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // 로그인 전에는 API를 치지 않는다(00-34 §2.4). 세 구간을 따로 불러와 한쪽이 실패해도 나머지는 보인다.
  useEffect(() => {
    if (!currentUser) return;
    const load = <T,>(path: string, set: (v: Load<T>) => void) => {
      set({ state: 'loading' });
      apiFetch<T[]>(path, 'USER').then((items) => set({ state: 'ok', items })).catch(() => set({ state: 'error' }));
    };
    load<MyObit>('/api/me/obituaries', setObits);
    load<MyMemorial>('/api/me/memorials', setMems);
    load<VisitedMemorial>('/api/me/visited-memorials', setVisited);
  }, [currentUser]);

  // 카카오 공유는 클릭 핸들러 안에서 동기 호출돼야 팝업 차단을 피한다 — 미리 로드해 둔다.
  useEffect(() => { ensureKakaoShareReady(); }, []);

  const open = obits.state === 'ok' ? obits.items.find((o) => o.id === openId) ?? null : null;

  const closeDetail = () => {
    setOpenId(null);
    setShareNote(null);
    setConfirmDelete(false);
  };

  const origin = window.location.origin;

  const share = async (o: MyObit) => {
    const url = `${origin}/o/${o.slug}`;
    const card = { deceasedName: o.deceasedName, funeralHall: o.funeralHall, mourningRoom: o.mourningRoom, funeralAt: o.funeralAt };
    const params = { title: formatObituaryCardTitle(card), description: formatObituaryCardDescription(card), imageUrl: OBITUARY_CARD_IMAGE_URL, url, buttonLabel: '부고 보기' };
    if (shareViaKakao(params)) { reportObituaryShare(o.slug); return; }
    if (await shareViaWebShareApi(params)) { reportObituaryShare(o.slug); return; }
    const copied = await copyObituaryLink(url);
    if (copied) reportObituaryShare(o.slug);
    setShareNote(
      copied
        ? { kind: 'ok', text: '카카오톡 공유를 열 수 없어 링크를 복사했습니다.' }
        : { kind: 'err', text: '공유에 실패했습니다. 아래 링크를 직접 복사해 주세요.', showLink: true },
    );
  };

  const doDelete = async (o: MyObit) => {
    setDeleting(true);
    try {
      await apiFetch(`/api/obituaries/${o.id}`, 'USER', { method: 'DELETE' });
      setObits((prev) => (prev.state === 'ok' ? { state: 'ok', items: prev.items.filter((x) => x.id !== o.id) } : prev));
      setConfirmDelete(false);
      closeDetail();
    } catch {
      setConfirmDelete(false);
      showAlert('부고장 삭제에 실패했습니다.', '잠시 후 다시 시도해주세요.');
    } finally {
      setDeleting(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="rd-container rd-screen">
        <MyGate title="내 부고장·추모관" desc={SUBTITLE} screenName="내 부고장·추모관" onLogin={() => openLogin()} />
      </div>
    );
  }

  // 구간마다 따로 불러오므로 상태도 구간 안에서 보인다
  const body = <T,>(l: Load<T>, emptyText: string, render: (items: T[]) => React.ReactNode) => {
    if (l.state === 'loading') return <MyLine kind="loading">불러오는 중...</MyLine>;
    if (l.state === 'error') return <MyLine kind="error">{LOAD_FAIL}</MyLine>;
    if (l.items.length === 0) return <MyLine kind="empty">{emptyText}</MyLine>;
    return <RdList>{render(l.items)}</RdList>;
  };
  const count = <T,>(l: Load<T>) => (l.state === 'ok' ? l.items.length : undefined);

  return (
    <div className="rd-container rd-screen">
      <div className="rd-mp-read">
        <RdPageHead title="내 부고장·추모관" desc={SUBTITLE} />
        <MySec title="내가 만든 부고장" count={count(obits)}>
          {body(obits, '아직 만든 부고장이 없습니다.', (items) => items.map((o) => (
            <RdListRow keepStatus
              key={o.id}
              title={`故 ${o.deceasedName}`}
              info={formatKstDate(o.deceasedDeathDate ?? o.createdAt)}
              status={<RdBadge kind={o.isClosed ? 'state' : 'done'}>{o.isClosed ? '종료됨' : '진행중'}</RdBadge>}
              onClick={() => { setShareNote(null); setOpenId(o.id); }}
            />
          )))}
          <div className="rd-mp-act">
            <RdButtonRow>
              <RdButton kind="secondary" onClick={() => navigate(`${PV.obituary}?new=1`)}>새 부고장 만들기</RdButton>
            </RdButtonRow>
          </div>
        </MySec>
        <MySec title="내가 만든 추모관" count={count(mems)}>
          {body(mems, '아직 만든 추모관이 없습니다.', (items) => items.map((m) => {
            const st = memorialState(m);
            return (
              <RdListRow keepStatus
                key={m.id}
                title={`故 ${m.deceasedName}`}
                info={formatKstDate(m.createdAt)}
                status={<RdBadge kind={MEMORIAL_STATE_BADGE[st]}>{MEMORIAL_STATE_LABEL[st]}</RdBadge>}
                onClick={() => navigate(memorialManageUrl(m.slug))}
              />
            );
          }))}
          <div className="rd-mp-act">
            <RdButtonRow>
              <RdButton kind="secondary" onClick={() => navigate(PV.memorial)}>새 추모관 만들기</RdButton>
            </RdButtonRow>
          </div>
        </MySec>
        <MySec title="헌화·방명록을 남긴 추모관" count={count(visited)}>
          {body(visited, '아직 헌화나 방명록을 남긴 추모관이 없습니다.', (items) => items.map((v) => (
            <RdListRow keepStatus
              key={v.slug}
              title={`故 ${v.deceasedName}`}
              info={formatKstDate(v.lastAt)}
              status={<span className="rd-mp-with">{visitedKind(v)}</span>}
              onClick={() => navigate(visitorPath(`m/${v.slug}`))}
            />
          )))}
        </MySec>
      </div>

      {/* 부고장 상세 창 — 버튼 두 줄: 1줄 [열기 ↗][공유(주)] / 2줄 [닫기][수정][삭제] (묶음 2 점검 ③) */}
      {open && !confirmDelete && (
        <RdDialog
          width={560}
          eyebrow="부고장"
          title={`故 ${open.deceasedName}`}
          closeX
          onClose={closeDetail}
          footer={
            <div className="rd-mp-foot2">
              <div className="rd-mp-foot2__row">
                <a className="rd-btn rd-btn--secondary rd-btn--dialog" href={visitorPath(`o/${open.slug}`)} target="_blank" rel="noopener noreferrer">
                  <span>열기</span>
                  <IconArrowOut size={14} />
                </a>
                <RdButton place="dialog" onClick={() => share(open)}>공유</RdButton>
              </div>
              <div className="rd-mp-foot2__row">
                <RdButton kind="secondary" place="dialog" onClick={closeDetail}>닫기</RdButton>
                {!open.isClosed && <RdButton kind="secondary" place="dialog" onClick={() => navigate(`${PV.obituary}?slug=${open.slug}`)}>수정</RdButton>}
                <RdButton kind="secondary" place="dialog" onClick={() => setConfirmDelete(true)}>삭제</RdButton>
              </div>
            </div>
          }
        >
          <div className="rd-mp-body">
            <MyDl
              rows={[
                { name: '상태', value: <RdBadge kind={open.isClosed ? 'state' : 'done'}>{open.isClosed ? '종료됨' : '진행중'}</RdBadge> },
                open.deceasedDeathDate
                  ? { name: '사망일', value: formatKstDate(open.deceasedDeathDate) }
                  : { name: '개설일', value: formatKstDate(open.createdAt) },
              ]}
            />
            {shareNote && <MyResult tone={shareNote.kind}>{shareNote.text}</MyResult>}
            {shareNote?.showLink && <RdInput aria-label="부고장 링크" readOnly value={`${origin}/o/${open.slug}`} />}
          </div>
        </RdDialog>
      )}

      {/* 부고장 삭제 확인 = 이어봄 위험 확인 창. 제목/본문/위험색 굵은 글 셋으로 나눔(코드 문구 그대로) */}
      {open && confirmDelete && (
        <RdDialog
          danger
          evenButtons
          title={`故 ${open.deceasedName}님의 부고장을 삭제하시겠어요?`}
          onClose={() => !deleting && setConfirmDelete(false)}
          initialFocus="[data-rd-cancel]"
          footer={
            <>
              <RdButton kind="secondary" place="dialog" data-rd-cancel="" disabled={deleting} onClick={() => setConfirmDelete(false)}>취소</RdButton>
              <RdButton kind="danger" place="dialog" busy={deleting} busyText="삭제하는 중" onClick={() => doDelete(open)}>삭제</RdButton>
            </>
          }
        >
          <div className="rd-mp-body">
            <p className="rd-dialog__desc">부고장만 삭제됩니다. 추모관은 삭제되지 않고 그대로 유지됩니다.</p>
            <p className="rd-mp-danger-line">삭제하면 되돌릴 수 없습니다.</p>
          </div>
        </RdDialog>
      )}
    </div>
  );
}
