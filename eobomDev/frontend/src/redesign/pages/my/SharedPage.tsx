import React, { useCallback, useEffect, useState } from 'react';
import { SECTIONS } from '../../../components/endingNote/constants';
import { entryFields } from '../../../components/familyShared/sectionFields';
import { ApiError, apiFetch, apiFetchRaw } from '../../../lib/api';
import { formatKstDate } from '../../../utils/kstDate';
import { useAuth } from '../../auth/AuthProvider';
import { formatRdMonthDayTime } from '../../parts/rdDate';
import { RdBadge, RdButton } from '../../parts/RdButtons';
import { RdList, RdListRow } from '../../parts/RdCards';
import { RdCheck, RdDate, RdField, RdInput } from '../../parts/RdInputs';
import { RdPageHead } from '../../parts/RdNav';
import { RdNotice } from '../../parts/RdNotices';
import { RdConfirmDialog, RdDialog } from '../../parts/RdModal';
import {
  designationPhrase, relationOf, type PendingPerson, type RequestState, type SharedEntry, type SharedLetter, type SharedPerson,
} from './accountData';
import { MyDl, MyGate, MyLine, MyResult } from './myShared';
import './mypage.css';
import './account.css';

// 10-6 · 나에게 공유된 것(4-13) · 창 셋(4-14). 정본: 00-36 §4.6 · 00-41 §6~§8. 호출·판정은 지금 pages/FamilySharedPage.tsx 와 같다.
// #9: 더 이상 보지 않은 뒤 결과 글 "철회되었습니다." → "더 이상 보지 않습니다."(00-36 §4.6-2-1 — "철회·거부" 단어를 쓰지 않는다).
// 🔴 보이지 않아야 하는 것: 지정자 연락처·이메일 · 같은 노트의 다른 수락자 · 열리지 않은 항목의 존재. 열린 것만 그린다 — 빈 상태에 권유 문구를 붙이지 않는다.

// /api/ending-note/family-view · release-requests/mine 응답
interface FamilyViewItem {
  designationId: string;
  ownerName: string;
  relationship: string;
  relationshipEtc: string | null;
  scope?: string;
  acceptedAt?: string | null;
  released?: boolean;
  entries: { section: string; value: unknown; updatedAt: string }[];
  letters?: { id: string; title: string | null; body: string; hasAudio: boolean; createdAt: string }[];
}
interface MyReleaseRequest {
  designationId: string;
  id: string;
  status: 'REQUESTED' | 'VERIFIED' | 'REJECTED' | 'CANCELLED';
  requestedAt: string;
  rejectReasonText: string | null;
  isMine: boolean;
  canCancel: boolean;
}

const sectionTitle = (code: string) => SECTIONS.find((s) => s.code === code)?.title ?? code;
const day = (iso: string) => formatKstDate(iso, '-');
const errText = (e: unknown) => (e instanceof ApiError ? e.message : '서버와 통신 중 오류가 발생했습니다.');

// 서버 두 응답을 한 사람 단위로 합친다 — 요청 상태 판정은 지금 화면과 같다(CANCELLED = 요청 없음)
function toPeople(view: FamilyViewItem[], requests: MyReleaseRequest[]): SharedPerson[] {
  return view.map((item) => {
    const req = requests.find((r) => r.designationId === item.designationId);
    let request: RequestState = { status: 'NONE' };
    if (req?.status === 'REQUESTED') request = { status: 'REQUESTED', id: req.id, isMine: req.isMine, requestedAt: req.requestedAt, canCancel: req.canCancel };
    else if (req?.status === 'REJECTED') request = { status: 'REJECTED', reason: req.rejectReasonText ?? '' };
    return {
      id: item.designationId,
      ownerName: item.ownerName,
      relationship: item.relationship,
      relationshipEtc: item.relationshipEtc,
      scope: item.scope ?? null,
      acceptedAt: item.acceptedAt ?? null,
      released: !!item.released,
      request,
      verifiedRequestId: req?.status === 'VERIFIED' ? req.id : null,
      entries: item.entries,
      letters: item.letters ?? [],
    };
  });
}

type Open =
  | { kind: 'entry'; entry: SharedEntry }
  | { kind: 'letter'; letter: SharedLetter };

export function SharedPage() {
  const { currentUser, openLogin } = useAuth();
  const [people, setPeople] = useState<SharedPerson[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [requestFor, setRequestFor] = useState<SharedPerson | null>(null);
  const [withdrawFor, setWithdrawFor] = useState<SharedPerson | null>(null);
  const [cancelFor, setCancelFor] = useState<{ person: SharedPerson; requestId: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ id: string; tone: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [view, mine] = await Promise.all([
        apiFetch<FamilyViewItem[]>('/api/ending-note/family-view', 'USER'),
        apiFetch<MyReleaseRequest[]>('/api/ending-note/release-requests/mine', 'USER').catch(() => [] as MyReleaseRequest[]),
      ]);
      setPeople(toPeople(view, mine));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setPeople(null);
      return;
    }
    void load();
  }, [currentUser, load]);

  const cancelRequest = async () => {
    if (!cancelFor) return;
    const { person, requestId } = cancelFor;
    setCancelFor(null);
    setBusyId(person.id);
    try {
      await apiFetch(`/api/ending-note/release-requests/${requestId}/cancel`, 'USER', { method: 'POST' });
      await load();
    } catch (e) {
      setNotice({ id: person.id, tone: 'err', text: errText(e) });
    } finally {
      setBusyId(null);
    }
  };

  // 이어봄은 보내지 않는다(00-41 §6) — 안내 문구와 링크를 복사해 줄 뿐이다. 터치 기기는 공유 창을 먼저 연다(지금 화면과 같다)
  const shareToFamily = async (p: SharedPerson) => {
    const url = `${window.location.origin}/family-shared`;
    const text = `${p.ownerName} 님의 기록을 이어봄에서 보실 수 있습니다.`;
    const isTouch = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (isTouch && navigator.share) {
      try {
        await navigator.share({ title: '이어봄', text, url });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setNotice({ id: p.id, tone: 'ok', text: '안내 문구와 링크를 복사했습니다. 가족에게 붙여넣어 보내 주세요.' });
    } catch {
      setNotice({ id: p.id, tone: 'err', text: `복사하지 못했습니다. 이 주소를 직접 전해 주세요: ${url}` });
    }
  };

  if (!currentUser) {
    return <MyGate title="나에게 공유된 것" screenName="나에게 공유된 것" onLogin={() => openLogin()} />;
  }

  let content: React.ReactNode;
  if (loadError) content = <MyLine kind="error">불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</MyLine>;
  else if (people === null) content = <MyLine kind="loading">불러오는 중…</MyLine>;
  else if (people.length === 0) content = <MyLine kind="empty">아직 공유받은 것이 없습니다.</MyLine>;
  else {
    content = people.map((p) => {
      const req = p.request;
      const note = notice?.id === p.id ? notice : null;
      return (
        <section key={p.id} className="rd-mp-sec">
          <div className="rd-ac-who">
            <h2 className="rd-t-section">{p.ownerName} 님</h2>
            <span className="rd-ac-who__meta">{designationPhrase(p)}</span>
          </div>

          {p.entries.length === 0 && p.letters.length === 0 ? (
            <MyLine kind="empty">{p.released ? '고인이 정해 둔 항목이 없습니다.' : '지금 볼 수 있는 항목이 없습니다.'}</MyLine>
          ) : (
            <RdList>
              {p.entries.map((e) => (
                <RdListRow key={e.section} title={sectionTitle(e.section)} info={day(e.updatedAt)} onClick={() => setOpen({ kind: 'entry', entry: e })} />
              ))}
              {p.letters.map((l) => (
                <RdListRow key={l.id} title={`편지${l.title ? ` · ${l.title}` : ''}`} info={day(l.createdAt)} onClick={() => setOpen({ kind: 'letter', letter: l })} />
              ))}
            </RdList>
          )}

          {/* 00-41 §8.2 요청 상태 — 열리기 전(released=false)에만 */}
          {!p.released && req.status === 'NONE' && (
            <div className="rd-ac-reqrow">
              <RdButton kind="secondary" onClick={() => setRequestFor(p)}>돌아가셨음을 알리고 열람 요청</RdButton>
            </div>
          )}
          {!p.released && req.status === 'REQUESTED' && (
            <div className="rd-ac-reqrow rd-ac-reqrow--text">
              <p className="rd-ac-reqtext">
                {req.isMine ? '요청했습니다.' : '가족 중 한 분이 요청했습니다.'} {formatRdMonthDayTime(req.requestedAt)} 접수
              </p>
              {req.canCancel && (
                <RdButton kind="secondary" disabled={busyId === p.id} onClick={() => setCancelFor({ person: p, requestId: req.id })}>요청 취소</RdButton>
              )}
            </div>
          )}
          {!p.released && req.status === 'REJECTED' && (
            <div className="rd-ac-reqrow rd-ac-reqrow--text">
              <p className="rd-ac-reqtext">{req.reason}</p>
              <RdButton kind="secondary" onClick={() => setRequestFor(p)}>다시 요청</RdButton>
            </div>
          )}

          {/* 개봉 뒤 — 가족에게 알리기 · 아직 수락하지 않은 가족(열린 요청이 있을 때만) */}
          {p.released && (
            <>
              <div className="rd-ac-reqrow">
                <RdButton kind="secondary" onClick={() => shareToFamily(p)}>가족에게 알리기</RdButton>
              </div>
              {p.verifiedRequestId && <PendingPanel verificationId={p.verifiedRequestId} />}
            </>
          )}
          {note && <MyResult tone={note.tone}>{note.text}</MyResult>}

          <div className="rd-ac-who-foot">
            <span>{p.acceptedAt ? `${day(p.acceptedAt)} 수락함` : ''}</span>
            <button type="button" className="rd-ac-textdanger" onClick={() => setWithdrawFor(p)}>더 이상 보지 않기</button>
          </div>
        </section>
      );
    });
  }

  return (
    <div className="rd-mp-read rd-ac-shared">
      <RdPageHead title="나에게 공유된 것" />
      {result && <MyResult tone="ok">{result}</MyResult>}
      {content}

      {open?.kind === 'entry' && <EntryDialog entry={open.entry} onClose={() => setOpen(null)} />}
      {open?.kind === 'letter' && <LetterDialog letter={open.letter} onClose={() => setOpen(null)} />}
      {cancelFor && (
        <RdConfirmDialog title="개봉 요청을 취소하시겠습니까?" keepLabel="아니요" doLabel="요청 취소" onKeep={() => setCancelFor(null)} onDo={cancelRequest} />
      )}
      {requestFor && (
        <ReleaseRequestDialog
          designationId={requestFor.id}
          ownerName={requestFor.ownerName}
          onClose={() => setRequestFor(null)}
          onDone={() => {
            setRequestFor(null);
            void load();
          }}
        />
      )}
      {withdrawFor && (
        <WithdrawSharedDialog
          designationId={withdrawFor.id}
          ownerName={withdrawFor.ownerName}
          onClose={() => setWithdrawFor(null)}
          onDone={() => {
            setWithdrawFor(null);
            setResult('더 이상 보지 않습니다.');
            void load();
          }}
        />
      )}
    </div>
  );
}

// ───── 아직 수락하지 않은 가족(00-41 §7.3) — 이름·관계만. 전화번호·이메일은 서버가 내려주지 않는다 ─────
interface PendingRow {
  designationId: string;
  name: string;
  relationship: string;
  relationshipEtc: string | null;
  linkExpired: boolean;
}

function PendingPanel({ verificationId }: { verificationId: string }) {
  const [items, setItems] = useState<PendingPerson[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [link, setLink] = useState<{ id: string; url: string } | null>(null);
  const [msg, setMsg] = useState<{ id: string; text: string } | null>(null);

  const loadPending = useCallback(
    () =>
      apiFetch<PendingRow[]>(`/api/ending-note/release-requests/${verificationId}/pending-family`, 'USER')
        .then((rows) => setItems(rows.map((r) => ({ id: r.designationId, name: r.name, relationship: r.relationship, relationshipEtc: r.relationshipEtc, linkExpired: r.linkExpired }))))
        .catch(() => setItems([])),
    [verificationId],
  );
  useEffect(() => {
    void loadPending();
  }, [loadPending]);

  const reinvite = async (p: PendingPerson) => {
    setBusyId(p.id);
    setMsg(null);
    try {
      const data = await apiFetch<{ inviteToken: string }>(
        `/api/ending-note/release-requests/${verificationId}/pending-family/${p.id}/reinvite`,
        'USER',
        { method: 'POST' },
      );
      setLink({ id: p.id, url: `${window.location.origin}/invite/${data.inviteToken}` });
      await loadPending();
    } catch (e) {
      setMsg({ id: p.id, text: errText(e) });
    } finally {
      setBusyId(null);
    }
  };
  const copy = async (p: PendingPerson, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setMsg({ id: p.id, text: '링크를 복사했습니다.' });
    } catch {
      setMsg({ id: p.id, text: '복사하지 못했습니다. 아래 주소를 직접 복사해 주세요.' });
    }
  };

  if (!items || items.length === 0) return null;

  return (
    <div className="rd-ac-pending">
      <h3 className="rd-ac-sub">아직 수락하지 않은 가족</h3>
      <p className="rd-dialog__desc">초대를 수락하면 그 가족도 고인이 정해 둔 항목을 볼 수 있습니다. 새 링크를 만들면 이전 링크는 쓸 수 없습니다.</p>
      <ul className="rd-ac-pend">
        {items.map((p) => (
          <li key={p.id} className="rd-ac-pend__row">
            <div className="rd-ac-pend__top">
              <span className="rd-ac-pend__name">{p.name} ({relationOf(p.relationship, p.relationshipEtc)})</span>
              <RdBadge kind={p.linkExpired ? 'faint' : 'done'}>{p.linkExpired ? '링크 만료' : '링크 유효'}</RdBadge>
              {/* 유효·만료 둘 다 [초대 링크 다시 만들기]만 있다 — 서버가 기존 링크 주소를 주지 않는다 */}
              <RdButton kind="secondary" place="row" className="rd-ac-pend__btn" disabled={busyId === p.id} onClick={() => reinvite(p)}>
                {busyId === p.id ? '만드는 중…' : '초대 링크 다시 만들기'}
              </RdButton>
            </div>
            {msg?.id === p.id && !link && <p className="rd-ac-pend__msg">{msg.text}</p>}
            {link?.id === p.id && (
              <div className="rd-ac-pend__link">
                {msg?.id === p.id && <p className="rd-ac-pend__msg">{msg.text}</p>}
                <div className="rd-ac-inline">
                  <RdInput readOnly value={link.url} aria-label={`${p.name} 초대 링크`} onFocus={(e) => e.currentTarget.select()} />
                  <RdButton kind="secondary" place="dialog" className="rd-ac-inline__btn" onClick={() => copy(p, link.url)}>링크 복사</RdButton>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ───── 4-14 기록 열기 요청 창 ─────
function ReleaseRequestDialog({ designationId, ownerName, onClose, onDone }: { designationId: string; ownerName: string; onClose: () => void; onDone: () => void }) {
  const [deceased, setDeceased] = useState('');
  const [deathDate, setDeathDate] = useState('');
  const [hall, setHall] = useState('');
  const [phone, setPhone] = useState('');
  const [noHall, setNoHall] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState('');
  const E = '확인이 필요한 항목입니다.';

  const submit = async () => {
    const next: Record<string, string> = {};
    if (!deceased.trim()) next.deceased = E;
    if (!deathDate) next.date = E;
    if (!noHall && !hall.trim()) next.hall = E;
    if (!noHall && !phone.trim()) next.phone = E;
    setErrs(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setServerErr('');
    try {
      await apiFetch('/api/ending-note/release-requests', 'USER', {
        method: 'POST',
        body: JSON.stringify({
          designationId,
          deceasedName: deceased,
          deathDate,
          noFuneralHall: noHall,
          ...(noHall ? {} : { funeralHallName: hall, funeralHallPhone: phone }),
        }),
      });
      onDone();
    } catch (e) {
      setServerErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const count = Object.keys(errs).length;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <RdDialog
      form
      width={560}
      title={`${ownerName} 님의 기록 열기`}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <RdButton kind="secondary" place="dialog" disabled={busy} onClick={onClose}>취소</RdButton>
          <RdButton place="dialog" busy={busy} busyText="요청하는 중…" onClick={submit}>열어 달라고 요청</RdButton>
        </>
      }
    >
      <p className="rd-ac-intro">
        운영자가 장례식장에 확인한 뒤 열립니다. 확인은 영업시간(평일 9시~17시, 주말·공휴일 제외) 기준 6시간 안에 마칩니다. 결과는 이 화면에서 보실 수 있습니다.
      </p>
      <div className="rd-mp-editbody">
        <div className="rd-ac-pair">
          <RdField label="고인 성함" required error={errs.deceased}>
            {(p) => <RdInput {...p} maxLength={50} value={deceased} onChange={(e) => setDeceased(e.target.value)} />}
          </RdField>
          <RdField label="돌아가신 날" required error={errs.date}>
            {(p) => <RdDate {...p} max={today} value={deathDate} onChange={(e) => setDeathDate(e.target.value)} />}
          </RdField>
        </div>
        <div className="rd-ac-pair">
          <RdField label="장례식장 이름" required={!noHall} error={errs.hall}>
            {(p) => <RdInput {...p} maxLength={100} disabled={noHall} value={hall} onChange={(e) => setHall(e.target.value)} />}
          </RdField>
          <RdField label="장례식장 전화번호" required={!noHall} help="운영자가 이 번호로 전화해 확인합니다." error={errs.phone}>
            {(p) => <RdInput {...p} type="tel" inputMode="tel" disabled={noHall} value={phone} onChange={(e) => setPhone(e.target.value)} />}
          </RdField>
        </div>
        <RdCheck
          label="장례식장 없음"
          checked={noHall}
          onChange={(e) => {
            setNoHall(e.target.checked);
            if (e.target.checked) {
              setErrs((x) => {
                const n = { ...x };
                delete n.hall;
                delete n.phone;
                return n;
              });
            }
          }}
        />
        {noHall && <RdNotice>운영자가 전화드려 화장장·장지 등 확인할 곳을 여쭙니다.</RdNotice>}
        {count > 0 && <MyResult tone="err">확인이 필요한 항목이 {count}개 있습니다.</MyResult>}
        {serverErr && <MyResult tone="err">{serverErr}</MyResult>}
      </div>
    </RdDialog>
  );
}

// ───── 4-14 항목 보기 창 · 편지 창 ─────
function EntryDialog({ entry, onClose }: { entry: SharedEntry; onClose: () => void }) {
  const fields = entryFields(entry.section, entry.value);
  return (
    <RdDialog width={560} title={sectionTitle(entry.section)} closeX onClose={onClose} footer={<RdButton place="dialog" onClick={onClose}>닫기</RdButton>}>
      {fields.length === 0 && <p className="rd-dialog__desc">작성된 내용이 없습니다.</p>}
      <MyDl
        rows={[
          ...fields.map((f) => ({ name: f.label, value: f.text, stack: f.text.length > 18 })),
          { name: '최종 수정', value: day(entry.updatedAt) },
        ]}
      />
    </RdDialog>
  );
}

function LetterDialog({ letter, onClose }: { letter: SharedLetter; onClose: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  // 음성은 눌렀을 때 받아 온다 — 지금 화면의 LetterAudio와 같다
  const listen = async () => {
    setListening(true);
    setError('');
    try {
      const res = await apiFetchRaw(`/api/ending-note/family-view/letters/${letter.id}/audio`, 'USER');
      if (!res.ok) {
        setError('음성을 불러오지 못했습니다.');
        return;
      }
      setSrc(URL.createObjectURL(await res.blob()));
    } catch {
      setError('음성을 불러오는 중 오류가 발생했습니다.');
    } finally {
      setListening(false);
    }
  };
  return (
    <RdDialog
      width={560}
      title={letter.title || '편지'}
      closeX
      onClose={onClose}
      footer={
        <>
          {letter.hasAudio && !src && (
            <RdButton kind="secondary" place="dialog" busy={listening} busyText="불러오는 중…" onClick={listen}>음성 듣기</RdButton>
          )}
          <RdButton place="dialog" onClick={onClose}>닫기</RdButton>
        </>
      }
    >
      <div className="rd-mp-editbody">
        {src && <audio controls autoPlay src={src} style={{ width: '100%' }} />}
        {error && <MyResult tone="err">{error}</MyResult>}
        <p className="rd-dialog__desc rd-ac-letter">{letter.body}</p>
        <MyDl rows={[{ name: '작성일', value: day(letter.createdAt) }]} />
      </div>
    </RdDialog>
  );
}

// ───── 4-14 더 이상 보지 않기 창 — 위험 확인 창(붉은 테두리). 사유를 묻지 않고 새 글을 넣지 않는다 ─────
function WithdrawSharedDialog({ designationId, ownerName, onClose, onDone }: { designationId: string; ownerName: string; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/family-designations/accepted/${designationId}/withdraw`, 'USER', { method: 'POST' });
      onDone();
    } catch (e) {
      setError(errText(e));
      setBusy(false);
    }
  };
  return (
    <RdDialog
      danger
      evenButtons
      title="더 이상 보지 않기"
      onClose={() => !busy && onClose()}
      initialFocus="[data-rd-cancel]"
      footer={
        <>
          <RdButton kind="secondary" place="dialog" data-rd-cancel="" disabled={busy} onClick={onClose}>취소</RdButton>
          <RdButton kind="danger" place="dialog" busy={busy} busyText="처리 중…" onClick={go}>더 이상 보지 않기</RdButton>
        </>
      }
    >
      <p className="rd-dialog__desc">
        {ownerName}님이 공유하신 내용을 더 이상 보지 않습니다. 다시 보시려면 {ownerName}님께 다시 요청하셔야 합니다.
      </p>
      {error && <p className="rd-field__error" role="alert"><span>{error}</span></p>}
    </RdDialog>
  );
}
