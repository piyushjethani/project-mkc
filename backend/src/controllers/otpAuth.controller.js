import jwt from 'jsonwebtoken';
import prisma from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { generateToken, getCookieOptions } from '../utils/token.js';
import { buildRegistrationConsentData } from '../utils/consent.js';
import {
  createAndSendOtpChallenge,
  ensureSupabaseUserForOtpAccount,
  findAccountByEmail,
  findAccountByPhone,
  formatIndianDisplayPhone,
  issueRealSupabaseSessionForEmail,
  maskIdentifier,
  normalizeIndianPhone10,
  signSingleUseResetToken,
  updatePasswordWithSupabaseAdmin,
  verifyOtpChallenge,
  verifySingleUseResetToken,
  writeAuthAuditLog,
} from '../services/otpAuth.service.js';

function getRoleCookieSecret() {
  const secret = process.env.AUTH_COOKIE_SECRET || process.env.JWT_SECRET;
  if (secret && String(secret).trim().length >= 32) return String(secret).trim();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_COOKIE_SECRET or JWT_SECRET must be configured in production.');
  }
  return 'dev_only_auth_cookie_secret_change_me_2026_32chars';
}

function setCustomerSessionCookies(res, { accessToken, refreshToken, user, customer }) {
  const opts = getCookieOptions();
  if (accessToken) res.cookie('mc_access_token', accessToken, opts);
  if (refreshToken) res.cookie('mc_refresh_token', refreshToken, opts);
  if (customer?.id) {
    const customerJwt = generateToken({
      id: customer.id,
      phone: customer.phone || null,
      type: 'CUSTOMER',
    });
    res.cookie('customer_token', customerJwt, opts);
  }
  if (user) {
    const roleToken = jwt.sign(
      {
        sub: String(user.supabaseUid || user.id),
        id: user.id,
        email: user.email,
        role: user.role,
        tokenKind: 'ROLE_COOKIE',
      },
      getRoleCookieSecret(),
      { expiresIn: '7d' }
    );
    res.cookie('mc_role_token', roleToken, opts);
    res.cookie('mc_customer_session', '1', { ...opts, httpOnly: false });
  }
}

function clearCustomerSessionCookies(res) {
  const baseOpts = { ...getCookieOptions(), maxAge: 0 };
  res.clearCookie('mc_access_token', baseOpts);
  res.clearCookie('mc_refresh_token', baseOpts);
  res.clearCookie('mc_role_token', baseOpts);
  res.clearCookie('customer_token', baseOpts);
  res.clearCookie('mc_customer_session', { ...baseOpts, httpOnly: false });
}

function resolveIdentifier(channel, { phone, email }) {
  if (channel === 'EMAIL') {
    const clean = String(email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(clean)) {
      throw new AppError('Please enter a valid email address.', 400);
    }
    return clean;
  }
  const cleanPhone = normalizeIndianPhone10(phone);
  if (!cleanPhone) {
    throw new AppError('Please enter a valid 10-digit Indian mobile number.', 400);
  }
  return cleanPhone;
}

/**
 * POST /api/auth/whatsapp/send-otp  (also /api/auth/otp/send)
 * Supports LOGIN, REGISTER, and LINK_PHONE across WHATSAPP or EMAIL channel.
 */
export const sendOtp = async (req, res, next) => {
  try {
    const channel = String(req.body.channel || 'WHATSAPP').toUpperCase();
    const purpose = String(req.body.purpose || 'LOGIN').toUpperCase();
    const identifier = resolveIdentifier(channel, req.body);

    if (purpose === 'LOGIN') {
      const account =
        channel === 'EMAIL'
          ? await findAccountByEmail(identifier)
          : await findAccountByPhone(identifier);

      if (account.isAdmin) {
        return sendError(res, {
          message: 'Admin accounts must sign in through the Admin Portal.',
          statusCode: 403,
        });
      }
      if (!account.mysqlUser && !account.customer) {
        return sendError(res, {
          message:
            channel === 'EMAIL'
              ? 'No customer account found for this email. Please create an account first.'
              : 'No customer account found for this mobile number. Please create an account first.',
          statusCode: 404,
        });
      }
    } else if (purpose === 'REGISTER') {
      const account =
        channel === 'EMAIL'
          ? await findAccountByEmail(identifier)
          : await findAccountByPhone(identifier);

      if (account.isAdmin) {
        return sendError(res, {
          message: 'Unable to register with this identifier.',
          statusCode: 409,
        });
      }

      if (channel === 'EMAIL' && account.mysqlUser) {
        return sendError(res, {
          message: 'An account with this email already exists. Please sign in.',
          statusCode: 409,
        });
      }

      if (
        channel === 'WHATSAPP' &&
        (account.mysqlUser?.phoneVerified || account.customer?.phoneVerified)
      ) {
        return sendError(res, {
          message: 'An account with this mobile number already exists. Please sign in.',
          statusCode: 409,
        });
      }
    }

    const result = await createAndSendOtpChallenge({
      channel,
      purpose,
      identifier,
      metadata: req.body.fullName ? { fullName: String(req.body.fullName).trim() } : null,
      ipAddress: req.ip,
    });

    const msg =
      channel === 'EMAIL'
        ? `Your OTP has been sent to ${result.maskedIdentifier}.`
        : `Your OTP has been sent to your WhatsApp number ${formatIndianDisplayPhone(identifier)}.`;

    return sendSuccess(res, {
      message: msg,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/whatsapp/verify-otp  (also /api/auth/otp/verify)
 * Verifies LOGIN / REGISTER / LINK_PHONE OTP and issues a real Supabase Auth session.
 */
export const verifyOtp = async (req, res, next) => {
  try {
    const channel = String(req.body.channel || 'WHATSAPP').toUpperCase();
    const purpose = String(req.body.purpose || 'LOGIN').toUpperCase();
    const identifier = resolveIdentifier(channel, req.body);

    await verifyOtpChallenge({
      channel,
      purpose,
      identifier,
      otp: req.body.otp,
      ipAddress: req.ip,
    });

    const account =
      channel === 'EMAIL'
        ? await findAccountByEmail(identifier)
        : await findAccountByPhone(identifier);

    if (account.isAdmin) {
      return sendError(res, {
        message: 'Admin accounts cannot sign in via customer OTP.',
        statusCode: 403,
      });
    }

    let authEmail = account.mysqlUser?.email || null;
    if (!authEmail && purpose === 'LOGIN') {
      if (!account.customer) {
        return sendError(res, {
          message: 'Account not found. Please register first.',
          statusCode: 404,
        });
      }
      const ensured = await ensureSupabaseUserForOtpAccount({
        fullName: account.customer.name,
        phone10: channel === 'WHATSAPP' ? identifier : account.customer.phone,
        email: account.customer.email,
        authProvider: channel === 'EMAIL' ? 'email_otp' : 'whatsapp_otp',
      });
      authEmail = ensured.authEmail;
    }

    if (purpose === 'REGISTER') {
      const ensured = await ensureSupabaseUserForOtpAccount({
        fullName: req.body.fullName || account.customer?.name,
        phone10: channel === 'WHATSAPP' ? identifier : null,
        email: channel === 'EMAIL' ? identifier : req.body.email || null,
        password: req.body.password || null,
        authProvider: channel === 'EMAIL' ? 'email_otp' : 'whatsapp_otp',
      });
      authEmail = ensured.authEmail;
    }

    const { session, mysqlUser, customer } = await issueRealSupabaseSessionForEmail(authEmail);

    if (channel === 'WHATSAPP') {
      await Promise.all([
        prisma.user.update({
          where: { id: mysqlUser.id },
          data: {
            phone: mysqlUser.phone || identifier,
            phoneVerified: true,
          },
        }),
        customer?.id
          ? prisma.customer.update({
              where: { id: customer.id },
              data: {
                phone: customer.phone || identifier,
                phoneVerified: true,
                lastLoginAt: new Date(),
              },
            })
          : Promise.resolve(),
      ]);
    } else if (customer?.id) {
      await prisma.customer.update({
        where: { id: customer.id },
        data: { lastLoginAt: new Date() },
      });
    }

    setCustomerSessionCookies(res, {
      accessToken: session?.access_token || null,
      refreshToken: session?.refresh_token || null,
      user: mysqlUser,
      customer,
    });

    await writeAuthAuditLog({
      eventType: purpose === 'REGISTER' ? 'REGISTER_OTP' : 'LOGIN_OTP',
      channel,
      purpose,
      identifier,
      userId: mysqlUser.id,
      customerId: customer?.id || null,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return sendSuccess(res, {
      message: 'Verified and signed in successfully.',
      data: {
        user: {
          id: mysqlUser.id,
          supabaseUid: mysqlUser.supabaseUid,
          email: mysqlUser.email,
          fullName: mysqlUser.fullName,
          phone: mysqlUser.phone || identifier,
          phoneVerified: true,
          role: mysqlUser.role,
        },
        customer,
        role: mysqlUser.role,
        redirectTo: '/',
        accessToken: session?.access_token || null,
        refreshToken: session?.refresh_token || null,
        expiresAt: session?.expires_at || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/whatsapp/register  (also /api/auth/otp/register)
 * 2-step handler:
 * - Without `otp`: validates name/mobile/optional email, checks duplicates, sends registration OTP.
 * - With `otp`: verifies OTP, creates Supabase Auth + MySQL user + Customer, establishes real session.
 */
export const registerWithOtp = async (req, res, next) => {
  try {
    const channel = String(req.body.channel || 'WHATSAPP').toUpperCase();
    const { fullName, phone, email, otp, password } = req.body;
    const cleanPhone = phone ? normalizeIndianPhone10(phone) : null;
    const cleanEmail = email ? String(email).trim().toLowerCase() : null;

    if (channel === 'WHATSAPP' && !cleanPhone) {
      return sendError(res, {
        message: 'Please enter a valid 10-digit Indian mobile number.',
        statusCode: 400,
      });
    }
    if (channel === 'EMAIL' && !cleanEmail) {
      return sendError(res, {
        message: 'Please enter a valid email address.',
        statusCode: 400,
      });
    }

    const identifier = channel === 'EMAIL' ? cleanEmail : cleanPhone;

    // Duplicate & admin protection check
    const byPhone = cleanPhone ? await findAccountByPhone(cleanPhone) : { mysqlUser: null, customer: null, isAdmin: false };
    const byEmail = cleanEmail ? await findAccountByEmail(cleanEmail) : { mysqlUser: null, customer: null, isAdmin: false };

    if (byPhone.isAdmin || byEmail.isAdmin) {
      return sendError(res, {
        message: 'Unable to register with these credentials.',
        statusCode: 409,
      });
    }
    if (byEmail.mysqlUser) {
      return sendError(res, {
        message: 'An account with this email address already exists. Please sign in.',
        statusCode: 409,
      });
    }
    if (cleanPhone && (byPhone.mysqlUser?.phoneVerified || byPhone.customer?.phoneVerified)) {
      return sendError(res, {
        message: 'An account with this mobile number already exists. Please sign in.',
        statusCode: 409,
      });
    }

    // Step 1: Send OTP if not yet submitted
    if (!otp) {
      const sent = await createAndSendOtpChallenge({
        channel,
        purpose: 'REGISTER',
        identifier,
        metadata: {
          fullName: fullName.trim(),
          email: cleanEmail || null,
          phone: cleanPhone || null,
        },
        ipAddress: req.ip,
      });

      return sendSuccess(res, {
        message:
          channel === 'EMAIL'
            ? `Your OTP has been sent to ${sent.maskedIdentifier}.`
            : `Your OTP has been sent to your WhatsApp number ${formatIndianDisplayPhone(cleanPhone)}.`,
        data: {
          step: 'VERIFY_OTP',
          ...sent,
        },
      });
    }

    // Step 2: Verify OTP and create customer account + real Supabase session
    await verifyOtpChallenge({
      channel,
      purpose: 'REGISTER',
      identifier,
      otp,
      ipAddress: req.ip,
    });

    const ensured = await ensureSupabaseUserForOtpAccount({
      fullName: fullName.trim(),
      phone10: cleanPhone,
      email: cleanEmail,
      password: password || null,
      authProvider: channel === 'EMAIL' ? 'email_otp' : 'whatsapp_otp',
    });

    const { session, mysqlUser, customer } = await issueRealSupabaseSessionForEmail(
      ensured.authEmail
    );

    const consentData = buildRegistrationConsentData({
      emailMarketingConsent: req.body.emailMarketingConsent,
      whatsappMarketingConsent: req.body.whatsappMarketingConsent,
      whatsappNumber: cleanPhone || customer?.phone || null,
      hasEmail: Boolean(cleanEmail || customer?.email),
      source: 'REGISTRATION',
    });

    if (cleanPhone || Object.keys(consentData).length > 0) {
      await Promise.all([
        cleanPhone
          ? prisma.user.update({
              where: { id: mysqlUser.id },
              data: { phone: cleanPhone, phoneVerified: true, fullName: fullName.trim() },
            })
          : Promise.resolve(),
        customer?.id
          ? prisma.customer.update({
              where: { id: customer.id },
              data: {
                ...(cleanPhone ? { phone: cleanPhone, phoneVerified: true } : {}),
                name: fullName.trim(),
                lastLoginAt: new Date(),
                ...consentData,
              },
            })
          : Promise.resolve(),
      ]);
    }

    setCustomerSessionCookies(res, {
      accessToken: session?.access_token || null,
      refreshToken: session?.refresh_token || null,
      user: mysqlUser,
      customer,
    });

    await writeAuthAuditLog({
      eventType: 'REGISTER_OTP_COMPLETED',
      channel,
      purpose: 'REGISTER',
      identifier,
      userId: mysqlUser.id,
      customerId: customer?.id || null,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Account created and signed in successfully.',
      data: {
        user: {
          id: mysqlUser.id,
          supabaseUid: mysqlUser.supabaseUid,
          email: mysqlUser.email,
          fullName: fullName.trim(),
          phone: cleanPhone || mysqlUser.phone || null,
          phoneVerified: Boolean(cleanPhone),
          role: mysqlUser.role,
        },
        customer,
        role: mysqlUser.role,
        redirectTo: '/',
        accessToken: session?.access_token || null,
        refreshToken: session?.refresh_token || null,
        expiresAt: session?.expires_at || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/whatsapp/forgot-password/send-otp
 * Never exposes whether an account exists. Sends OTP only if eligible non-admin customer exists.
 */
export const forgotPasswordSendOtp = async (req, res, next) => {
  try {
    const channel = String(req.body.channel || 'WHATSAPP').toUpperCase();
    const identifier = resolveIdentifier(channel, req.body);

    const account =
      channel === 'EMAIL'
        ? await findAccountByEmail(identifier)
        : await findAccountByPhone(identifier);

    const eligible =
      !account.isAdmin && Boolean(account.mysqlUser?.supabaseUid || account.customer);

    if (eligible) {
      await createAndSendOtpChallenge({
        channel,
        purpose: 'PASSWORD_RESET',
        identifier,
        ipAddress: req.ip,
      });
    } else {
      await writeAuthAuditLog({
        eventType: 'PASSWORD_RESET_OTP_SKIPPED',
        channel,
        purpose: 'PASSWORD_RESET',
        identifier,
        status: 'IGNORED',
        detail: account.isAdmin ? 'Admin blocked' : 'No matching customer account',
        ipAddress: req.ip,
      });
    }

    return sendSuccess(res, {
      message:
        channel === 'EMAIL'
          ? 'If an account exists for that email address, a password reset OTP has been sent.'
          : 'Password reset OTP has been sent to your registered WhatsApp number.',
      data: {
        channel,
        maskedIdentifier: maskIdentifier(channel, identifier),
        resendAfterSeconds: 45,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/whatsapp/forgot-password/verify-otp
 * Verifies PASSWORD_RESET OTP and returns a short-lived, single-use resetToken.
 */
export const forgotPasswordVerifyOtp = async (req, res, next) => {
  try {
    const channel = String(req.body.channel || 'WHATSAPP').toUpperCase();
    const identifier = resolveIdentifier(channel, req.body);

    const { challenge, resetTokenJti } = await verifyOtpChallenge({
      channel,
      purpose: 'PASSWORD_RESET',
      identifier,
      otp: req.body.otp,
      ipAddress: req.ip,
    });

    const account =
      channel === 'EMAIL'
        ? await findAccountByEmail(identifier)
        : await findAccountByPhone(identifier);

    if (account.isAdmin || (!account.mysqlUser && !account.customer)) {
      return sendError(res, {
        message: 'Unable to authorize password reset for this account.',
        statusCode: 400,
      });
    }

    let supabaseUid = account.mysqlUser?.supabaseUid || null;
    if (!supabaseUid && account.customer) {
      const ensured = await ensureSupabaseUserForOtpAccount({
        fullName: account.customer.name,
        phone10: channel === 'WHATSAPP' ? identifier : account.customer.phone,
        email: account.customer.email,
        authProvider: channel === 'EMAIL' ? 'email_otp' : 'whatsapp_otp',
      });
      supabaseUid = ensured.supabaseUid;
    }

    const resetToken = signSingleUseResetToken({
      challengeId: challenge.id,
      jti: resetTokenJti,
      supabaseUid,
      identifier,
      channel,
    });

    return sendSuccess(res, {
      message: 'OTP verified. You may now set your new password.',
      data: {
        resetToken,
        expiresInSeconds: 600,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/whatsapp/reset-password
 * Validates single-use resetToken, updates Supabase Auth password cleanly, and invalidates reset challenges.
 */
export const resetPasswordWithOtp = async (req, res, next) => {
  try {
    const { resetToken, password } = req.body;
    const decoded = verifySingleUseResetToken(resetToken);
    if (!decoded) {
      return sendError(res, {
        message: 'Your password reset authorization is invalid or has expired. Please verify a new OTP.',
        statusCode: 401,
      });
    }

    const challenge = await prisma.otpChallenge.findUnique({
      where: { id: decoded.challengeId },
    });

    if (
      !challenge ||
      challenge.purpose !== 'PASSWORD_RESET' ||
      challenge.resetTokenJti !== decoded.jti ||
      challenge.resetUsedAt !== null
    ) {
      return sendError(res, {
        message: 'This password reset authorization has already been used or invalidated.',
        statusCode: 401,
      });
    }

    const mysqlUser = await prisma.user.findUnique({
      where: { supabaseUid: decoded.sub },
    });
    if (mysqlUser?.role === 'admin') {
      return sendError(res, {
        message: 'Admin passwords cannot be reset through customer OTP recovery.',
        statusCode: 403,
      });
    }

    const customer = mysqlUser?.email
      ? await prisma.customer.findFirst({ where: { email: mysqlUser.email } })
      : null;

    // Atomic single-use lock on resetUsedAt
    const locked = await prisma.otpChallenge.updateMany({
      where: {
        id: challenge.id,
        resetUsedAt: null,
      },
      data: { resetUsedAt: new Date() },
    });
    if (locked.count === 0) {
      return sendError(res, {
        message: 'This password reset authorization has already been used.',
        statusCode: 401,
      });
    }

    await updatePasswordWithSupabaseAdmin({
      supabaseUid: decoded.sub,
      newPassword: password,
      customerId: customer?.id || null,
    });

    // Invalidate all other outstanding PASSWORD_RESET challenges for this identifier
    await prisma.otpChallenge.updateMany({
      where: {
        purpose: 'PASSWORD_RESET',
        identifier: challenge.identifier,
        consumedAt: null,
      },
      data: { consumedAt: new Date() },
    });

    clearCustomerSessionCookies(res);

    await writeAuthAuditLog({
      eventType: 'PASSWORD_RESET_OTP_COMPLETED',
      channel: challenge.channel,
      purpose: 'PASSWORD_RESET',
      identifier: challenge.identifier,
      userId: mysqlUser?.id || null,
      customerId: customer?.id || null,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return sendSuccess(res, {
      message: 'Your password has been reset successfully. Please log in with your new password.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/link-phone/send-otp & /api/auth/link-phone/verify-otp
 * Authenticated customer securely links & verifies their +91 mobile number via WhatsApp OTP.
 */
export const sendLinkPhoneOtp = async (req, res, next) => {
  try {
    const cleanPhone = normalizeIndianPhone10(req.body.phone);
    if (!cleanPhone) {
      return sendError(res, {
        message: 'Please enter a valid 10-digit Indian mobile number.',
        statusCode: 400,
      });
    }

    const existing = await findAccountByPhone(cleanPhone);
    if (
      (existing.mysqlUser && existing.mysqlUser.id !== req.user?.id && existing.mysqlUser.phoneVerified) ||
      (existing.customer && existing.customer.email !== req.user?.email && existing.customer.phoneVerified)
    ) {
      return sendError(res, {
        message: 'This mobile number is already verified on another account.',
        statusCode: 409,
      });
    }

    const sent = await createAndSendOtpChallenge({
      channel: 'WHATSAPP',
      purpose: 'LINK_PHONE',
      identifier: cleanPhone,
      metadata: { userId: req.user?.id || null },
      ipAddress: req.ip,
    });

    return sendSuccess(res, {
      message: `Your OTP has been sent to your WhatsApp number ${formatIndianDisplayPhone(cleanPhone)}.`,
      data: sent,
    });
  } catch (error) {
    next(error);
  }
};

export const verifyLinkPhoneOtp = async (req, res, next) => {
  try {
    const cleanPhone = normalizeIndianPhone10(req.body.phone);
    if (!cleanPhone) {
      return sendError(res, {
        message: 'Please enter a valid 10-digit Indian mobile number.',
        statusCode: 400,
      });
    }

    await verifyOtpChallenge({
      channel: 'WHATSAPP',
      purpose: 'LINK_PHONE',
      identifier: cleanPhone,
      otp: req.body.otp,
      ipAddress: req.ip,
    });

    await prisma.user.update({
      where: { id: req.user.id },
      data: { phone: cleanPhone, phoneVerified: true },
    });

    const customer = await prisma.customer.findFirst({ where: { email: req.user.email } });
    if (customer) {
      const taken = await prisma.customer.findUnique({ where: { phone: cleanPhone } });
      if (!taken || taken.id === customer.id) {
        await prisma.customer.update({
          where: { id: customer.id },
          data: { phone: cleanPhone, phoneVerified: true },
        });
      }
    }

    await writeAuthAuditLog({
      eventType: 'PHONE_LINKED_VERIFIED',
      channel: 'WHATSAPP',
      purpose: 'LINK_PHONE',
      identifier: cleanPhone,
      userId: req.user.id,
      customerId: customer?.id || null,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return sendSuccess(res, {
      message: 'Mobile number verified and linked to your account.',
      data: { phone: cleanPhone, phoneVerified: true },
    });
  } catch (error) {
    next(error);
  }
};
