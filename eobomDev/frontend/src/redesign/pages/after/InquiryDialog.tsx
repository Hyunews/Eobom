import React, { useEffect, useRef, useState } from 'react';
import { ApiError, apiFetch } from '../../../lib/api';
import { useProfileContact } from '../../../hooks/useProfileContact';
import { RdButton } from '../../parts/RdButtons';
import { RdCheck, RdConsentGroup, RdField, RdInput, RdTextarea } from '../../parts/RdInputs';
import { RdAlertDialog, RdDialog } from '../../parts/RdModal';

// 10단계 묶음 10-3 · 시설 상담 창(2단계 캔버스 판 2-9). 서버 `POST /api/facilities/:id/quotes`(견적요청 리드).
// 규칙은 지금 창(components/facility/InquiryModal.tsx)에서 옮겼다 — 전화 문의 대신 이 폼만(01-05 §9) · 저장된 연락처 재사용(00-28 §6.4).
// 유품 정리 업체 견적 신청 창(판 2-11)은 받을 업체가 아직 없어(🔒 업체 데이터 확보 대기) 연결하지 않았다 — PickupPage 머리말.

const COPY = {
  head: (n: string) => `${n} 상담`,
  intro: '문의 내용을 남겨주시면 담당자가 확인 후 연락드립니다.',
  placeholder: '궁금하신 내용을 남겨주세요 (예: 빈소 사용 가능 일정, 비용 문의 등)',
  consentError: '개인정보 제3자 제공에 동의해야 문의를 보낼 수 있습니다.',
};

const consentDesc = (name: string) =>
  `제공받는 자: ${name} 등 신청 시설 (또는 비제휴 시 이어봄 상담원)\n제공 목적: 문의 응대 및 연락\n제공 항목: 이름, 연락처, 문의 내용\n보유 기간: 문의가 끝날 때까지(최대 접수일부터 90일)`;

export function InquiryDialog({ facilityId, name, onClose }: { facilityId: string; name: string; onClose: () => void }) {
  // 연락처는 마스킹돼 오고, 제출 때는 값이 아니라 "프로필 걸 쓰겠다"는 의사만 보낸다(00-28 §6.4)
  const { maskedPhone, profileName, useProfileContact: useMine, setUseProfileContact: setUseMine, saveToProfile: saveMine, setSaveToProfile: setSaveMine } = useProfileContact();
  const [who, setWho] = useState('');
  const [phone, setPhone] = useState('');
  const [text, setText] = useState('');
  const [agree, setAgree] = useState<Record<string, boolean>>({ c: false });
  const [errConsent, setErrConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const [leadNo, setLeadNo] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const submit = async () => {
    setErrConsent(!agree.c);
    if (!agree.c) return;
    if (!useMine && (!who.trim() || !phone.trim())) {
      setAlert('이름과 연락처를 입력해 주세요.');
      return;
    }
    if (!text.trim()) {
      setAlert('문의 사항을 입력해 주세요.');
      return;
    }
    setBusy(true);
    try {
      const data = await apiFetch<{ leadNo: string }>(`/api/facilities/${facilityId}/quotes`, 'USER', {
        method: 'POST',
        body: JSON.stringify({
          ...(useMine ? {} : { applicantName: who, applicantPhone: phone }),
          useProfileContact: useMine,
          saveToProfile: !useMine && saveMine,
          thirdPartyConsent: true,
          payload: { message: text },
        }),
      });
      if (alive.current) setLeadNo(data.leadNo);
    } catch (e) {
      if (alive.current) setAlert(e instanceof ApiError ? e.message : '서버와 통신 중 오류가 발생했습니다.');
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  if (leadNo) {
    return (
      <RdDialog
        width={560}
        title={COPY.head(`[${name}]`)}
        onClose={onClose}
        footer={<RdButton place="dialog" onClick={onClose}>닫기</RdButton>}
      >
        <div className="rd-formstack">
          <p className="rd-dialog__desc"><b>{`[${name}]에 문의가 접수되었습니다.`}</b></p>
          <p className="rd-dialog__desc">접수번호 {leadNo}</p>
          <p className="rd-dialog__desc">(문의 시 이 번호를 말씀해주시면 빠르게 확인 가능합니다)</p>
        </div>
      </RdDialog>
    );
  }

  return (
    <>
      <RdDialog
        form
        width={560}
        title={COPY.head(`[${name}]`)}
        closeX
        onClose={onClose}
        footer={
          <>
            <RdButton kind="secondary" place="dialog" onClick={onClose}>취소</RdButton>
            <RdButton place="dialog" busy={busy} busyText="전송 중..." onClick={submit}>문의 전송</RdButton>
          </>
        }
      >
        <div className="rd-formstack">
          <p className="rd-dialog__desc">{COPY.intro}</p>
          {maskedPhone && <RdCheck label={`내 정보 사용 (${maskedPhone})`} checked={useMine} onChange={(e) => setUseMine(e.target.checked)} />}
          <RdField label="이름" required>
            {(p) => <RdInput {...p} disabled={useMine} value={useMine ? profileName || '' : who} onChange={(e) => setWho(e.target.value)} />}
          </RdField>
          <RdField label="연락처" required>
            {(p) => <RdInput {...p} inputMode="tel" placeholder="010-0000-0000" disabled={useMine} value={useMine ? maskedPhone || '' : phone} onChange={(e) => setPhone(e.target.value)} />}
          </RdField>
          {!useMine && <RdCheck label="다음에도 쓸 수 있게 내 정보에 저장" checked={saveMine} onChange={(e) => setSaveMine(e.target.checked)} />}
          <RdField label="문의 사항" required>
            {(p) => <RdTextarea {...p} rows={4} maxLength={1000} placeholder={COPY.placeholder} value={text} onChange={(e) => setText(e.target.value)} />}
          </RdField>
          <RdConsentGroup
            items={[{ id: 'c', label: '개인정보 제3자 제공에 동의합니다.', required: true, desc: consentDesc(name) }]}
            checked={agree}
            onChange={(n) => { setAgree(n); if (n.c) setErrConsent(false); }}
            error={errConsent ? COPY.consentError : undefined}
          />
        </div>
      </RdDialog>
      {alert && <RdAlertDialog title={alert} onOk={() => setAlert(null)} />}
    </>
  );
}
