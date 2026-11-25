import React, { useEffect, useState } from 'react';
import { RdButton } from '../../parts/RdButtons';
import { RdCheck, RdField, RdInput, RdSelect } from '../../parts/RdInputs';
import { RdTabs } from '../../parts/RdNav';
import { RdConfirmDialog, RdDangerDialog, RdDialog, useRdToast } from '../../parts/RdModal';
import { RdState } from '../../parts/RdState';
import { AdminShellFor, AdminTitle, IconKey } from './AdminShell';
import {
  AdminDetailCard, AdminKv, AdminListScreen, AdminPager, AdminRowText, AdminViewNotice, SuperButton, useIsSuper,
  type AdminPhase,
} from './AdminKit';
import { adminApi, failText } from './adminApi';
import {
  ADMIN_PAGE_SIZE, DV_METHOD_LABEL, DV_REJECT_LABEL, PURGE_KIND_LABEL, PURGE_KIND_TIP,
  daysSince, dvDeadline, remaining, ymd, ymdHm,
  type ArchiveTodo, type DeathVerificationRow, type PurgeItem, type PurgeKind, type PurgeLog,
} from './adminLabels';
import { useAdminList } from './useAdminData';
import { phoneText } from '../partner/partnerApi';

// 8단계 묶음 13 · 사후 처리 — 사망 확인 · 유족메시지 파기. 정본: 00-41 §5.3 · 00-37 §4.1 · 06-05 §5.6-8-3 · 판 6-20·6-22.
// 🔴 본문 열람 화면은 만들지 않는다(§3.1): 응답에 엔딩노트 본문·섹션 제목·편지·편지 제목·회원 이름이 없다.
// 🔄 10-8: 실서버 연결 — GET /admin/death-verifications(+/:id) · PATCH …/verify · …/reject / GET /admin/farewell-purge/expired · pending-archive · logs · POST …/execute.
// 🔴 파기 실행은 SUPERADMIN만(서버 requireSuperAdmin) · 건수 직접 입력 + 비밀번호 재입력은 서버가 다시 검사한다. 이 화면은 사람이 누를 때만 실행된다.

const DV_RELATION_LABELS: Record<string, string> = { SPOUSE: '배우자', CHILD: '자녀', PARENT: '부모', SIBLING: '형제자매', OTHER: '기타' };

// ───────────── 사망 확인 ─────────────
const DEADLINE_TAG = {
  'over-due': { tone: 'danger', text: '대외 마감 초과' },
  'over-target': { tone: 'state', text: '내부 목표 초과' },
  ok: { tone: 'state', text: '접수' },
} as const;

const relationText = (rel: string | null | undefined, etc: string | null | undefined) =>
  rel === 'OTHER' && etc ? etc : (rel ? DV_RELATION_LABELS[rel] ?? rel : '');

const mapDeaths = (data: any): DeathVerificationRow[] =>
  (Array.isArray(data?.items) ? data.items : []).map((r: any) => ({
    id: r.id,
    deceasedName: r.deceasedName,
    memberName: r.memberName ?? '',
    requestedAt: r.requestedAt,
    dueAt: r.dueAt,
    targetAt: r.targetAt,
    funeralHallName: r.funeralHallName ?? null,
    funeralHallPhone: r.funeralHallPhone ? phoneText(r.funeralHallPhone) : null,
    requesterName: r.requesterName ?? '',
    requesterRelation: relationText(r.requesterRelationship, r.requesterRelationshipEtc),
    requesterPhone: null,
  }));

export function AdminDeathPage() {
  const isSuper = useIsSuper();
  // 목록은 REQUESTED만, dueAt 오래된 순(00-41 §5.3) — 서버가 그 순서로 준다
  const { rows, phase, reload } = useAdminList('/api/admin/death-verifications', mapDeaths);
  const [method, setMethod] = useState('FUNERAL_HALL');
  const [rejectCode, setRejectCode] = useState('HALL_NOT_FOUND');
  const [dlg, setDlg] = useState<{ kind: 'verify' | 'reject'; id: string } | null>(null);
  const toast = useRdToast();

  const find = (id: string) => rows.find((r) => r.id === id)!;

  const run = async (id: string, kind: 'verify' | 'reject') => {
    try {
      await adminApi(`/api/admin/death-verifications/${encodeURIComponent(id)}/${kind}`, {
        method: 'PATCH',
        body: kind === 'verify' ? { method: methodOf(find(id)) } : { reasonCode: rejectCode },
      });
      toast.show(kind === 'verify' ? '확인 완료로 처리했습니다.' : '반려했습니다.');
      reload();
    } catch (e) {
      const m = failText(e);
      if (m) toast.show(m, 'warn');
    }
    setDlg(null);
  };

  // 장례식장 이름이 없는 건은 "장례식장 전화 확인"을 고를 수 없다(지금 코드와 같다) — 그때는 기타만 남는다
  const methodOf = (r: DeathVerificationRow) => (!r.funeralHallName && method === 'FUNERAL_HALL' ? 'OTHER' : method);

  const detail = (id: string) => {
    const r = find(id);
    return <DeathDetail key={id} row={r} method={methodOf(r)} rejectCode={rejectCode} isSuper={isSuper} onMethod={setMethod} onRejectCode={setRejectCode} onDlg={(kind) => setDlg({ kind, id })} />;
  };

  const target = dlg ? rows.find((r) => r.id === dlg.id) ?? null : null;
  return (
    <AdminListScreen
      current="death"
      title="사망 확인"
      phase={phase}
      items={rows.map((r) => {
        const tag = DEADLINE_TAG[dvDeadline(r)];
        return {
          id: r.id,
          node: <AdminRowText top={`故 ${r.deceasedName}`} tone={tag.tone} status={tag.text} lines={[`접수 ${ymdHm(r.requestedAt)}`, `대외 마감 ${remaining(r.dueAt)}`]} />,
        };
      })}
      renderDetail={detail}
      emptyTitle="대기 중인 사망 확인 요청이 없습니다."
      extra={
        <>
          {toast.node}
          {target && dlg?.kind === 'verify' && (
            <RdConfirmDialog
              title="확인 완료로 처리할까요?"
              desc={`故 ${target.deceasedName} · ${DV_METHOD_LABEL[methodOf(target)]}. 처리하면 요청자에게 기록이 열립니다.`}
              keepLabel="취소"
              doLabel="확인"
              onKeep={() => setDlg(null)}
              onDo={() => run(target.id, 'verify')}
            />
          )}
          {target && dlg?.kind === 'reject' && (
            <RdDangerDialog
              title="사망 확인을 반려할까요?"
              desc={`故 ${target.deceasedName} · ${DV_REJECT_LABEL[rejectCode]}. 요청자에게는 사유 코드만 전해지고, 반려한 요청은 되돌릴 수 없습니다.`}
              doLabel="확인"
              busyText="처리 중…"
              onCancel={() => setDlg(null)}
              onDo={() => run(target.id, 'reject')}
            />
          )}
        </>
      }
    />
  );
}

/** 고른 건의 상세 — 요청자 전화번호는 상세 응답에만 있다(GET /admin/death-verifications/:id, 열람 기록이 남는다) */
function DeathDetail({
  row, method, rejectCode, isSuper, onMethod, onRejectCode, onDlg,
}: {
  row: DeathVerificationRow;
  method: string;
  rejectCode: string;
  isSuper: boolean;
  onMethod: (v: string) => void;
  onRejectCode: (v: string) => void;
  onDlg: (kind: 'verify' | 'reject') => void;
}) {
  const [phone, setPhone] = useState<string | null>(null);
  const [phase, setPhase] = useState<AdminPhase>('loading');
  useEffect(() => {
    let alive = true;
    adminApi<any>(`/api/admin/death-verifications/${encodeURIComponent(row.id)}`)
      .then((r) => {
        if (!alive) return;
        setPhone(r.data?.requesterPhone ? phoneText(r.data.requesterPhone) : null);
        setPhase('ready');
      })
      .catch((e) => alive && !(e as { expired?: boolean }).expired && setPhase('fail'));
    return () => {
      alive = false;
    };
  }, [row.id]);

  const tag = DEADLINE_TAG[dvDeadline(row)];
  const hasHall = !!row.funeralHallName;
  return (
    <AdminDetailCard title={`故 ${row.deceasedName}`} tone={tag.tone} status={tag.text}>
      <AdminKv
        rows={[
          ['접수', ymdHm(row.requestedAt)],
          ['대외 마감', `${ymdHm(row.dueAt)} (${remaining(row.dueAt)})`],
          ['내부 목표', `${ymdHm(row.targetAt)} (${remaining(row.targetAt)})`],
          ['회원 이름', row.memberName],
          ['장례식장', row.funeralHallName ? `${row.funeralHallName} · ${row.funeralHallPhone ?? ''}` : '—'],
          ['요청자', `${row.requesterName} (${row.requesterRelation})`],
          ['요청자 전화번호', phase === 'ready' ? `${phone ?? '—'} — 되걸기용` : phase === 'loading' ? '불러오는 중…' : '불러오지 못했습니다.'],
        ]}
      />
      <div className="rd-ad-dvrow">
        <div className="rd-ad-dvrow__field">
          <RdField label="확인 방법">
            {(p) => (
              <RdSelect {...p} value={method} onChange={(e) => onMethod(e.target.value)}>
                {hasHall && <option value="FUNERAL_HALL">{DV_METHOD_LABEL.FUNERAL_HALL}</option>}
                <option value="OTHER" disabled={!isSuper}>{DV_METHOD_LABEL.OTHER}{!isSuper ? ' — SUPERADMIN만' : ''}</option>
              </RdSelect>
            )}
          </RdField>
          <span className="rd-ad-dvrow__key"><IconKey size={16} label="기타는 SUPERADMIN만" />기타는 SUPERADMIN만</span>
        </div>
        <RdButton place="row" onClick={() => onDlg('verify')}>확인 완료</RdButton>
      </div>
      <div className="rd-ad-dvrow">
        <div className="rd-ad-dvrow__field">
          <RdField label="반려 사유">
            {(p) => (
              <RdSelect {...p} value={rejectCode} onChange={(e) => onRejectCode(e.target.value)}>
                {Object.entries(DV_REJECT_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </RdSelect>
            )}
          </RdField>
        </div>
        <RdButton kind="danger" place="row" onClick={() => onDlg('reject')}>반려</RdButton>
      </div>
    </AdminDetailCard>
  );
}

// ───────────── 유족메시지 파기 ─────────────
const KINDS = Object.keys(PURGE_KIND_LABEL) as PurgeKind[];
/** 서버 종류 이름(파기 실행 요청에 쓰는 type) ↔ 화면 종류 글자 */
const TYPE_OF: Record<PurgeKind, 'MEDIA' | 'RETIRED' | 'LETTER' | 'WILL'> = { V: 'MEDIA', R: 'RETIRED', L: 'LETTER', I: 'WILL' };

const shortNo = (id: string) => `#${String(id).slice(0, 8)}`;
const mapExpired = (data: any): PurgeItem[] => [
  ...(data?.media ?? []).map((r: any): PurgeItem => ({ key: `V:${r.id}`, kind: 'V', target: shortNo(r.id), deletedAt: r.mediaDeletedAt })),
  ...(data?.retired ?? []).map((r: any): PurgeItem => ({ key: `R:${r.id}`, kind: 'R', target: shortNo(r.id), deletedAt: r.deletedAt })),
  ...(data?.letter ?? []).map((r: any): PurgeItem => ({ key: `L:${r.id}`, kind: 'L', target: shortNo(r.id), deletedAt: r.deletedAt })),
  ...(data?.willPhoto ?? []).map((r: any): PurgeItem => ({ key: `I:${r.id}`, kind: 'I', target: `${shortNo(r.id)} · ${r.pageCount}장`, deletedAt: r.deletedAt })),
];
const mapTodos = (rows: any): ArchiveTodo[] =>
  (Array.isArray(rows) ? rows : []).map((t: any) => ({ id: t.id, fileKey: t.mediaKey, bucket: t.bucket, step1At: t.queuedAt }));

export function AdminPurgePage() {
  const [tab, setTab] = useState('wait');
  const expired = useAdminList('/api/admin/farewell-purge/expired', mapExpired);
  const archive = useAdminList('/api/admin/farewell-purge/pending-archive', mapTodos);
  const [kind, setKind] = useState<'' | PurgeKind>('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  const toast = useRdToast();

  // 파기 기록 — 서버가 쪽을 나눠 준다(20건)
  const [logPage, setLogPage] = useState(1);
  const [logs, setLogs] = useState<PurgeLog[]>([]);
  const [logMeta, setLogMeta] = useState({ total: 0, page: 1 });
  const [logPhase, setLogPhase] = useState<AdminPhase>('loading');
  const [logTick, setLogTick] = useState(0);
  // 10-8 반려 ③: 기록도 종류(V·R·L·I)로 거른다 — 서버 `?type=`
  const [logKind, setLogKind] = useState<'' | PurgeKind>('');
  useEffect(() => {
    if (tab !== 'log') return undefined;
    let alive = true;
    adminApi<any>(`/api/admin/farewell-purge/logs?page=${logPage}&pageSize=${ADMIN_PAGE_SIZE}${logKind ? `&type=${logKind}` : ''}`)
      .then((r) => {
        if (!alive) return;
        const d = r.data ?? {};
        setLogs(
          (d.logs ?? []).map((l: any): PurgeLog => ({ id: l.id, at: l.executedAt, by: l.adminName, counts: l.counts ?? {} })),
        );
        setLogMeta({ total: d.total ?? 0, page: d.page ?? 1 });
        setLogPhase('ready');
      })
      .catch((e) => alive && !(e as { expired?: boolean }).expired && setLogPhase('fail'));
    return () => {
      alive = false;
    };
  }, [tab, logPage, logKind, logTick]);

  const items = expired.rows;
  const todos = archive.rows;
  const shown = expired.phase === 'ready' ? items.filter((i) => !kind || i.kind === kind) : [];
  const allOn = shown.length > 0 && shown.every((i) => picked.has(i.key));
  const toggle = (key: string) => setPicked((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  const completeTodo = async (id: string) => {
    try {
      await adminApi(`/api/admin/farewell-purge/pending-archive/${encodeURIComponent(id)}/complete`, { method: 'PATCH' });
      toast.show('완료로 표시했습니다.');
      archive.reload();
    } catch (e) {
      const m = failText(e);
      if (m) toast.show(m, 'warn');
    }
  };

  const logPages = Math.max(1, Math.ceil(logMeta.total / ADMIN_PAGE_SIZE));
  return (
    <AdminShellFor current="purge">
      <div className="rd-ad-screen">
        <AdminTitle>유족메시지 파기</AdminTitle>

        {/* 직접 할 일 — 편지 제목·회원 이름은 넣지 않는다(06-05 §5.6-8-1-1) */}
        <section className="rd-ad-todobox" aria-labelledby="rd-ad-todo-h">
          <h2 className="rd-ad-todobox__title" id="rd-ad-todo-h">직접 할 일 ({archive.phase === 'ready' ? todos.length : 0}건)</h2>
          <p className="rd-pt-line">서버가 지운 파일의 보관 사본입니다. Cloudflare에서 직접 지운 뒤 [완료 표시]를 누르세요.</p>
          {archive.phase !== 'ready' ? (
            <AdminViewNotice view={archive.phase} />
          ) : todos.length === 0 ? (
            <p className="rd-pt-line">직접 할 일이 없습니다.</p>
          ) : (
            <ul className="rd-ad-todolist">
              {todos.map((t) => (
                <li key={t.id}>
                  <code className="rd-ad-mono">{t.fileKey}</code>
                  <span>{t.bucket}</span>
                  <span>1단계 {ymd(t.step1At)}</span>
                  <RdButton kind="secondary" place="row" onClick={() => completeTodo(t.id)}>완료 표시</RdButton>
                </li>
              ))}
            </ul>
          )}
        </section>

        <RdTabs label="파기" tabs={[{ value: 'wait', label: '파기 대기' }, { value: 'log', label: '파기 기록' }]} value={tab} onChange={setTab} />

        {tab === 'wait' && (
          <>
            <AdminViewNotice view={expired.phase} />
            {expired.phase === 'ready' && (
              <>
                <div className="rd-ad-chips" role="group" aria-label="종류 거르기">
                  <button type="button" className={`rd-ad-chip${kind === '' ? ' is-on' : ''}`} aria-pressed={kind === ''} onClick={() => setKind('')}>전체</button>
                  {KINDS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={`rd-ad-chip${kind === k ? ' is-on' : ''}`}
                      aria-pressed={kind === k}
                      data-tip={PURGE_KIND_TIP[k]}
                      onClick={() => setKind(k)}
                    >
                      {PURGE_KIND_LABEL[k]}
                    </button>
                  ))}
                </div>
                <p className="rd-pt-line">삭제 뒤 30일이 지난 것만 나옵니다</p>
                {shown.length === 0 ? (
                  <RdState kind="empty" title="파기할 것이 없습니다." />
                ) : (
                  <table className="rd-ad-table">
                    <thead>
                      <tr>
                        <th scope="col" className="rd-ad-table__chk"><RdCheck label="" aria-label="모두 고르기" checked={allOn} onChange={() => setPicked(allOn ? new Set() : new Set(shown.map((i) => i.key)))} /></th>
                        <th scope="col">종류</th>
                        <th scope="col">대상</th>
                        <th scope="col">삭제 날짜</th>
                        <th scope="col">경과일</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((i) => (
                        <tr key={i.key}>
                          <td className="rd-ad-table__chk"><RdCheck label="" aria-label={`${PURGE_KIND_LABEL[i.kind]} ${i.target} 고르기`} checked={picked.has(i.key)} onChange={() => toggle(i.key)} /></td>
                          <td>{PURGE_KIND_LABEL[i.kind]}</td>
                          <td>{i.target}</td>
                          <td>{ymd(i.deletedAt)}</td>
                          <td>{daysSince(i.deletedAt)}일</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <div className="rd-ad-stickybar">
                  <span className="rd-ad-stickybar__n">선택 {picked.size}건</span>
                  <SuperButton kind="danger" place="row" disabled={picked.size === 0} onClick={() => setOpen(true)}>선택 파기</SuperButton>
                </div>
              </>
            )}
          </>
        )}
        {tab === 'log' && (
          <>
            <div className="rd-ad-chips" role="group" aria-label="파기 기록 종류 거르기">
              <button type="button" className={`rd-ad-chip${logKind === '' ? ' is-on' : ''}`} aria-pressed={logKind === ''} onClick={() => { setLogKind(''); setLogPage(1); setLogPhase('loading'); }}>전체</button>
              {KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`rd-ad-chip${logKind === k ? ' is-on' : ''}`}
                  aria-pressed={logKind === k}
                  data-tip={PURGE_KIND_TIP[k]}
                  onClick={() => { setLogKind(k); setLogPage(1); setLogPhase('loading'); }}
                >
                  {PURGE_KIND_LABEL[k]}
                </button>
              ))}
            </div>
            <AdminViewNotice view={logPhase} />
            {logPhase === 'ready' && (
              <>
                <table className="rd-ad-table">
                  <thead>
                    <tr><th scope="col">실행 시각</th><th scope="col">실행자</th><th scope="col">내용</th></tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td>{ymdHm(l.at)}</td>
                        <td>{l.by}</td>
                        <td>
                          {[...KINDS.filter((k) => l.counts[k]).map((k) => `${PURGE_KIND_LABEL[k]} ${l.counts[k]}`), ...(l.counts.unknown ? [`구분 없음 ${l.counts.unknown}`] : [])].join(' · ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {logPages > 1 && <AdminPager page={logMeta.page} total={logPages} count={logMeta.total} onChange={(p) => { setLogPhase('loading'); setLogPage(p); }} />}
              </>
            )}
          </>
        )}

        {toast.node}
        {open && (
          <PurgeExecuteDialog
            items={items.filter((i) => picked.has(i.key))}
            onClose={() => setOpen(false)}
            onDone={() => {
              setPicked(new Set());
              setOpen(false);
              toast.show('파기를 실행했습니다.');
              expired.reload();
              setLogTick((n) => n + 1);
            }}
          />
        )}
      </div>
    </AdminShellFor>
  );
}

/**
 * 파기 실행 창 — 확인 창 420(뒤 화면 흐림 + 먹색 35%) · 창 안 [파기 실행]에도 열쇠 · 처리 중 "처리 중..."(입력·취소 흐림, 바깥 눌러도 안 닫힘) · 오류 글은 서버가 보낸 그대로.
 * 정본 동작 = 06-05 §5.6-8-3: 대상 건수를 직접 입력하고 비밀번호를 다시 입력해야 실행된다.
 */
function PurgeExecuteDialog({ items, onClose, onDone }: { items: PurgeItem[]; onClose: () => void; onDone: () => void }) {
  const count = items.length;
  const [typed, setTyped] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setError('');
    if (Number(typed) !== count) return setError(`입력한 건수가 선택된 건수(${count}건)와 다릅니다.`);
    if (!pw) return setError('비밀번호를 입력해주세요.');
    setBusy(true);
    try {
      await adminApi('/api/admin/farewell-purge/execute', {
        method: 'POST',
        body: { items: items.map((i) => ({ id: i.key.slice(2), type: TYPE_OF[i.kind] })), expectedCount: count, password: pw },
      });
    } catch (e) {
      setBusy(false);
      const m = failText(e);
      if (m) setError(m);
      return;
    }
    onDone();
  };

  return (
    <RdDialog
      form
      danger
      width={420}
      warning="되돌릴 수 없습니다"
      title="파기 실행"
      onClose={() => !busy && onClose()}
      footer={
        <>
          <RdButton kind="secondary" place="dialog" disabled={busy} onClick={onClose}>취소</RdButton>
          <SuperButton kind="danger" place="dialog" busy={busy} busyText="처리 중..." onClick={run}>파기 실행</SuperButton>
        </>
      }
    >
      <div className={`rd-pt-dlgbody${busy ? ' is-busy' : ''}`}>
        <p className="rd-dialog__desc">선택한 {count}건을 지금 파기합니다. 건수를 직접 입력하고 비밀번호를 다시 입력하면 실행됩니다.</p>
        <RdField label={`대상 건수 입력 (${count}건)`}>
          {(p) => <RdInput {...p} type="number" inputMode="numeric" disabled={busy} value={typed} placeholder={String(count)} onChange={(e) => setTyped(e.target.value)} />}
        </RdField>
        <RdField label="비밀번호 재입력">
          {(p) => <RdInput {...p} type="password" autoComplete="current-password" disabled={busy} value={pw} onChange={(e) => setPw(e.target.value)} />}
        </RdField>
        {error && <p className="rd-field__error" role="alert">{error}</p>}
      </div>
    </RdDialog>
  );
}
