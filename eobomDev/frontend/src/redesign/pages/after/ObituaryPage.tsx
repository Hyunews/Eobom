import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { OBITUARY_CARD_IMAGE_URL } from '../../../config';
import { ApiError, apiFetch } from '../../../lib/api';
import { formatKST, formatObituaryCardDescription, formatObituaryCardTitle } from '../../../utils/obituaryCard';
import { buildObituarySmsHref, copyObituaryLink, ensureKakaoShareReady, reportObituaryShare, shareViaKakao, shareViaWebShareApi } from '../../../utils/kakaoShare';
import { LoginRequired } from '../../auth/LoginRequired';
import { RdButton, RdOptional, RdRequired, RdTextLink } from '../../parts/RdButtons';
import { RdField, RdInput, RdSaveBar, RdSelect } from '../../parts/RdInputs';
import { RdPageHead } from '../../parts/RdNav';
import { RdConfirmDialog, RdDangerDialog, RdDialog } from '../../parts/RdModal';
import { RdState } from '../../parts/RdState';
import { IconChevronDown, IconChevronRight, IconChevronUp, IconClose, IconErrorCircle, IconPencil, IconWarn } from '../../parts/icons';
import { useIsPhone } from '../../useIsPhone';
import { ObituaryBody } from '../visitor/ObituaryBody';
import type { ExObituary } from '../visitor/visitorData';
import './after.css';

// 10단계 묶음 10-3 · 모바일 부고장 만들기·관리 — 2단계 캔버스 판 2-12~2-19(만들기 · 선택 정보 · 관리 · 공유 · 종료 · 수정 창 · 미리보기 창 · 확인 창 · 상태).
// 서버 `GET /api/me/obituaries` · `GET|PATCH|POST /api/obituaries[/:id]` · `PATCH /api/obituaries/:id/close` · `GET /api/me/memorials`.
// 규칙은 지금 화면(pages/ObituaryPage.tsx)에서 옮겼다 — 정본 07-03 §5.3-2(내 것일 때만 관리 모드) · §6.2(작성 폼) · §6.4(미리보기) · §7(공유 폴백 사다리).
// 카드 제목·설명 만드는 규칙은 지금 코드(utils/obituaryCard)를 그대로 읽는다.

const STORAGE_KEY = 'eobom_my_obituary';
const TITLE_MAKE = '모바일 부고장 작성';
const DESC_MAKE = '고인 성함, 상주, 빈소, 발인 일시만 입력하면 3분 안에 부고장을 만들 수 있습니다.';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

interface Mourner {
  name: string;
  relationship: string;
}
type FieldKey = 'deceased' | 'chief' | 'hall' | 'funeral' | 'bank' | 'holder' | 'accountNo' | 'falseReport' | 'reshared';

interface Ref {
  id: string;
  slug: string;
  memorialSlug: string | null;
}

type Linking = 'idle' | 'making' | 'picker-loading' | 'picker' | 'picker-empty' | 'linking';

function Req() {
  return <RdRequired narrow />;
}

/** 확인 사항 한 줄 — 박스 없이 점선 줄(판 2-12 개발자 수정). 필수/선택 딱지는 문장 앞 */
export function AgreeRow({ id, kind, checked, onChange, error, children }: { id: string; kind: 'req' | 'opt'; checked: boolean; onChange: (v: boolean) => void; error?: string; children: React.ReactNode }) {
  return (
    <div className="rd-af-agree">
      <label htmlFor={id} className="rd-af-agree__lab">
        <input id={id} type="checkbox" className="rd-checkbox" checked={checked} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.checked)} />
        <span>
          {kind === 'req' ? <Req /> : <RdOptional narrow />} {children}
        </span>
      </label>
      {error && (
        <p className="rd-field__error" role="alert">
          <IconErrorCircle />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="rd-container rd-screen">
      <div className="rd-af-skel" role="status" aria-busy="true" aria-label="불러오는 중">
        <div className="rd-af-skel__bar rd-af-skel__bar--title" />
        <div className="rd-af-skel__bar rd-af-skel__bar--sub" />
        <div className="rd-af-skel__grid">
          <div className="rd-af-skel__stage"><div className="rd-af-skel__card" /></div>
          <div className="rd-af-skel__panel"><div className="rd-af-skel__bar" /><div className="rd-af-skel__line" /><div className="rd-af-skel__line" /><div className="rd-af-skel__line" /></div>
        </div>
      </div>
    </div>
  );
}

export function ObituaryPage() {
  return (
    <LoginRequired screenName={TITLE_MAKE} title={TITLE_MAKE} desc={DESC_MAKE}>
      <ObituaryBodyPage />
    </LoginRequired>
  );
}

function ObituaryBodyPage() {
  const phone = useIsPhone();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tick, setTick] = useState(0);

  // §5.3-2 — 관리 모드는 서버가 "당신 것"이라고 확인해준 부고장일 때만 켜진다. 종료·수정은 이 id만 쓴다.
  const [ref, setRef] = useState<Ref | null>(null);
  const startedNew = useRef(false); // 새로 쓰기를 눌렀으면 주소가 바뀌어도 이전 부고장을 다시 불러오지 않는다

  // 만들기 칸 — 필수 4: 고인 성함 · 상주 성함 · 빈소 위치 · 발인 일시
  const [deceased, setDeceased] = useState('');
  const [chief, setChief] = useState('');
  const [relation, setRelation] = useState('');
  const [hall, setHall] = useState('');
  const [funeralAt, setFuneralAt] = useState('');
  const [phoneNo, setPhoneNo] = useState('');
  const [account, setAccount] = useState(false);
  const [bank, setBank] = useState('');
  const [holder, setHolder] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [more, setMore] = useState(false);
  const [deathDate, setDeathDate] = useState('');
  const [hallAddr, setHallAddr] = useState('');
  const [room, setRoom] = useState('');
  const [coffinAt, setCoffinAt] = useState('');
  const [burial, setBurial] = useState('');
  const [mourners, setMourners] = useState<Mourner[]>([]);
  const [falseAgree, setFalseAgree] = useState(false);
  const [reshare, setReshare] = useState(false);
  const [withMemorial, setWithMemorial] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [summary, setSummary] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  // 관리 화면
  const [obituaryUrl, setObituaryUrl] = useState('');
  const [memorialUrl, setMemorialUrl] = useState('');
  const [cardFieldsUpdatedAt, setCardFieldsUpdatedAt] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [isClosed, setIsClosed] = useState(false);
  const [closedAt, setClosedAt] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewNote, setPreviewNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmMemorial, setConfirmMemorial] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [linking, setLinking] = useState<Linking>('idle');
  const [candidates, setCandidates] = useState<{ id: string; deceasedName: string; createdAt: string }[]>([]);
  const [choice, setChoice] = useState('');
  const [memErr, setMemErr] = useState<string | null>(null);
  const [copyNote, setCopyNote] = useState<{ text: string; kind: 'ok' | 'err'; showLink?: boolean } | null>(null);
  const [closing, setClosing] = useState(false);
  const [closeErr, setCloseErr] = useState<string | null>(null);

  const made = !!ref;
  const hasMemorial = !!memorialUrl;

  // 클릭 핸들러 안에서 동기 호출해야 팝업 차단을 피한다(§7) — 그래서 SDK 로드는 들어올 때 미리 시작
  useEffect(() => {
    ensureKakaoShareReady();
  }, []);

  // 새 부고장을 쓸 수 있게 칸을 전부 비운다(종료된 뒤에도 새로 하나 더 쓸 방법이 있어야 한다 — 2026-09-07 사용자 지시)
  const startNew = () => {
    startedNew.current = true;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // 저장 불가 환경 — 힌트일 뿐이다
    }
    setRef(null);
    setMore(false);
    setDeceased(''); setChief(''); setRelation(''); setHall(''); setFuneralAt(''); setPhoneNo('');
    setAccount(false); setBank(''); setHolder(''); setAccountNo('');
    setDeathDate(''); setRoom(''); setHallAddr(''); setCoffinAt(''); setBurial(''); setMourners([]);
    setFalseAgree(false); setReshare(false); setWithMemorial(false);
    setObituaryUrl(''); setMemorialUrl(''); setCardFieldsUpdatedAt(null); setUpdatedAt(null);
    setIsClosed(false); setClosedAt(null);
    setErrors({}); setSummary(false); setSubmitErr(null); setCopyNote(null); setMemErr(null); setCloseErr(null); setLinking('idle');
    if (searchParams.toString()) setSearchParams({}, { replace: true });
  };

  // 어느 부고장을 열지: ?new=1 → 빈 만들기 · ?slug= → 그것 · 없으면 계정 기준 목록에서 진행 중 → 최근 일주일 안에 종료된 것 → 없으면 빈 만들기.
  // slug는 "무엇을 열지" 힌트일 뿐 권한 신호가 아니다 — 남의 것이면 서버가 isOwner:false로 돌려주고 칸을 채우지 않는다(§5.3-2).
  useEffect(() => {
    setLoadFailed(false);
    if (searchParams.get('new')) {
      startNew();
      setLoading(false);
      return;
    }
    const querySlug = searchParams.get('slug');
    if (!querySlug && startedNew.current) {
      setLoading(false);
      return;
    }
    if (querySlug) startedNew.current = false;

    let dead = false;
    const done = () => !dead && setLoading(false);

    const loadBySlug = (slug: string) =>
      apiFetch<any>(`/api/obituaries/${slug}`, 'USER')
        .then((o) => {
          if (dead || !o.isOwner) return;
          const next: Ref = { id: o.obituaryId, slug, memorialSlug: o.memorialSlug };
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ obituaryId: next.id, obituarySlug: slug, memorialSlug: next.memorialSlug }));
          } catch {
            // 힌트일 뿐이다
          }
          setRef(next);
          setDeceased(o.deceasedName || '');
          setDeathDate(o.deceasedDeathDate ? String(o.deceasedDeathDate).slice(0, 16) : '');
          setHall(o.funeralHall || '');
          setHallAddr(o.funeralHallAddr || '');
          setRoom(o.mourningRoom || '');
          setCoffinAt(o.coffinAt ? String(o.coffinAt).slice(0, 16) : '');
          setFuneralAt(o.funeralAt ? String(o.funeralAt).slice(0, 16) : '');
          setBurial(o.burialSite || '');
          setPhoneNo(o.contactPhone || '');
          if (o.account) {
            setAccount(true);
            setBank(o.account.bankName || '');
            setAccountNo(o.account.accountNumber || '');
            setHolder(o.account.holder || '');
          }
          const list: any[] = Array.isArray(o.mourners) ? o.mourners : [];
          const head = list.find((m) => m.isChief);
          if (head) {
            setChief(head.name || '');
            setRelation(head.relationship || '');
          }
          setMourners(list.filter((m) => !m.isChief).map((m) => ({ name: m.name || '', relationship: m.relationship || '' })));
          setCardFieldsUpdatedAt(o.cardFieldsUpdatedAt || null);
          setUpdatedAt(o.updatedAt || null);
          setIsClosed(!!o.isClosed);
          setClosedAt(o.closedAt || null);
          setObituaryUrl(`${window.location.origin}/o/${slug}`);
          setMemorialUrl(o.memorialSlug ? `${window.location.origin}/m/${o.memorialSlug}` : '');
          // 개설 때 이미 한 동의는 수정에서 다시 받지 않는다
          setFalseAgree(true);
          setReshare(true);
        })
        .catch((e) => {
          if (dead) return;
          // 실제로 없어진 경우만 정리하고 빈 만들기로 둔다. 서버에 닿지 못한 것은 불러오기 실패다.
          if (e instanceof ApiError && e.status === 404) {
            try {
              localStorage.removeItem(STORAGE_KEY);
            } catch {
              // 힌트일 뿐이다
            }
          } else setLoadFailed(true);
        })
        .finally(done);

    if (querySlug) {
      loadBySlug(querySlug);
    } else {
      apiFetch<{ slug: string; isClosed: boolean; closedAt: string | null }[]>('/api/me/obituaries', 'USER')
        .then((list) => {
          if (dead) return;
          const active = Array.isArray(list) ? list.find((o) => !o.isClosed) : undefined;
          const recent = Array.isArray(list)
            ? list
                .filter((o) => o.isClosed && o.closedAt && Date.now() - new Date(o.closedAt).getTime() <= SEVEN_DAYS_MS)
                .sort((a, b) => new Date(b.closedAt as string).getTime() - new Date(a.closedAt as string).getTime())[0]
            : undefined;
          const target = active ?? recent;
          if (target) return loadBySlug(target.slug);
          try {
            localStorage.removeItem(STORAGE_KEY);
          } catch {
            // 힌트일 뿐이다
          }
          done();
        })
        .catch(() => {
          if (dead) return;
          setLoadFailed(true);
          done();
        });
    }
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, tick]);

  const card = { deceasedName: deceased, funeralHall: hall, mourningRoom: room, funeralAt, cardFieldsUpdatedAt };
  const cardTitle = deceased.trim() ? formatObituaryCardTitle(card) : '[부고] 故 ○○○ 님';
  const cardDesc = formatObituaryCardDescription(card) || '빈소·발인 정보를 입력하면 여기에 표시됩니다.';

  const clear = (k: FieldKey) => setErrors((e) => ({ ...e, [k]: undefined }));

  // 만들기(POST)와 수정(PATCH)이 같은 검사·같은 본문이다. 동의 2건은 만들 때만 받는다.
  const submit = async () => {
    const e: Partial<Record<FieldKey, string>> = {};
    if (!deceased.trim()) e.deceased = '고인 성함을 입력해 주세요.';
    if (!chief.trim()) e.chief = '상주 성함을 입력해 주세요.';
    if (!hall.trim()) e.hall = '빈소 위치를 입력해 주세요.';
    if (!funeralAt) e.funeral = '발인 일시를 선택해 주세요.';
    if (account) {
      if (!bank.trim()) e.bank = '은행을 입력해 주세요.';
      if (!holder.trim()) e.holder = '예금주를 입력해 주세요.';
      if (!accountNo.trim()) e.accountNo = '계좌번호를 입력해 주세요.';
    }
    if (!ref) {
      if (!falseAgree) e.falseReport = '확인이 필요한 항목입니다.';
      if (!reshare) e.reshared = '확인이 필요한 항목입니다.';
    }
    const n = Object.keys(e).length;
    setErrors(e);
    setSummary(n > 0);
    if (n > 0) return;

    setBusy(true);
    setSubmitErr(null);
    setCopyNote(null);
    const payload = {
      deceasedName: deceased.trim(),
      deathDate: deathDate || undefined,
      chiefMournerName: chief.trim(),
      chiefMournerRelationship: relation.trim() || undefined,
      mourners: mourners.filter((m) => m.name.trim()).map((m) => ({ name: m.name.trim(), relationship: m.relationship.trim() || undefined })),
      funeralHall: hall.trim(),
      funeralHallAddr: hallAddr.trim() || undefined,
      mourningRoom: room.trim() || undefined,
      coffinAt: coffinAt || undefined,
      funeralAt,
      burialSite: burial.trim() || undefined,
      contactPhone: phoneNo.trim() || undefined,
      accountEnabled: account,
      accountBankName: account ? bank.trim() : undefined,
      accountNumber: account ? accountNo.trim() : undefined,
      accountHolder: account ? holder.trim() : undefined,
      falseReportAgreed: falseAgree,
      resharedNoticeAck: reshare,
      // 개설에서만 뜻이 있다 — 뒤늦게 추모관을 잇는 건 공유 패널의 버튼(handleMakeMemorial)이 한다
      ...(ref ? {} : { createMemorial: withMemorial }),
    };
    try {
      if (!ref) {
        const data = await apiFetch<any>('/api/obituaries', 'USER', { method: 'POST', body: JSON.stringify(payload) });
        const next: Ref = { id: data.obituaryId, slug: data.obituarySlug, memorialSlug: data.memorialSlug ?? null };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ obituaryId: next.id, obituarySlug: next.slug, memorialSlug: next.memorialSlug }));
        } catch {
          // 힌트일 뿐이다
        }
        startedNew.current = false;
        setRef(next);
        setObituaryUrl(data.obituaryUrl);
        setMemorialUrl(data.memorialUrl || '');
        setCardFieldsUpdatedAt(null);
        setUpdatedAt(new Date().toISOString());
        setIsClosed(false);
        setClosedAt(null);
      } else {
        // §5.3-2 — localStorage가 아니라 서버가 확인해준 id로 수정한다
        const data = await apiFetch<any>(`/api/obituaries/${ref.id}`, 'USER', { method: 'PATCH', body: JSON.stringify(payload) });
        setUpdatedAt(data.updatedAt);
        if (data.cardFieldsChanged) setCardFieldsUpdatedAt(data.cardFieldsUpdatedAt);
        setEditOpen(false);
      }
    } catch (err) {
      setSubmitErr(err instanceof ApiError ? err.message : '서버와 통신 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  };

  /** 만들기·잇기 둘 다 응답에 memorialUrl·memorialSlug가 실려 온다 — 화면 상태와 로컬 힌트에 같이 반영 */
  const applyLinked = (data: { memorialUrl?: string; memorialSlug?: string }) => {
    if (!data.memorialUrl) return;
    setMemorialUrl(data.memorialUrl);
    setRef((prev) => (prev ? { ...prev, memorialSlug: data.memorialSlug ?? null } : prev));
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...JSON.parse(raw), memorialSlug: data.memorialSlug }));
    } catch {
      // 힌트일 뿐이다
    }
  };

  // 사후 연결(00-13 §4.5-4-2 ㉮) — 추모관 만들기. 다른 칸은 건드리지 않게 최소 본문만 보낸다.
  const handleMakeMemorial = async () => {
    if (!ref) return;
    setConfirmMemorial(false);
    setMemErr(null);
    setLinking('making');
    try {
      const data = await apiFetch<any>(`/api/obituaries/${ref.id}`, 'USER', { method: 'PATCH', body: JSON.stringify({ createMemorial: true, falseReportAgreed: true }) });
      applyLinked(data);
    } catch (e) {
      setMemErr(e instanceof ApiError ? e.message : '추모관 연결 중 오류가 발생했습니다.');
    } finally {
      setLinking('idle');
    }
  };

  // 따로 만든 추모관 잇기(00-13 §4.5-4-2 ㉮) — 내 추모관 중 다른 부고장에 이어지지 않은 것(서버가 같은 조건으로 다시 검사한다)
  const openPicker = async () => {
    setMemErr(null);
    setLinking('picker-loading');
    try {
      const list = await apiFetch<any[]>('/api/me/memorials', 'USER');
      const free = list.filter((m) => !m.obituaryId && !m.closedAt && !m.hiddenAt);
      setCandidates(free);
      setChoice(free[0]?.id ?? '');
      setLinking(free.length === 0 ? 'picker-empty' : 'picker');
    } catch (e) {
      setMemErr(e instanceof ApiError ? e.message : '추모관 목록을 불러오지 못했습니다.');
      setLinking('idle');
    }
  };
  const handleLink = async () => {
    if (!ref || !choice) return;
    setMemErr(null);
    setLinking('linking');
    try {
      const data = await apiFetch<any>(`/api/obituaries/${ref.id}`, 'USER', { method: 'PATCH', body: JSON.stringify({ memorialId: choice }) });
      applyLinked(data);
      setLinking('idle');
    } catch (e) {
      setMemErr(e instanceof ApiError ? e.message : '추모관 연결 중 오류가 발생했습니다.');
      setLinking('picker');
    }
  };

  // 공유 폴백 사다리(§7): 1순위 카카오톡 → 2순위 웹 공유 → 3순위 링크 복사. 하나라도 되면 공유 집계(§9 9-1)를 부른다.
  const handleShare = async () => {
    if (!obituaryUrl || !ref) return;
    setCopyNote(null);
    const params = { title: cardTitle, description: cardDesc, imageUrl: OBITUARY_CARD_IMAGE_URL, url: obituaryUrl, buttonLabel: '부고 보기' };
    if (shareViaKakao(params)) {
      reportObituaryShare(ref.slug);
      return;
    }
    if (await shareViaWebShareApi(params)) {
      reportObituaryShare(ref.slug);
      return;
    }
    const copied = await copyObituaryLink(obituaryUrl);
    if (copied) reportObituaryShare(ref.slug);
    setCopyNote(
      copied
        ? { text: '카카오톡 공유를 열 수 없어 링크를 복사했습니다. 대화방에 붙여넣어 전달해 주세요.', kind: 'ok' }
        : { text: '공유에 실패했습니다. 아래 링크를 직접 복사해 주세요.', kind: 'err', showLink: true },
    );
  };
  const handleCopy = async () => {
    if (!obituaryUrl) return;
    const ok = await copyObituaryLink(obituaryUrl);
    setCopyNote(ok ? { text: '링크가 복사되었습니다.', kind: 'ok' } : { text: '복사에 실패했습니다. 링크를 직접 선택해 복사해 주세요.', kind: 'err', showLink: true });
  };

  // §6.2-3·§9 #9 — 연락처·계좌 노출을 실제로 막는 유일한 완화책. 되돌릴 수 없다.
  // §5.3-2 — 서버가 준 id로 종료한다. 그래야 기기를 바꿔도 종료라는 유일한 회수 수단이 살아 있다.
  const handleClose = async () => {
    if (!ref || isClosed) return;
    setClosing(true);
    setCloseErr(null);
    try {
      const data = await apiFetch<{ closedAt: string }>(`/api/obituaries/${ref.id}/close`, 'USER', { method: 'PATCH' });
      setIsClosed(true);
      setClosedAt(data.closedAt);
      setConfirmClose(false);
    } catch (e) {
      setConfirmClose(false);
      setCloseErr(e instanceof ApiError ? e.message : '서버와 통신 중 오류가 발생했습니다.');
    } finally {
      setClosing(false);
    }
  };

  // 07-03 §6.4 ⓑ — 폼 값 → 조문객 화면 값. 미리보기 창 한 곳에서만 쓴다(조회수 오염 0)
  const previewData = (): ExObituary => ({
    deceasedName: deceased,
    deceasedDeathDate: deathDate || null,
    funeralHall: hall || null,
    funeralHallAddr: hallAddr || null,
    mourningRoom: room || null,
    coffinAt: coffinAt || null,
    funeralAt,
    burialSite: burial || null,
    mourners: [
      ...(chief.trim() ? [{ name: chief, relationship: relation, isChief: true }] : []),
      ...mourners.filter((m) => m.name.trim()).map((m) => ({ ...m, isChief: false })),
    ],
    contactPhone: phoneNo || undefined,
    memorialSlug: ref?.memorialSlug ?? null,
    updatedAt: updatedAt ?? new Date().toISOString(),
    account: account ? { bankName: bank || null, accountNumber: accountNo || null, holder: holder || null } : undefined,
  });

  const copyPreview = async () => {
    const ok = await copyObituaryLink(obituaryUrl);
    setPreviewNote(ok ? { ok: true, text: '링크가 복사되었습니다.' } : { ok: false, text: '복사에 실패했습니다. 주소창의 링크를 직접 복사해 주세요.' });
  };

  if (loading) return <Skeleton />;
  if (loadFailed) {
    return (
      <div className="rd-container rd-screen">
        <RdState kind="error" title="화면을 불러오지 못했습니다" desc="잠시 뒤 다시 열어 주세요. 계속되면 카카오톡으로 알려 주세요.">
          <RdButton kind="secondary" place="row" onClick={() => navigate('/preview/landing')}>홈으로</RdButton>
          <RdButton place="row" onClick={() => { setLoading(true); setTick((t) => t + 1); }}>새로 고침</RdButton>
        </RdState>
      </div>
    );
  }

  const title = made ? '부고장 관리' : TITLE_MAKE;
  const desc = made ? '입력한 내용은 즉시 부고장 페이지에 반영됩니다. 빈소·발인 등이 바뀌면 아래에서 고쳐주세요.' : DESC_MAKE;

  const kakaoCard = (
    <div className="rd-af-kcard">
      {made && !isClosed && (
        <button type="button" className="rd-af-kcard__edit" aria-label="부고장 정보 수정" onClick={() => { setSubmitErr(null); setSummary(false); setEditOpen(true); }}>
          <IconPencil size={16} />
          <span>수정하기</span>
        </button>
      )}
      <div className="rd-af-kcard__img"><img src={OBITUARY_CARD_IMAGE_URL} alt="근조 카드 이미지" /></div>
      <div className="rd-af-kcard__body">
        <p className="rd-af-kcard__title">{cardTitle}</p>
        <p className="rd-af-kcard__desc">{cardDesc}</p>
      </div>
      <div className="rd-af-kcard__cta">부고장 보기</div>
      <div className="rd-af-kcard__foot">이어봄 <IconChevronRight size={14} /></div>
    </div>
  );

  /** 입력 칸 묶음(만들기와 수정 창이 같다). 수정 창은 확인 사항이 없다 */
  const fields = (
    <>
      <section className="rd-af-sec">
        <h3 className="rd-af-sec__title">기본 정보</h3>
        <RdField label="고인 성함" required error={errors.deceased}>
          {(p) => <RdInput {...p} placeholder="예: 홍길동" value={deceased} onChange={(e) => { setDeceased(e.target.value); clear('deceased'); }} />}
        </RdField>
        <div className="rd-af-row2">
          <RdField label="상주 성함" required error={errors.chief}>
            {(p) => <RdInput {...p} placeholder="예: 홍상주" value={chief} onChange={(e) => { setChief(e.target.value); clear('chief'); }} />}
          </RdField>
          <RdField label="고인과의 관계">
            {(p) => <RdInput {...p} placeholder="상주" value={relation} onChange={(e) => setRelation(e.target.value)} />}
          </RdField>
        </div>
      </section>
      <section className="rd-af-sec">
        <h3 className="rd-af-sec__title">빈소와 발인</h3>
        <RdField label="빈소 위치" required error={errors.hall}>
          {(p) => <RdInput {...p} placeholder="예: 서울 평안 장례식장" value={hall} onChange={(e) => { setHall(e.target.value); clear('hall'); }} />}
        </RdField>
        <RdField label="발인 일시" required error={errors.funeral}>
          {(p) => <RdInput {...p} type="datetime-local" value={funeralAt} onChange={(e) => { setFuneralAt(e.target.value); clear('funeral'); }} />}
        </RdField>
      </section>
      <section className="rd-af-sec">
        <h3 className="rd-af-sec__title">연락처와 마음 전하실 곳</h3>
        <RdField label="연락처" help="입력하신 번호는 부고장을 받은 모든 분에게 보입니다.">
          {(p) => <RdInput {...p} type="tel" placeholder="010-0000-0000" value={phoneNo} onChange={(e) => setPhoneNo(e.target.value)} />}
        </RdField>
        <label className="rd-af-toggle">
          <input type="checkbox" className="rd-checkbox" checked={account} onChange={(e) => setAccount(e.target.checked)} />
          <span>
            <span>마음 전하실 곳 표시</span>
            <span className="rd-af-toggle__sub">조문객에게 계좌번호를 보여줍니다.</span>
          </span>
        </label>
        {account && (
          <>
            <div className="rd-af-warnbox" role="note"><IconWarn size={20} /><b>이 계좌번호는 부고장을 받은 분이 다시 공유할 수 있습니다.</b></div>
            <div className="rd-af-row2 rd-af-row2--even">
              <RdField label="은행" error={errors.bank}>
                {(p) => <RdInput {...p} placeholder="예: 국민은행" value={bank} onChange={(e) => { setBank(e.target.value); clear('bank'); }} />}
              </RdField>
              <RdField label="예금주" error={errors.holder}>
                {(p) => <RdInput {...p} placeholder="예금주" value={holder} onChange={(e) => { setHolder(e.target.value); clear('holder'); }} />}
              </RdField>
            </div>
            <RdField label="계좌번호" error={errors.accountNo}>
              {(p) => <RdInput {...p} placeholder="계좌번호" value={accountNo} onChange={(e) => { setAccountNo(e.target.value); clear('accountNo'); }} />}
            </RdField>
          </>
        )}
      </section>
      <div className="rd-af-more">
        <button type="button" className="rd-af-more__head" aria-expanded={more} onClick={() => setMore((v) => !v)}>
          <span className="rd-af-more__text">
            <span className="rd-af-more__title">선택 정보</span>
            <span className="rd-af-more__sub">별세 일시 · 빈소 주소 · 호실 · 입관 · 장지 · 유족</span>
          </span>
          {more ? <IconChevronUp size={20} /> : <IconChevronDown size={20} />}
        </button>
        {more && (
          <div className="rd-af-more__body">
            <RdField label="별세 일시">{(p) => <RdInput {...p} type="datetime-local" value={deathDate} onChange={(e) => setDeathDate(e.target.value)} />}</RdField>
            <RdField label="빈소 주소 (길찾기용)">{(p) => <RdInput {...p} placeholder="예: 서울특별시 강남구 ..." value={hallAddr} onChange={(e) => setHallAddr(e.target.value)} />}</RdField>
            <div className="rd-af-row2 rd-af-row2--even">
              <RdField label="호실">{(p) => <RdInput {...p} placeholder="예: 201호" value={room} onChange={(e) => setRoom(e.target.value)} />}</RdField>
              <RdField label="입관">{(p) => <RdInput {...p} type="datetime-local" value={coffinAt} onChange={(e) => setCoffinAt(e.target.value)} />}</RdField>
            </div>
            <RdField label="장지">{(p) => <RdInput {...p} placeholder="예: OO추모공원" value={burial} onChange={(e) => setBurial(e.target.value)} />}</RdField>
            <div className="rd-af-mourners">
              <p className="rd-af-mourners__name">유족 추가</p>
              {mourners.map((m, i) => (
                <div className="rd-af-mourner" key={i}>
                  <RdField label="관계">{(p) => <RdInput {...p} placeholder="예: 장남" value={m.relationship} onChange={(e) => setMourners((l) => l.map((x, j) => (j === i ? { ...x, relationship: e.target.value } : x)))} />}</RdField>
                  <RdField label="성함">{(p) => <RdInput {...p} placeholder="성함" value={m.name} onChange={(e) => setMourners((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />}</RdField>
                  <button type="button" className="rd-af-iconbtn" aria-label="유족 삭제" onClick={() => setMourners((l) => l.filter((_, j) => j !== i))}><IconClose size={18} /></button>
                </div>
              ))}
              <RdButton kind="secondary" place="row" className="rd-af-addbtn" onClick={() => setMourners((l) => [...l, { name: '', relationship: '' }])}>+ 유족 추가</RdButton>
            </div>
          </div>
        )}
      </div>
    </>
  );

  // ───── 만들기 ─────
  if (!made) {
    const errCount = summary ? Object.values(errors).filter(Boolean).length : 0;
    return (
      <div className="rd-container rd-screen">
        <RdPageHead title={title} desc={desc} />
        <div className="rd-af-make">
          <form className="rd-af-make__form" noValidate onSubmit={(e) => e.preventDefault()}>
            {fields}
            {phone && (
              <section className="rd-af-sec" aria-label="카카오톡 카드 미리보기">
                <h3 className="rd-af-sec__title">카드 미리보기</h3>
                <div className="rd-af-stage">{kakaoCard}</div>
              </section>
            )}
            <section className="rd-af-sec">
              <h3 className="rd-af-sec__title">확인 사항</h3>
              <AgreeRow id="ob-false" kind="req" checked={falseAgree} error={errors.falseReport} onChange={(v) => { setFalseAgree(v); if (v) clear('falseReport'); }}>
                허위로 부고장을 개설할 경우 법적 책임을 질 수 있다는 점에 동의합니다.
              </AgreeRow>
              <AgreeRow id="ob-reshare" kind="req" checked={reshare} error={errors.reshared} onChange={(v) => { setReshare(v); if (v) clear('reshared'); }}>
                이 부고장을 전달받은 분이 다시 다른 곳에 공유할 수 있다는 점을 확인했습니다.
              </AgreeRow>
              {/* 부고장 개설이 추모관을 자동으로 만들지 않는다(09-07) — 켠 때만 함께 만든다. 나중에는 관리 화면의 [추모관 만들기]로 */}
              <AgreeRow id="ob-memorial" kind="opt" checked={withMemorial} onChange={setWithMemorial}>
                추모관도 함께 만들기, 헌화·방명록 공간 (나중에 따로 만들 수 있습니다.)
              </AgreeRow>
            </section>
            {submitErr && <p className="rd-field__error" role="alert"><IconErrorCircle /><span>{submitErr}</span></p>}
            <RdSaveBar errorCount={errCount}>
              <RdButton place="bar" busy={busy} busyText="처리 중…" onClick={submit}>부고장 만들기</RdButton>
            </RdSaveBar>
          </form>
          {!phone && (
            <aside className="rd-af-make__side" aria-label="카카오톡 카드 미리보기">
              <h3 className="rd-af-sec__title">카드 미리보기</h3>
              <div className="rd-af-stage">{kakaoCard}</div>
            </aside>
          )}
        </div>
      </div>
    );
  }

  // ───── 관리 ─────
  const memorialControls = hasMemorial ? (
    <RdTextLink external href={memorialUrl}>{isClosed ? '연결된 추모관은 계속 열람할 수 있습니다' : '연결된 추모관 미리 보기'}</RdTextLink>
  ) : (
    <div className="rd-af-memctl">
      <RdButton kind="secondary" busy={linking === 'making'} busyText="만드는 중..." onClick={() => setConfirmMemorial(true)} disabled={linking !== 'idle' && linking !== 'making'}>추모관 만들기</RdButton>
      {linking === 'idle' && <RdButton kind="secondary" onClick={openPicker}>내 추모관 잇기</RdButton>}
      {memErr && <p className="rd-field__error" role="alert"><IconErrorCircle /><span>{memErr}</span></p>}
      {linking === 'picker-loading' && <p className="rd-af-memctl__note" role="status">불러오는 중...</p>}
      {(linking === 'picker' || linking === 'linking') && (
        <div className="rd-af-pick">
          <RdField label="이을 추모관">
            {(p) => (
              <RdSelect {...p} value={choice} disabled={linking === 'linking'} onChange={(e) => setChoice(e.target.value)}>
                {candidates.map((m) => (
                  <option key={m.id} value={m.id}>{m.deceasedName} · {formatKST(m.createdAt)} 개설</option>
                ))}
              </RdSelect>
            )}
          </RdField>
          <div className="rd-af-pick__btns">
            <RdButton kind="secondary" place="row" disabled={linking === 'linking'} onClick={() => setLinking('idle')}>취소</RdButton>
            <RdButton place="row" busy={linking === 'linking'} busyText="잇는 중..." disabled={!choice} onClick={handleLink}>잇기</RdButton>
          </div>
        </div>
      )}
      {linking === 'picker-empty' && (
        <p className="rd-af-memctl__note">이을 수 있는 추모관이 없습니다. 다른 부고장에 이어졌거나 닫힌 추모관은 목록에 나오지 않습니다.</p>
      )}
    </div>
  );

  const sharePanel = isClosed ? (
    <div className="rd-af-share">
      <div className="rd-af-closednote">
        <p>종료된 부고장입니다. 조문객은 더 이상 이 링크로 볼 수 없습니다</p>
        <p>{closedAt ? `(${formatKST(closedAt)} 종료).` : '(발인 3일 경과로 자동 종료).'}</p>
      </div>
      <RdButton onClick={startNew}>+ 새 부고장 작성하기</RdButton>
      <div className="rd-af-share__rule">{memorialControls}</div>
    </div>
  ) : (
    <div className="rd-af-share">
      {cardFieldsUpdatedAt && (
        <div className="rd-af-warnbox" role="alert"><IconWarn size={20} /><b>이미 보낸 카드에는 반영되지 않습니다. 아래 버튼으로 다시 공유해 주세요.</b></div>
      )}
      <h3 className="rd-af-share__title">부고장 공유</h3>
      <RdButton kind="secondary" className="rd-af-kakao" onClick={handleShare}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="#191919" aria-hidden="true"><path d="M12 3.5c-5.2 0-9.5 3.3-9.5 7.5 0 2.7 1.8 5.1 4.5 6.4l-1 3.6c-.1.3.3.6.6.4l4.3-2.9c.4 0 .7.1 1.1.1 5.2 0 9.5-3.3 9.5-7.5S17.2 3.5 12 3.5z" /></svg>
        카카오톡으로 부고 알리기
      </RdButton>
      <RdButton kind="secondary" onClick={() => { setPreviewNote(null); setPreviewOpen(true); }}>조문객 화면 미리보기</RdButton>
      <div className="rd-af-share__two">
        <RdButton kind="secondary" onClick={handleCopy}>링크 복사</RdButton>
        {/* 문자 보내기는 휴대폰 문자 앱이 있어야 열린다 — 데스크톱에서는 두지 않는다(§7) */}
        {phone && (
          <a className="rd-btn rd-btn--secondary" href={buildObituarySmsHref(obituaryUrl, deceased)}>문자로 보내기</a>
        )}
      </div>
      {copyNote && (
        copyNote.kind === 'err' ? (
          <p className="rd-field__error" role="alert"><IconErrorCircle /><span>{copyNote.text}</span></p>
        ) : (
          <p className="rd-af-share__note" role="status">{copyNote.text}</p>
        )
      )}
      {copyNote?.showLink && <RdInput aria-label="부고장 링크" readOnly value={obituaryUrl} />}
      <div className="rd-af-share__rule">{memorialControls}</div>
      {updatedAt && <p className="rd-af-share__time">최종 수정: {formatKST(updatedAt)}</p>}
      <div className="rd-af-share__close">
        <RdButton busy={closing} busyText="종료 중..." onClick={() => setConfirmClose(true)}>부고장 종료</RdButton>
        {closeErr && <p className="rd-field__error" role="alert"><IconErrorCircle /><span>{closeErr}</span></p>}
        <p className="rd-af-share__time">종료하지 않아도 발인 3일 후 자동으로 종료됩니다.</p>
      </div>
    </div>
  );

  return (
    <div className="rd-container rd-screen">
      <RdPageHead title={title} desc={desc} />
      <div className="rd-af-manage">
        <div className="rd-af-manage__card">
          <p className="rd-af-manage__label">카카오톡 카드 미리보기</p>
          <div className="rd-af-stage">{kakaoCard}</div>
        </div>
        {sharePanel}
      </div>

      {editOpen && (
        <RdDialog
          form
          width={560}
          title="부고장 수정"
          closeX
          onClose={() => setEditOpen(false)}
          footer={
            <>
              <RdButton kind="secondary" place="dialog" disabled={busy} onClick={() => setEditOpen(false)}>취소</RdButton>
              <RdButton place="dialog" busy={busy} busyText="저장 중…" onClick={submit}>수정 사항 저장</RdButton>
            </>
          }
        >
          <div className="rd-af-editbody">
            {fields}
            {summary && Object.values(errors).some(Boolean) && (
              <p className="rd-field__error" role="alert"><IconErrorCircle /><span>확인이 필요한 항목이 {Object.values(errors).filter(Boolean).length}개 있습니다.</span></p>
            )}
            {submitErr && <p className="rd-field__error" role="alert"><IconErrorCircle /><span>{submitErr}</span></p>}
          </div>
        </RdDialog>
      )}

      {previewOpen && (
        <RdDialog
          width={960}
          title="조문객 화면 미리보기"
          closeX
          onClose={() => setPreviewOpen(false)}
          footer={<RdButton kind="secondary" place="dialog" onClick={() => setPreviewOpen(false)}>닫기</RdButton>}
        >
          <p className="rd-dialog__desc">조문객에게 보이는 화면입니다. 수정하면 이 화면은 바로 바뀌지만, 이미 보낸 카카오톡 카드는 바뀌지 않습니다.</p>
          {/* 서버를 다시 부르지 않고 이미 든 폼 값을 그대로 쓴다(§6.4 ⓑ). 지금 화면처럼 [링크 복사]를 둔다 */}
          <div className="rd-vs-modalframe">
            <ObituaryBody data={previewData()} feedback={previewNote} onCopy={copyPreview} />
          </div>
        </RdDialog>
      )}

      {confirmMemorial && (
        <RdConfirmDialog
          title="추모관을 만들어 이 부고장에 연결합니다."
          desc="허위로 추모관을 개설할 경우 법적 책임을 질 수 있다는 점에 동의하십니까?"
          keepLabel="취소"
          doLabel="확인"
          onKeep={() => setConfirmMemorial(false)}
          onDo={handleMakeMemorial}
        />
      )}

      {confirmClose && (
        <RdDangerDialog
          title="부고장을 종료하시겠어요?"
          desc="종료하면 조문객은 더 이상 이 링크로 볼 수 없습니다. 되돌릴 수 없습니다."
          doLabel="부고장 종료"
          doKind="primary"
          busyText="종료 중..."
          busy={closing}
          onCancel={() => setConfirmClose(false)}
          onDo={handleClose}
        />
      )}
    </div>
  );
}
