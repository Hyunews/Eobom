import { Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Prisma } from '@prisma/client';
import prisma from '../config/prisma';
import { JWT_SECRET } from '../config/jwt';
import { encryptField, decryptField } from '../utils/crypto';
import { kstIso } from '../utils/kst';
import { CONTACT_EMAIL } from '../config/contact';
import { INTRO_MAX_LENGTH, findBlockedIntroMessage } from '../utils/facilityIntro';
import { normalizePhone,isValidPhoneLength, maskPhone, MIN_PHONE_DIGITS, MAX_PHONE_DIGITS } from '../utils/phone';

// 전문가(변호사·세무사·행정사·장례지도사) 인증 — Partner(장사시설)와 완전 분리된 계정 체계.
// docs/02_전문가_매칭/02-02_전문가_계정_체계_구현_메모.md 근거. 인증 방식(비밀번호 해시,
// JWT 발급, refresh 회전)은 partnerController.ts와 동일 패턴을 재사용하되, aud 클레임으로
// 사업자(Partner)·전문가(Expert)·B2C(User) 3종 토큰이 서로 섞이지 않게 분리한다.

const ACCESS_TOKEN_TTL = '2h';
const REFRESH_TOKEN_TTL = '30d';
const MIN_PASSWORD_LENGTH = 8;

// docs/02-05 §3.3의 5대 전문가 직역 (법무사 추가, 2026-08-14)
export const EXPERT_CATEGORIES = ['LAWYER', 'JUDICIAL_SCRIVENER', 'TAX_ACCOUNTANT', 'ADMINISTRATIVE_SCRIVENER', 'FUNERAL_DIRECTOR'] as const;
type ExpertCategory = (typeof EXPERT_CATEGORIES)[number];
export const isValidCategory =(v: unknown): v is ExpertCategory => EXPERT_CATEGORIES.includes(v as ExpertCategory);

interface ExpertAccessPayload extends jwt.JwtPayload {
  id: string;
  name: string;
  category: string;
  aud: 'expert';
}

interface ExpertRefreshPayload extends jwt.JwtPayload {
  sub: string; // expertId
  purpose: 'expert_refresh';
  aud: 'expert';
}

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

const generateAccessToken = (expert: { id: string; name: string; category: string }) =>
  jwt.sign({ id: expert.id, name: expert.name, category: expert.category, aud: 'expert' }, JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_TTL,
  });

const generateRefreshToken = (expertId: string) =>
  jwt.sign({ sub: expertId, purpose: 'expert_refresh', aud: 'expert' }, JWT_SECRET, { expiresIn: REFRESH_TOKEN_TTL });

// 헬퍼: Authorization 헤더의 전문가 Bearer 토큰 검증 (실패 시 null). aud !== 'expert'면 거부해
// B2C·사업자 토큰이 전문가 라우트로 들어오는 것을 막는다(docs 01-05 §6.4와 동일 원칙).
export const verifyExpertBearerToken = (req: Request): ExpertAccessPayload | null => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET) as ExpertAccessPayload;
    if (decoded.aud !== 'expert') return null;
    return decoded;
  } catch {
    return null;
  }
};

const EXPERT_STATUS_MESSAGE: Record<string, string> = {
  PENDING: '가입 심사가 진행 중입니다. 자격 확인 후 승인 결과를 안내드립니다.',
  REJECTED: '가입이 반려되었습니다. 반려 사유를 확인해주세요.',
  SUSPENDED: `이용이 정지된 계정입니다. 문의: ${CONTACT_EMAIL}`,
};

// 가입 신청 (`POST /api/expert/signup`) — 승인 전까지 로그인 불가. 자동승인 없음(§ 법적 리스크 메모 참고)
export const signup = async (req: Request, res: Response) => {
  const { email, password, category, name, licenseNo, licenseOrg, licenseDocUrl, contactPhone, officeAddress, bio } = req.body as {
    email?: string;
    password?: string;
    category?: string;
    name?: string;
    licenseNo?: string;
    licenseOrg?: string;
    licenseDocUrl?: string;
    contactPhone?: string;
    officeAddress?: string;
    bio?: string;
  };

  if (!email || !password || !category || !name || !licenseNo || !contactPhone) {
    return res.status(400).json({
      status: 'error',
      message: '이메일, 비밀번호, 전문 분야, 이름, 자격증 등록번호, 연락처는 필수입니다.',
    });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ status: 'error', message: `비밀번호는 ${MIN_PASSWORD_LENGTH}자 이상이어야 합니다.` });
  }
  if (!isValidCategory(category)) {
    return res.status(400).json({ status: 'error', message: `전문 분야는 ${EXPERT_CATEGORIES.join(', ')} 중 하나여야 합니다.` });
  }

  // 연락처는 사업자등록번호와 같은 원칙 — 하이픈 유무로 다른 값이 되지 않도록 숫자만 저장한다.
  const normalizedPhone = normalizePhone(contactPhone);
  if (!isValidPhoneLength(normalizedPhone)) {
    return res.status(400).json({ status: 'error', message: `연락처는 숫자 ${MIN_PHONE_DIGITS}~${MAX_PHONE_DIGITS}자리여야 합니다.` });
  }

  try {
    const [existingEmail, existingLicense] = await Promise.all([
      prisma.expert.findUnique({ where: { email } }),
      prisma.expert.findUnique({ where: { category_licenseNo: { category, licenseNo } } }),
    ]);
    // 🔴 반려된 가입 건 재신청(02-03 §7.3-1·§7.3-2 #8, 2026-10-21 개발자 확정) — 같은 이메일 + 같은 직역·자격증 번호로 다시 신청하면
    // 새 중복 오류 대신 그 건을 새 정보로 덮어 PENDING으로 되돌린다(사업자와 같다, partnerController.ts). 반려 기록은 AdminAuditLog에 남아 있다.
    // 이메일이나 번호 한쪽만 같으면 다른 사람의 건일 수 있어 그대로 중복 오류.
    if (existingEmail && existingLicense && existingEmail.id === existingLicense.id && existingEmail.status === 'REJECTED') {
      const passwordHash = await bcrypt.hash(password, 10);
      await prisma.expert.update({
        where: { id: existingEmail.id },
        data: {
          passwordHash,
          name,
          licenseOrg,
          licenseDocUrl,
          contactPhone: normalizedPhone,
          officeAddress,
          bio,
          status: 'PENDING',
          rejectReason: null,
          isPublished: false,
          refreshTokenHash: null,
        },
      });
      return res.status(201).json({
        status: 'success',
        message: '가입 신청이 접수되었습니다. 자격 확인 후 승인 결과를 안내드립니다.',
        data: { id: existingEmail.id, status: 'PENDING' },
      });
    }
    if (existingEmail) {
      return res.status(409).json({ status: 'error', message: '이미 가입 신청된 이메일입니다.' });
    }
    if (existingLicense) {
      return res.status(409).json({ status: 'error', message: '이미 등록된 자격증 번호입니다.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const expert = await prisma.expert.create({
      data: {
        email,
        passwordHash,
        category,
        name,
        licenseNo,
        licenseOrg,
        licenseDocUrl,
        contactPhone: normalizedPhone,
        officeAddress,
        bio,
        status: 'PENDING',
      },
    });

    return res.status(201).json({
      status: 'success',
      message: '가입 신청이 접수되었습니다. 자격 확인 후 승인 결과를 안내드립니다.',
      data: { id: expert.id, status: expert.status },
    });
  } catch (error) {
    console.error('전문가 가입 신청 실패:', error);
    return res.status(500).json({ status: 'error', message: '가입 신청 처리 중 오류가 발생했습니다.' });
  }
};

// 로그인 (`POST /api/expert/login`) — APPROVED 상태만 허용
export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    return res.status(400).json({ status: 'error', message: '이메일과 비밀번호를 입력해주세요.' });
  }

  try {
    const expert = await prisma.expert.findUnique({ where: { email } });
    if (!expert || !(await bcrypt.compare(password, expert.passwordHash))) {
      return res.status(401).json({ status: 'error', message: '이메일 또는 비밀번호가 올바르지 않습니다.' });
    }
    if (expert.status !== 'APPROVED') {
      return res.status(403).json({
        status: 'error',
        message: EXPERT_STATUS_MESSAGE[expert.status] || '로그인할 수 없는 계정 상태입니다.',
        // 반려된 계정은 사유를 같이 싣는다 — 로그인 화면 결과 상자가 보여준다(02-03 §7.3-2 #8). 다른 상태는 사유를 싣지 않는다.
        data: { status: expert.status, ...(expert.status === 'REJECTED' ? { rejectReason: expert.rejectReason } : {}) },
      });
    }

    const accessToken = generateAccessToken(expert);
    const refreshToken = generateRefreshToken(expert.id);
    await prisma.expert.update({ where: { id: expert.id }, data: { refreshTokenHash: sha256(refreshToken) } });

    return res.json({
      status: 'success',
      accessToken,
      refreshToken,
      expert: { id: expert.id, name: expert.name, category: expert.category, email: expert.email, status: expert.status },
    });
  } catch (error) {
    console.error('전문가 로그인 실패:', error);
    return res.status(500).json({ status: 'error', message: '로그인 처리 중 오류가 발생했습니다.' });
  }
};

// 토큰 갱신 (`POST /api/expert/refresh`) — 회전 방식(partnerController.ts와 동일 원칙)
export const refresh = async (req: Request, res: Response) => {
  const { refreshToken } = req.body as { refreshToken?: string };
  if (!refreshToken) {
    return res.status(400).json({ status: 'error', message: 'refreshToken이 필요합니다.' });
  }

  let decoded: ExpertRefreshPayload;
  try {
    decoded = jwt.verify(refreshToken, JWT_SECRET) as ExpertRefreshPayload;
    if (decoded.aud !== 'expert' || decoded.purpose !== 'expert_refresh') {
      throw new Error('invalid refresh token purpose');
    }
  } catch {
    return res.status(401).json({ status: 'error', message: '유효하지 않거나 만료된 refreshToken입니다.' });
  }

  try {
    const expert = await prisma.expert.findUnique({ where: { id: decoded.sub } });
    if (!expert || expert.refreshTokenHash !== sha256(refreshToken)) {
      return res.status(401).json({ status: 'error', message: 'refreshToken이 더 이상 유효하지 않습니다. 다시 로그인해주세요.' });
    }
    if (expert.status !== 'APPROVED') {
      return res.status(403).json({ status: 'error', message: EXPERT_STATUS_MESSAGE[expert.status] || '로그인할 수 없는 계정 상태입니다.' });
    }

    const newAccessToken = generateAccessToken(expert);
    const newRefreshToken = generateRefreshToken(expert.id);
    await prisma.expert.update({ where: { id: expert.id }, data: { refreshTokenHash: sha256(newRefreshToken) } });

    return res.json({ status: 'success', accessToken: newAccessToken, refreshToken: newRefreshToken });
  } catch (error) {
    console.error('전문가 토큰 갱신 실패:', error);
    return res.status(500).json({ status: 'error', message: '토큰 갱신 처리 중 오류가 발생했습니다.' });
  }
};

const serializeExpert = (expert: {
  id: string;
  email: string;
  category: string;
  name: string;
  licenseNo: string;
  licenseOrg: string | null;
  contactPhone: string;
  officeAddress: string | null;
  bio: string | null;
  specialties: string[];
  status: string;
  rejectReason: string | null;
  isPublished: boolean;
  settlementBank: string | null;
  settlementAccount: string | null;
}) => ({
  id: expert.id,
  email: expert.email,
  category: expert.category,
  name: expert.name,
  licenseNo: expert.licenseNo,
  licenseOrg: expert.licenseOrg,
  contactPhone: expert.contactPhone,
  officeAddress: expert.officeAddress,
  bio: expert.bio,
  specialties: expert.specialties,
  status: expert.status,
  rejectReason: expert.rejectReason,
  isPublished: expert.isPublished,
  settlementBank: expert.settlementBank,
  settlementAccount: expert.settlementAccount ? decryptField(expert.settlementAccount) : null,
});

// 내 정보 조회 (`GET /api/expert/me`)
export const getMe = async (req: Request, res: Response) => {
  const decoded = verifyExpertBearerToken(req);
  if (!decoded) {
    return res.status(401).json({ status: 'error', message: '인증 토큰이 없거나 유효하지 않습니다.' });
  }

  try {
    const expert = await prisma.expert.findUnique({ where: { id: decoded.id } });
    if (!expert) {
      return res.status(404).json({ status: 'error', message: '전문가 정보를 찾을 수 없습니다.' });
    }
    return res.json({ status: 'success', data: serializeExpert(expert) });
  } catch (error) {
    console.error('전문가 정보 조회 실패:', error);
    return res.status(500).json({ status: 'error', message: '정보 조회 중 오류가 발생했습니다.' });
  }
};

// 연락처·소개·공개·정산계좌 수정 (`PATCH /api/expert/me`) — 자격 정보(직역·성명·자격증 번호·등록 기관)는 못 고친다(02-03 §5.3)
export const updateMe = async (req: Request, res: Response) => {
  const decoded = verifyExpertBearerToken(req);
  if (!decoded) {
    return res.status(401).json({ status: 'error', message: '인증 토큰이 없거나 유효하지 않습니다.' });
  }

  const { contactPhone, officeAddress, bio, specialties, isPublished, settlementBank, settlementAccount } = req.body as {
    contactPhone?: string;
    officeAddress?: string;
    bio?: string;
    specialties?: string[];
    isPublished?: boolean;
    settlementBank?: string;
    settlementAccount?: string;
  };

  if (contactPhone && !isValidPhoneLength(normalizePhone(contactPhone))) {
    return res.status(400).json({ status: 'error', message: `연락처는 숫자 ${MIN_PHONE_DIGITS}~${MAX_PHONE_DIGITS}자리여야 합니다.` });
  }
  // 소개 글 규칙은 사업자와 같다(02-03 §5.3) — 전화번호·링크·카톡 안내는 저장 때 막고, 나머지는 운영자가 나중에 고친다.
  if (typeof bio === 'string' && bio.length > INTRO_MAX_LENGTH) {
    return res.status(400).json({ status: 'error', message: `소개는 ${INTRO_MAX_LENGTH}자 이하로 입력해주세요.` });
  }
  if (typeof bio === 'string' && bio.trim()) {
    const blocked = findBlockedIntroMessage(bio);
    if (blocked) return res.status(400).json({ status: 'error', message: blocked.replace('소개 글', '소개') });
  }
  if (isPublished !== undefined && typeof isPublished !== 'boolean') {
    return res.status(400).json({ status: 'error', message: 'isPublished는 true 또는 false여야 합니다.' });
  }

  try {
    // 공개는 승인됨일 때만 켤 수 있다(02-03 §4.3) — 미승인은 운영자 토글(PATCH /admin/experts/:id/publish)처럼 400. 끄는 것은 언제든.
    if (isPublished === true) {
      const current = await prisma.expert.findUnique({ where: { id: decoded.id }, select: { status: true } });
      if (!current) return res.status(404).json({ status: 'error', message: '전문가 정보를 찾을 수 없습니다.' });
      if (current.status !== 'APPROVED') {
        return res.status(400).json({ status: 'error', message: '승인된 전문가만 소비자 화면에 공개할 수 있습니다.' });
      }
    }
    const expert = await prisma.expert.update({
      where: { id: decoded.id },
      data: {
        ...(isPublished !== undefined ? { isPublished } : {}),
        ...(contactPhone ? { contactPhone: normalizePhone(contactPhone) } : {}),
        ...(officeAddress !== undefined ? { officeAddress } : {}),
        ...(bio !== undefined ? { bio } : {}),
        ...(Array.isArray(specialties) ? { specialties } : {}),
        ...(settlementBank ? { settlementBank } : {}),
        ...(settlementAccount ? { settlementAccount: encryptField(settlementAccount) } : {}),
      },
    });
    return res.json({ status: 'success', data: serializeExpert(expert) });
  } catch (error) {
    console.error('전문가 정보 수정 실패:', error);
    return res.status(500).json({ status: 'error', message: '정보 수정 중 오류가 발생했습니다.' });
  }
};

const CONSULT_CLOSED_STATUSES = ['COMPLETED', 'CANCELLED', 'INVALID'];
const CONSULT_MASK_AFTER_MS = 90 * 24 * 60 * 60 * 1000;

// 02-03 §8 — 전문가 API 응답 시점에 연락처를 가린다(DB 원본·maskedAt은 건드리지 않음).
// 조건: 끝난 상태(COMPLETED·CANCELLED·INVALID) 또는 신청 후 90일 경과(상태 무관).
// ConsultRequest.applicantPhone은 원문(하이픈 포함 가능)으로 저장되므로 숫자만 뽑아서 가린다.
const serializeConsultRequestForExpert = <T extends { status: string; createdAt: Date; applicantPhone: string | null }>(r: T): T => {
  const shouldMask = CONSULT_CLOSED_STATUSES.includes(r.status) || Date.now() - r.createdAt.getTime() >= CONSULT_MASK_AFTER_MS;
  if (!shouldMask || !r.applicantPhone) return r;
  const digits = normalizePhone(r.applicantPhone);
  const masked = maskPhone(digits);
  // maskPhone이 못 가리는 길이(그룹 규칙 밖)는 원본 대신 고정 표기로 대체
  return { ...r, applicantPhone: masked === digits ? '****' : masked };
};

// 내게 온 상담 신청 목록 (`GET /api/expert/consult-requests`) — status 쿼리로 필터(docs 02-03 §5.3)
export const getMyConsultRequests = async (req: Request, res: Response) => {
  const decoded = verifyExpertBearerToken(req);
  if (!decoded) {
    return res.status(401).json({ status: 'error', message: '인증 토큰이 없거나 유효하지 않습니다.' });
  }

  const status = req.query.status as string | undefined;

  try {
    const requests = await prisma.consultRequest.findMany({
      where: { expertId: decoded.id, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ status: 'success', data: requests.map(serializeConsultRequestForExpert) });
  } catch (error) {
    console.error('상담 신청 목록 조회 실패:', error);
    return res.status(500).json({ status: 'error', message: '상담 신청 목록을 불러오지 못했습니다.' });
  }
};

const CONSULT_STATUS_TRANSITIONS = ['ACCEPTED', 'COMPLETED', 'CANCELLED'] as const;

// 상담 신청 상태 변경 (`PATCH /api/expert/consult-requests/:id/status`) — 소유권 검증 필수.
// 남의 신청은 403(존재는 이미 알려진 대상이라 404로 숨기지 않는다 — 01-05 클레임 API와 동일 원칙).
export const updateConsultRequestStatus = async (req: Request, res: Response) => {
  const decoded = verifyExpertBearerToken(req);
  if (!decoded) {
    return res.status(401).json({ status: 'error', message: '인증 토큰이 없거나 유효하지 않습니다.' });
  }

  const { status: nextStatus, note } = req.body as { status?: string; note?: string };
  if (!nextStatus || !CONSULT_STATUS_TRANSITIONS.includes(nextStatus as (typeof CONSULT_STATUS_TRANSITIONS)[number])) {
    return res.status(400).json({ status: 'error', message: `status는 ${CONSULT_STATUS_TRANSITIONS.join(', ')} 중 하나여야 합니다.` });
  }

  try {
    const existing = await prisma.consultRequest.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return res.status(404).json({ status: 'error', message: '상담 신청을 찾을 수 없습니다.' });
    }
    if (existing.expertId !== decoded.id) {
      return res.status(403).json({ status: 'error', message: '본인에게 온 상담 신청만 처리할 수 있습니다.' });
    }
    // 02-03 §5.3 — 끝난 신청은 되돌리지 않는다(되돌리면 §8 연락처 가리기가 풀린다)
    if (CONSULT_CLOSED_STATUSES.includes(existing.status)) {
      return res.status(409).json({ status: 'error', message: '이미 종료된 상담 신청은 상태를 바꿀 수 없습니다.' });
    }

    const now = new Date();
    const history = Array.isArray(existing.statusHistory) ? existing.statusHistory : [];
    const updated = await prisma.consultRequest.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        statusHistory: [
          ...history,
          { status: nextStatus, at: kstIso(now), by: 'expert', note: note ?? null },
        ] as unknown as Prisma.InputJsonValue,
      },
    });
    return res.json({ status: 'success', data: serializeConsultRequestForExpert(updated) });
  } catch (error) {
    console.error('상담 신청 상태 변경 실패:', error);
    return res.status(500).json({ status: 'error', message: '상태 변경 중 오류가 발생했습니다.' });
  }
};
