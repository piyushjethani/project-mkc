import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  getSupabaseAdminClient,
  getSupabaseAnonClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from '../config/supabase.js';
import {
  isWhatsappConfigured,
  sendWhatsappCloudMessage,
} from './whatsapp.service.js';
import {
  getEmailProviderInfo,
  sendMarketingEmail,
} from './marketingEmail.service.js';
import {
  findOrCreateMySqlUserFromSupabase,
  findOrLinkCustomerForUser,
} from '../middleware/auth.js';

export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 45 * 1000; // 45 seconds
export const OTP_MAX_ATTEMPTS = 5;
export const RESET_TOKEN_EXPIRES_IN = '10m';

export const OTP_CHANNELS = new Set(['WHATSAPP', 'EMAIL']);
export const OTP_PURPOSES = new Set(['LOGIN', 'REGISTER', 'PASSWORD_RESET', 'LINK_PHONE']);

function getOtpSecret() {
  const secret =
    process.env.OTP_HASH_SECRET ||
    process.env.AUTH_COOKIE_SECRET ||
    process.env.JWT_SECRET;
  if (secret && String(secret).trim().length >= 32) {
    return String(secret).trim();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('OTP_HASH_SECRET or AUTH_COOKIE_SECRET must be configured in production.');
  }
  return 'dev_only_otp_hash_secret_change_me_2026_32chars';
}

function getResetJwtSecret() {
  const secret = process.env.AUTH_COOKIE_SECRET || process.env.JWT_SECRET;
  if (secret && String(secret).trim().length >= 32) {
    return String(secret).trim();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_COOKIE_SECRET or JWT_SECRET must be configured in production.');
  }
  return 'dev_only_reset_jwt_secret_change_me_2026_32chars';
}

/**
 * Normalize an Indian mobile number to 10 digits (e.g., "9876543210").
 * Returns null if invalid.
 */
export function normalizeIndianPhone10(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return null;
}

export function toWhatsappE164Digits(phone10) {
  const clean = normalizeIndianPhone10(phone10);
  return clean ? `91${clean}` : null;
}

export function formatIndianDisplayPhone(phone10) {
  const clean = normalizeIndianPhone10(phone10);
  if (!clean) return '';
  return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
}

export function formatMaskedPhone(phone10) {
  const clean = normalizeIndianPhone10(phone10);
  if (!clean) return '+91 XXXXX XXXXX';
  return `+91 XXXXX ${clean.slice(5)}`;
}

export function formatMaskedEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  const [local, domain] = clean.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function maskIdentifier(channel, identifier) {
  return channel === 'EMAIL'
    ? formatMaskedEmail(identifier)
    : formatMaskedPhone(identifier);
}

export function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpValue({ channel, purpose, identifier, otp }) {
  return crypto
    .createHmac('sha256', getOtpSecret())
    .update(`${channel}:${purpose}:${identifier}:${otp}`)
    .digest('hex');
}

export function verifyOtpHash({ channel, purpose, identifier, otp, expectedHash }) {
  if (!expectedHash) return false;
  const candidate = hashOtpValue({ channel, purpose, identifier, otp });
  const bufA = Buffer.from(candidate, 'hex');
  const bufB = Buffer.from(String(expectedHash), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function writeAuthAuditLog({
  eventType,
  channel = null,
  purpose = null,
  identifier = null,
  userId = null,
  customerId = null,
  status = 'SUCCESS',
  detail = null,
  ipAddress = null,
}) {
  try {
    const masked =
      identifier && channel ? maskIdentifier(channel, identifier) : identifier || null;
    await prisma.authAuditLog.create({
      data: {
        eventType: String(eventType || 'AUTH_EVENT').slice(0, 64),
        channel: channel ? String(channel).slice(0, 20) : null,
        purpose: purpose ? String(purpose).slice(0, 32) : null,
        identifierMasked: masked ? String(masked).slice(0, 191) : null,
        userId: userId || null,
        customerId: customerId || null,
        status: String(status || 'SUCCESS').slice(0, 24),
        detail: detail ? String(detail).slice(0, 255) : null,
        ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null,
      },
    });
  } catch {
    // Audit logging must never crash auth flows
  }
}

/**
 * Resolve customer account cleanly by verified phone10 or email.
 * Never merges accounts by name or unverified phone collisions.
 */
export async function findAccountByPhone(phone10) {
  const cleanPhone = normalizeIndianPhone10(phone10);
  if (!cleanPhone) return { mysqlUser: null, customer: null, isAdmin: false };

  const [users, customer] = await Promise.all([
    prisma.user.findMany({
      where: { phone: cleanPhone },
      orderBy: [{ phoneVerified: 'desc' }, { createdAt: 'asc' }],
    }),
    prisma.customer.findUnique({ where: { phone: cleanPhone } }),
  ]);

  const mysqlUser = users.find((u) => u.phoneVerified) || users[0] || null;
  const isAdmin = Boolean(mysqlUser?.role === 'admin');
  return { mysqlUser, customer, isAdmin };
}

export async function findAccountByEmail(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return { mysqlUser: null, customer: null, isAdmin: false };

  const [mysqlUser, customer, adminRow] = await Promise.all([
    prisma.user.findUnique({ where: { email: cleanEmail } }),
    prisma.customer.findFirst({ where: { email: cleanEmail } }),
    prisma.admin.findUnique({ where: { email: cleanEmail }, select: { id: true, isActive: true } }),
  ]);

  const isAdmin = Boolean(mysqlUser?.role === 'admin' || adminRow?.isActive);
  return { mysqlUser, customer, isAdmin };
}

async function dispatchOtpViaWhatsapp({ phone10, otp, purpose }) {
  if (!isWhatsappConfigured()) {
    throw new AppError(
      'WhatsApp OTP service is not configured yet. Please configure WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID on the server or use Email OTP.',
      503
    );
  }

  const e164 = toWhatsappE164Digits(phone10);
  const templateName = (process.env.WHATSAPP_OTP_TEMPLATE_NAME || '').trim();
  const languageCode = (process.env.WHATSAPP_OTP_TEMPLATE_LANG || 'en_US').trim();
  const allowFreeformText = process.env.WHATSAPP_OTP_ALLOW_TEXT === 'true';

  const purposeLabel =
    purpose === 'PASSWORD_RESET'
      ? 'password reset'
      : purpose === 'REGISTER'
      ? 'account registration'
      : purpose === 'LINK_PHONE'
      ? 'mobile number verification'
      : 'sign-in';

  if (templateName) {
    return sendWhatsappCloudMessage({
      to: e164,
      templateName,
      languageCode,
      bodyParams: [otp],
    });
  }

  if (allowFreeformText) {
    return sendWhatsappCloudMessage({
      to: e164,
      allowFreeformText: true,
      fallbackText: `Your Muskan Collection ${purposeLabel} OTP is ${otp}. Valid for 5 minutes. Never share this code with anyone.`,
    });
  }

  throw new AppError(
    'WhatsApp OTP template is not configured. Set WHATSAPP_OTP_TEMPLATE_NAME (approved authentication template) or WHATSAPP_OTP_ALLOW_TEXT=true in backend/.env.',
    503
  );
}

async function dispatchOtpViaEmail({ email, otp, purpose }) {
  const { configured } = getEmailProviderInfo();
  if (!configured) {
    throw new AppError(
      'Email OTP service is not configured. Please configure RESEND_API_KEY or SMTP credentials on the server.',
      503
    );
  }

  const title =
    purpose === 'PASSWORD_RESET'
      ? 'Password Reset Verification Code'
      : purpose === 'REGISTER'
      ? 'Complete Your Muskan Collection Registration'
      : purpose === 'LINK_PHONE'
      ? 'Verify Your Account'
      : 'Your Sign-In Verification Code';

  const actionText =
    purpose === 'PASSWORD_RESET'
      ? 'reset your Muskan Collection account password'
      : purpose === 'REGISTER'
      ? 'verify your email and complete your registration'
      : 'sign in to your Muskan Collection account';

  const html = `
    <div style="background:#F7F5EF;padding:28px 14px;font-family:Georgia,'Times New Roman',serif;color:#1F1619;">
      <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E9E2D5;border-radius:14px;overflow:hidden;">
        <div style="padding:22px 26px;text-align:center;background:#FAF7F2;border-bottom:2px solid #C6A04A;">
          <p style="margin:0;font-family:Arial,sans-serif;font-size:10px;letter-spacing:0.22em;color:#B5533C;font-weight:700;text-transform:uppercase;">SECURITY VERIFICATION</p>
          <h1 style="margin:8px 0 0;font-size:22px;letter-spacing:0.14em;color:#1F1619;">MUSKAN COLLECTION</h1>
        </div>
        <div style="padding:26px;">
          <h2 style="margin:0 0 10px;font-size:20px;color:#1F1619;">${title}</h2>
          <p style="margin:0 0 18px;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#3A3532;">
            Use the 6-digit verification code below to ${actionText}. This code expires in <strong>5 minutes</strong>.
          </p>
          <div style="margin:20px 0;padding:16px;background:#FAF7F2;border:1px dashed #C6A04A;border-radius:12px;text-align:center;">
            <span style="font-family:'Courier New',monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:#1F1619;">${otp}</span>
          </div>
          <p style="margin:0;font-family:Arial,sans-serif;font-size:12px;color:#77736B;">
            If you did not request this code, please ignore this email. Never share this OTP with anyone.
          </p>
        </div>
      </div>
    </div>
  `;

  return sendMarketingEmail({
    to: email,
    subject: `${otp} is your Muskan Collection verification code`,
    html,
    text: `Your Muskan Collection verification code is ${otp}. Valid for 5 minutes.`,
  });
}

/**
 * Create a new hashed OTP challenge and deliver via WhatsApp Cloud API or Email.
 * Enforces resend cooldown and cleans up/marks failed deliveries.
 */
export async function createAndSendOtpChallenge({
  channel = 'WHATSAPP',
  purpose,
  identifier,
  metadata = null,
  ipAddress = null,
}) {
  const cleanChannel = String(channel || 'WHATSAPP').trim().toUpperCase();
  const cleanPurpose = String(purpose || '').trim().toUpperCase();

  if (!OTP_CHANNELS.has(cleanChannel)) {
    throw new AppError('Unsupported OTP channel.', 400);
  }
  if (!OTP_PURPOSES.has(cleanPurpose)) {
    throw new AppError('Invalid OTP purpose.', 400);
  }

  const normalizedId =
    cleanChannel === 'EMAIL'
      ? String(identifier || '').trim().toLowerCase()
      : normalizeIndianPhone10(identifier);

  if (!normalizedId) {
    throw new AppError(
      cleanChannel === 'EMAIL'
        ? 'Please enter a valid email address.'
        : 'Please enter a valid 10-digit Indian mobile number.',
      400
    );
  }

  const now = new Date();
  const recent = await prisma.otpChallenge.findFirst({
    where: {
      channel: cleanChannel,
      purpose: cleanPurpose,
      identifier: normalizedId,
      consumedAt: null,
      createdAt: { gte: new Date(now.getTime() - OTP_RESEND_COOLDOWN_MS) },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (recent) {
    const elapsedMs = now.getTime() - new Date(recent.createdAt).getTime();
    const waitSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000));
    throw new AppError(
      `Please wait ${waitSeconds} seconds before requesting another OTP.`,
      429
    );
  }

  // Invalidate prior unconsumed challenges for same (channel, purpose, identifier)
  await prisma.otpChallenge.updateMany({
    where: {
      channel: cleanChannel,
      purpose: cleanPurpose,
      identifier: normalizedId,
      consumedAt: null,
    },
    data: { consumedAt: now },
  });

  const otp = generateSixDigitOtp();
  const otpHash = hashOtpValue({
    channel: cleanChannel,
    purpose: cleanPurpose,
    identifier: normalizedId,
    otp,
  });

  const challenge = await prisma.otpChallenge.create({
    data: {
      channel: cleanChannel,
      purpose: cleanPurpose,
      identifier: normalizedId,
      otpHash,
      maxAttempts: OTP_MAX_ATTEMPTS,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      metadata: metadata || undefined,
      ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null,
    },
  });

  try {
    const delivery =
      cleanChannel === 'EMAIL'
        ? await dispatchOtpViaEmail({ email: normalizedId, otp, purpose: cleanPurpose })
        : await dispatchOtpViaWhatsapp({ phone10: normalizedId, otp, purpose: cleanPurpose });

    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { providerMessageId: delivery?.messageId || null },
    });

    await writeAuthAuditLog({
      eventType: 'OTP_SENT',
      channel: cleanChannel,
      purpose: cleanPurpose,
      identifier: normalizedId,
      status: 'SUCCESS',
      detail: `Provider: ${delivery?.provider || cleanChannel}`,
      ipAddress,
    });

    return {
      challengeId: challenge.id,
      channel: cleanChannel,
      purpose: cleanPurpose,
      maskedIdentifier: maskIdentifier(cleanChannel, normalizedId),
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      resendAfterSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
    };
  } catch (deliveryErr) {
    // Mark challenge consumed so failed deliveries can never be verified or block retries
    await prisma.otpChallenge
      .update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      })
      .catch(() => {});

    await writeAuthAuditLog({
      eventType: 'OTP_SEND_FAILED',
      channel: cleanChannel,
      purpose: cleanPurpose,
      identifier: normalizedId,
      status: 'FAILED',
      detail: deliveryErr?.message || 'Delivery failed',
      ipAddress,
    });

    throw deliveryErr instanceof AppError
      ? deliveryErr
      : new AppError(
          deliveryErr?.message || 'Unable to deliver OTP right now. Please try again.',
          deliveryErr?.statusCode && deliveryErr.statusCode >= 400 ? deliveryErr.statusCode : 502
        );
  }
}

/**
 * Verify a 6-digit OTP atomically, enforcing expiry, attempt limits, and single-use consumption.
 */
export async function verifyOtpChallenge({
  channel = 'WHATSAPP',
  purpose,
  identifier,
  otp,
  ipAddress = null,
}) {
  const cleanChannel = String(channel || 'WHATSAPP').trim().toUpperCase();
  const cleanPurpose = String(purpose || '').trim().toUpperCase();
  const cleanOtp = String(otp || '').trim();

  const normalizedId =
    cleanChannel === 'EMAIL'
      ? String(identifier || '').trim().toLowerCase()
      : normalizeIndianPhone10(identifier);

  if (!normalizedId) {
    throw new AppError(
      cleanChannel === 'EMAIL'
        ? 'Please enter a valid email address.'
        : 'Please enter a valid 10-digit Indian mobile number.',
      400
    );
  }

  if (!/^\d{6}$/.test(cleanOtp)) {
    throw new AppError('Please enter a valid 6-digit OTP code.', 400);
  }

  const now = new Date();
  const challenge = await prisma.otpChallenge.findFirst({
    where: {
      channel: cleanChannel,
      purpose: cleanPurpose,
      identifier: normalizedId,
      consumedAt: null,
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!challenge) {
    throw new AppError('No active OTP request found. Please request a new OTP.', 400);
  }

  if (new Date(challenge.expiresAt) <= now) {
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    });
    await writeAuthAuditLog({
      eventType: 'OTP_EXPIRED',
      channel: cleanChannel,
      purpose: cleanPurpose,
      identifier: normalizedId,
      status: 'FAILED',
      ipAddress,
    });
    throw new AppError('This OTP has expired. Please request a new one.', 400);
  }

  if (challenge.attemptCount >= challenge.maxAttempts) {
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    });
    throw new AppError(
      'Maximum verification attempts exceeded. Please request a new OTP.',
      429
    );
  }

  const isMatch = verifyOtpHash({
    channel: cleanChannel,
    purpose: cleanPurpose,
    identifier: normalizedId,
    otp: cleanOtp,
    expectedHash: challenge.otpHash,
  });

  if (!isMatch) {
    const nextAttempts = challenge.attemptCount + 1;
    const locked = nextAttempts >= challenge.maxAttempts;
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: {
        attemptCount: nextAttempts,
        ...(locked ? { consumedAt: now } : {}),
      },
    });
    await writeAuthAuditLog({
      eventType: 'OTP_INVALID',
      channel: cleanChannel,
      purpose: cleanPurpose,
      identifier: normalizedId,
      status: 'FAILED',
      detail: `Attempt ${nextAttempts}/${challenge.maxAttempts}`,
      ipAddress,
    });

    if (locked) {
      throw new AppError(
        'Incorrect OTP entered too many times. Please request a new OTP.',
        429
      );
    }
    throw new AppError(
      `Incorrect OTP. ${challenge.maxAttempts - nextAttempts} attempt(s) remaining.`,
      400
    );
  }

  // Atomic single-use consumption guard against race conditions
  const resetJti =
    cleanPurpose === 'PASSWORD_RESET' ? crypto.randomBytes(24).toString('hex') : null;

  const updatedCount = await prisma.otpChallenge.updateMany({
    where: {
      id: challenge.id,
      consumedAt: null,
    },
    data: {
      verifiedAt: now,
      consumedAt: now,
      ...(resetJti ? { resetTokenJti: resetJti } : {}),
    },
  });

  if (updatedCount.count === 0) {
    throw new AppError('This OTP has already been used. Please request a new one.', 400);
  }

  await writeAuthAuditLog({
    eventType: 'OTP_VERIFIED',
    channel: cleanChannel,
    purpose: cleanPurpose,
    identifier: normalizedId,
    status: 'SUCCESS',
    ipAddress,
  });

  return {
    challenge,
    resetTokenJti: resetJti,
  };
}

function isNetworkConnectivityError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.cause?.code || err?.code || '').toUpperCase();
  return (
    msg.includes('fetch failed') ||
    msg.includes('timeout') ||
    msg.includes('etimedout') ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    err?.name === 'TimeoutError' ||
    err?.name === 'AbortError' ||
    code.startsWith('UND_ERR_') ||
    ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'ENOTFOUND'].includes(code)
  );
}

/**
 * Establish a REAL Supabase Auth session for an existing or newly created customer
 * using Admin generateLink(magiclink) + server-side verifyOtp(token_hash).
 * Falls back cleanly to verified MySQL + signed HTTP-only cookie session if Supabase is unreachable.
 */
export async function issueRealSupabaseSessionForEmail(authEmail) {
  if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) {
    throw new AppError(
      'Supabase Auth service credentials are not configured on the server.',
      503
    );
  }

  const supabaseAdmin = getSupabaseAdminClient();
  const supabaseAnon = getSupabaseAnonClient();

  try {
    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: authEmail,
    });

    const hashedToken = linkData?.properties?.hashed_token;
    if (linkErr) {
      if (isNetworkConnectivityError(linkErr)) {
        throw linkErr;
      }
      throw new AppError(
        linkErr?.message || 'Unable to establish Supabase authentication session.',
        502
      );
    }
    if (!hashedToken) {
      throw new AppError('Unable to establish Supabase authentication session.', 502);
    }

    const { data: verifyData, error: verifyErr } = await supabaseAnon.auth.verifyOtp({
      token_hash: hashedToken,
      type: 'magiclink',
    });

    if (verifyErr) {
      if (isNetworkConnectivityError(verifyErr)) {
        throw verifyErr;
      }
      throw new AppError(
        verifyErr?.message || 'Failed to verify authentication session.',
        502
      );
    }

    if (!verifyData?.user || !verifyData?.session?.access_token) {
      throw new AppError('Failed to verify authentication session.', 502);
    }

    const mysqlUser = await findOrCreateMySqlUserFromSupabase(verifyData.user);
    if (mysqlUser.role === 'admin') {
      throw new AppError(
        'Admin accounts cannot sign in using customer OTP. Use the Admin Portal.',
        403
      );
    }

    const linkedCustomer = await findOrLinkCustomerForUser(mysqlUser);

    return {
      supabaseUser: verifyData.user,
      session: verifyData.session,
      mysqlUser,
      customer: linkedCustomer,
    };
  } catch (err) {
    if (!isNetworkConnectivityError(err)) {
      throw err;
    }

    console.warn(
      '[OTP Auth] Supabase unreachable; issuing verified local MySQL session fallback:',
      err?.message
    );

    const cleanEmail = String(authEmail || '').trim().toLowerCase();
    const mysqlUser = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!mysqlUser) {
      throw new AppError(
        'Authentication service is temporarily unreachable. Please try again in a moment.',
        503
      );
    }
    if (mysqlUser.role === 'admin') {
      throw new AppError(
        'Admin accounts cannot sign in using customer OTP. Use the Admin Portal.',
        403
      );
    }

    const linkedCustomer = await findOrLinkCustomerForUser(mysqlUser);
    return {
      supabaseUser: null,
      session: { access_token: null, refresh_token: null, expires_at: null },
      mysqlUser,
      customer: linkedCustomer,
      localFallback: true,
    };
  }
}

/**
 * Ensure a Supabase Auth user exists for a customer account (handles legacy Customer-only rows cleanly).
 */
export async function ensureSupabaseUserForOtpAccount({
  fullName,
  phone10 = null,
  email = null,
  password = null,
  authProvider = 'whatsapp_otp',
}) {
  if (!isSupabaseConfigured() || !isSupabaseAdminConfigured()) {
    throw new AppError('Supabase Auth is not configured on the server.', 503);
  }

  const supabaseAdmin = getSupabaseAdminClient();
  const cleanPhone = phone10 ? normalizeIndianPhone10(phone10) : null;
  const e164Phone = cleanPhone ? `+91${cleanPhone}` : null;
  const fallbackSyntheticEmail = cleanPhone
    ? `wa_91${cleanPhone}@phone.muskancollection.local`
    : null;
  const cleanEmail = email ? String(email).trim().toLowerCase() : fallbackSyntheticEmail;

  if (!cleanEmail) {
    throw new AppError('Email or verified mobile number is required.', 400);
  }

  // Check if MySQL user already exists with supabaseUid
  let existingUser = cleanPhone
    ? await prisma.user.findFirst({ where: { phone: cleanPhone } })
    : null;
  if (!existingUser && email) {
    existingUser = await prisma.user.findUnique({
      where: { email: String(email).trim().toLowerCase() },
    });
  }

  if (existingUser) {
    if (existingUser.role === 'admin') {
      throw new AppError('Admin accounts cannot use customer OTP authentication.', 403);
    }
    const check = await supabaseAdmin.auth.admin
      .getUserById(existingUser.supabaseUid)
      .catch(() => null);
    if (check?.data?.user?.email) {
      return {
        authEmail: check.data.user.email,
        supabaseUid: check.data.user.id,
        mysqlUser: existingUser,
      };
    }
  }

  // Create new Supabase Auth user cleanly (with local fallback if Supabase is unreachable)
  const randomPassword =
    password || `Mc!${crypto.randomBytes(16).toString('hex')}9A`;

  let createRes;
  try {
    createRes = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      ...(e164Phone ? { phone: e164Phone, phone_confirm: true } : {}),
      email_confirm: true,
      password: randomPassword,
      user_metadata: {
        full_name: fullName || (cleanPhone ? `Patron ${cleanPhone.slice(-4)}` : 'Patron'),
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        auth_provider: authProvider,
      },
    });
  } catch (err) {
    if (!isNetworkConnectivityError(err)) throw err;
    createRes = { error: err, data: null };
  }

  if (createRes?.error && isNetworkConnectivityError(createRes.error)) {
    if (existingUser) {
      return {
        authEmail: existingUser.email,
        supabaseUid: existingUser.supabaseUid,
        mysqlUser: existingUser,
      };
    }

    const fallbackName = fullName || (cleanPhone ? `Patron ${cleanPhone.slice(-4)}` : cleanEmail.split('@')[0]);
    const localUser = await prisma.user.create({
      data: {
        supabaseUid: `local_${crypto.randomUUID()}`,
        email: cleanEmail,
        fullName: fallbackName,
        phone: cleanPhone || null,
        phoneVerified: Boolean(cleanPhone),
        authProvider: authProvider || 'email_otp',
        role: 'user',
      },
    });
    return {
      authEmail: localUser.email,
      supabaseUid: localUser.supabaseUid,
      mysqlUser: localUser,
    };
  }

  if (createRes.error || !createRes.data?.user) {
    throw new AppError(
      createRes.error?.message || 'Unable to create customer account right now.',
      400
    );
  }

  const sbUser = createRes.data.user;
  const mysqlUser = await findOrCreateMySqlUserFromSupabase(sbUser, fullName || null);

  if (cleanPhone) {
    await prisma.user.update({
      where: { id: mysqlUser.id },
      data: {
        phone: cleanPhone,
        phoneVerified: true,
        ...(authProvider ? { authProvider } : {}),
      },
    });
  }

  return {
    authEmail: sbUser.email,
    supabaseUid: sbUser.id,
    mysqlUser,
  };
}

export function signSingleUseResetToken({ challengeId, jti, supabaseUid, identifier, channel }) {
  return jwt.sign(
    {
      tokenKind: 'OTP_PASSWORD_RESET',
      challengeId,
      jti,
      sub: supabaseUid,
      identifier,
      channel,
    },
    getResetJwtSecret(),
    { expiresIn: RESET_TOKEN_EXPIRES_IN }
  );
}

export function verifySingleUseResetToken(token) {
  try {
    const decoded = jwt.verify(String(token || ''), getResetJwtSecret());
    if (
      decoded?.tokenKind !== 'OTP_PASSWORD_RESET' ||
      !decoded?.challengeId ||
      !decoded?.jti ||
      !decoded?.sub
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function updatePasswordWithSupabaseAdmin({ supabaseUid, newPassword, customerId = null }) {
  if (!isSupabaseAdminConfigured()) {
    throw new AppError('Supabase admin credentials missing on server.', 503);
  }
  const supabaseAdmin = getSupabaseAdminClient();
  const { error } = await supabaseAdmin.auth.admin.updateUserById(supabaseUid, {
    password: String(newPassword),
  });
  if (error) {
    throw new AppError(error.message || 'Unable to update password right now.', 400);
  }

  // Keep legacy customer passwordHash synced only if that customer row already used passwordHash
  if (customerId) {
    const cust = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, passwordHash: true },
    });
    if (cust?.passwordHash) {
      const nextHash = await bcrypt.hash(String(newPassword), 12);
      await prisma.customer.update({
        where: { id: cust.id },
        data: { passwordHash: nextHash },
      });
    }
  }
}
