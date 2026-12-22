import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import prisma from '../src/config/prisma.js';

let lastSentOtp = null;
let lastSentChannel = null;
let simulateWhatsappFailure = false;

vi.mock('../src/services/whatsapp.service.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    isWhatsappConfigured: () => true,
    sendWhatsappCloudMessage: async ({ bodyParams, fallbackText }) => {
      if (simulateWhatsappFailure) {
        const err = new Error('Meta Cloud API unavailable');
        err.statusCode = 502;
        throw err;
      }
      lastSentChannel = 'WHATSAPP';
      const fromParam = Array.isArray(bodyParams) ? bodyParams[0] : null;
      const fromText = fallbackText?.match(/\b(\d{6})\b/)?.[1] || null;
      lastSentOtp = fromParam || fromText;
      return {
        provider: 'WHATSAPP_CLOUD',
        messageId: `wamid.test.${Date.now()}`,
        statusCode: 200,
      };
    },
  };
});

vi.mock('../src/services/marketingEmail.service.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getEmailProviderInfo: () => ({
      provider: 'RESEND',
      configured: true,
      hasSmtpFallback: false,
      fromAddress: 'onboarding@resend.dev',
    }),
    sendMarketingEmail: async ({ subject }) => {
      lastSentChannel = 'EMAIL';
      lastSentOtp = subject?.match(/\b(\d{6})\b/)?.[1] || null;
      return {
        provider: 'RESEND',
        messageId: `resend.test.${Date.now()}`,
        statusCode: 200,
      };
    },
  };
});

const mockSbUsersByEmail = new Map();
const mockSbUsersById = new Map();
const mockMagicTokens = new Map();

vi.mock('../src/config/supabase.js', () => {
  const anonClient = {
    auth: {
      verifyOtp: async ({ token_hash }) => {
        const user = mockMagicTokens.get(token_hash);
        if (!user) return { data: { user: null, session: null }, error: { message: 'Invalid token' } };
        return {
          data: {
            user,
            session: {
              access_token: `sb-access-${user.id}`,
              refresh_token: `sb-refresh-${user.id}`,
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            },
          },
          error: null,
        };
      },
      getUser: async (token) => {
        const uid = String(token || '').replace('sb-access-', '');
        const user = mockSbUsersById.get(uid);
        if (!user) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user }, error: null };
      },
    },
  };

  const adminClient = {
    auth: {
      admin: {
        createUser: async ({ email, phone, password, user_metadata }) => {
          const cleanEmail = email.toLowerCase();
          if (mockSbUsersByEmail.has(cleanEmail)) {
            return { data: { user: null }, error: { message: 'Already exists' } };
          }
          const uid = `sb-otp-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
          const u = { id: uid, email: cleanEmail, phone, password, user_metadata };
          mockSbUsersByEmail.set(cleanEmail, u);
          mockSbUsersById.set(uid, u);
          return { data: { user: u }, error: null };
        },
        getUserById: async (uid) => {
          const u = mockSbUsersById.get(uid);
          return u ? { data: { user: u }, error: null } : { data: { user: null }, error: null };
        },
        generateLink: async ({ email }) => {
          const u = mockSbUsersByEmail.get(email.toLowerCase());
          if (!u) return { data: null, error: { message: 'User not found' } };
          const hash = `magic-${u.id}-${Date.now()}`;
          mockMagicTokens.set(hash, u);
          return { data: { properties: { hashed_token: hash } }, error: null };
        },
        updateUserById: async (uid, { password }) => {
          const u = mockSbUsersById.get(uid);
          if (!u) return { data: null, error: { message: 'Not found' } };
          u.password = password;
          return { data: { user: u }, error: null };
        },
      },
    },
  };

  return {
    isSupabaseConfigured: () => true,
    isSupabaseAdminConfigured: () => true,
    getSupabaseAnonClient: () => anonClient,
    getSupabaseAdminClient: () => adminClient,
    getSupabaseConfig: () => ({
      url: 'https://mock.supabase.co',
      anonKey: 'mock-anon',
      serviceRoleKey: 'mock-service',
    }),
  };
});

process.env.WHATSAPP_OTP_ALLOW_TEXT = 'true';
const { default: app } = await import('../src/server.js');

describe('WhatsApp & Email OTP Authentication System', () => {
  const rand = Math.floor(100000 + Math.random() * 899999);
  const testPhone = `9876${rand}`;
  const testEmail = `wa_otp_${rand}@example.com`;
  const secondPhone = `9811${rand}`;
  const adminTestEmail = `admin_otp_block_${rand}@example.com`;
  const adminTestPhone = `9822${rand}`;

  beforeAll(async () => {
    const uid = `sb-admin-block-${rand}`;
    const sbAdminUser = { id: uid, email: adminTestEmail, user_metadata: { full_name: 'Admin User' } };
    mockSbUsersByEmail.set(adminTestEmail, sbAdminUser);
    mockSbUsersById.set(uid, sbAdminUser);
    await prisma.user.create({
      data: {
        supabaseUid: uid,
        email: adminTestEmail,
        fullName: 'Admin User',
        phone: adminTestPhone,
        role: 'admin',
      },
    });
  });

  afterAll(async () => {
    await prisma.otpChallenge.deleteMany({
      where: { identifier: { in: [testPhone, testEmail, secondPhone, adminTestPhone] } },
    });
    await prisma.authAuditLog.deleteMany({
      where: { createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) } },
    });
    await prisma.customer.deleteMany({
      where: { OR: [{ phone: { in: [testPhone, secondPhone] } }, { email: testEmail }] },
    });
    await prisma.user.deleteMany({
      where: {
        OR: [
          { phone: { in: [testPhone, secondPhone, adminTestPhone] } },
          { email: { in: [testEmail, adminTestEmail] } },
        ],
      },
    });
    await prisma.$disconnect();
  });

  it('rejects invalid mobile numbers cleanly', async () => {
    const res = await request(app).post('/api/auth/whatsapp/send-otp').send({
      channel: 'WHATSAPP',
      purpose: 'LOGIN',
      phone: '12345',
    });
    expect(res.status).toBe(400);
  });

  it('registers a new customer via WhatsApp OTP, prevents duplicates, and establishes real session cookies', async () => {
    const sendRes = await request(app).post('/api/auth/whatsapp/register').send({
      channel: 'WHATSAPP',
      fullName: 'Meera Patron',
      phone: testPhone,
      email: testEmail,
    });
    expect(sendRes.status).toBe(200);
    expect(sendRes.body.data.step).toBe('VERIFY_OTP');
    expect(lastSentChannel).toBe('WHATSAPP');
    expect(lastSentOtp).toMatch(/^\d{6}$/);

    // Resend cooldown enforced within 45s
    const cooldownRes = await request(app).post('/api/auth/whatsapp/register').send({
      channel: 'WHATSAPP',
      fullName: 'Meera Patron',
      phone: testPhone,
    });
    expect(cooldownRes.status).toBe(429);

    // Wrong OTP fails and decrements attempts
    const badVerify = await request(app).post('/api/auth/whatsapp/register').send({
      channel: 'WHATSAPP',
      fullName: 'Meera Patron',
      phone: testPhone,
      email: testEmail,
      otp: '000000',
    });
    expect(badVerify.status).toBe(400);

    // Correct OTP succeeds & creates session
    const okVerify = await request(app).post('/api/auth/whatsapp/register').send({
      channel: 'WHATSAPP',
      fullName: 'Meera Patron',
      phone: testPhone,
      email: testEmail,
      otp: lastSentOtp,
    });
    expect(okVerify.status).toBe(201);
    expect(okVerify.body.data.user.phone).toBe(testPhone);
    expect(okVerify.body.data.user.phoneVerified).toBe(true);
    expect(okVerify.body.data.accessToken).toContain('sb-access-');
    const cookies = okVerify.headers['set-cookie'] || [];
    expect(cookies.some((c) => c.startsWith('mc_access_token='))).toBe(true);
    expect(cookies.some((c) => c.startsWith('customer_token='))).toBe(true);

    // Reusing same OTP fails
    const reuseRes = await request(app).post('/api/auth/whatsapp/register').send({
      channel: 'WHATSAPP',
      fullName: 'Meera Patron',
      phone: testPhone,
      otp: lastSentOtp,
    });
    expect(reuseRes.status).toBe(409);

    // Duplicate registration blocked
    const dupRes = await request(app).post('/api/auth/whatsapp/send-otp').send({
      channel: 'WHATSAPP',
      purpose: 'REGISTER',
      phone: testPhone,
    });
    expect(dupRes.status).toBe(409);
  });

  it('supports WhatsApp OTP login and Email OTP login, rejects expired OTPs, and handles delivery failure', async () => {
    // Clear recent cooldown in test DB so we can send login OTP immediately
    await prisma.otpChallenge.deleteMany({ where: { identifier: testPhone } });

    // Delivery failure returns 502 and cleans up challenge
    simulateWhatsappFailure = true;
    const failSend = await request(app).post('/api/auth/whatsapp/send-otp').send({
      channel: 'WHATSAPP',
      purpose: 'LOGIN',
      phone: testPhone,
    });
    expect(failSend.status).toBe(502);
    simulateWhatsappFailure = false;

    // Successful WhatsApp Login OTP
    const sendLogin = await request(app).post('/api/auth/whatsapp/send-otp').send({
      channel: 'WHATSAPP',
      purpose: 'LOGIN',
      phone: testPhone,
    });
    expect(sendLogin.status).toBe(200);
    const loginOtp = lastSentOtp;

    // Purpose isolation: LOGIN OTP cannot be used for PASSWORD_RESET
    const crossPurpose = await request(app)
      .post('/api/auth/whatsapp/forgot-password/verify-otp')
      .send({
        channel: 'WHATSAPP',
        phone: testPhone,
        otp: loginOtp,
      });
    expect(crossPurpose.status).toBe(400);

    // Expire the challenge in DB and verify rejection
    await prisma.otpChallenge.updateMany({
      where: { identifier: testPhone, purpose: 'LOGIN', consumedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expiredRes = await request(app).post('/api/auth/whatsapp/verify-otp').send({
      channel: 'WHATSAPP',
      purpose: 'LOGIN',
      phone: testPhone,
      otp: loginOtp,
    });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.message).toMatch(/expired/i);

    // Fresh Email OTP login
    const sendEmailOtp = await request(app).post('/api/auth/otp/send').send({
      channel: 'EMAIL',
      purpose: 'LOGIN',
      email: testEmail,
    });
    expect(sendEmailOtp.status).toBe(200);
    expect(lastSentChannel).toBe('EMAIL');

    const verifyEmailOtp = await request(app).post('/api/auth/otp/verify').send({
      channel: 'EMAIL',
      purpose: 'LOGIN',
      email: testEmail,
      otp: lastSentOtp,
    });
    expect(verifyEmailOtp.status).toBe(200);
    expect(verifyEmailOtp.body.data.user.email).toBe(testEmail);
  });

  it('supports Forgot Password via WhatsApp OTP with single-use resetToken, no enumeration, and blocks admin accounts', async () => {
    // Non-existent phone returns generic 200 without leaking existence
    const unknownForgot = await request(app)
      .post('/api/auth/whatsapp/forgot-password/send-otp')
      .send({ channel: 'WHATSAPP', phone: secondPhone });
    expect(unknownForgot.status).toBe(200);

    // Admin account blocked from customer OTP login & password reset
    const adminOtpLogin = await request(app).post('/api/auth/whatsapp/send-otp').send({
      channel: 'WHATSAPP',
      purpose: 'LOGIN',
      phone: adminTestPhone,
    });
    expect(adminOtpLogin.status).toBe(403);

    // Eligible customer receives PASSWORD_RESET OTP
    const sendReset = await request(app)
      .post('/api/auth/whatsapp/forgot-password/send-otp')
      .send({ channel: 'WHATSAPP', phone: testPhone });
    expect(sendReset.status).toBe(200);
    const resetOtp = lastSentOtp;

    // Verify reset OTP -> issues single-use resetToken
    const verifyReset = await request(app)
      .post('/api/auth/whatsapp/forgot-password/verify-otp')
      .send({ channel: 'WHATSAPP', phone: testPhone, otp: resetOtp });
    expect(verifyReset.status).toBe(200);
    const resetToken = verifyReset.body.data.resetToken;
    expect(resetToken).toBeTruthy();

    // Reset password using resetToken
    const doReset = await request(app).post('/api/auth/whatsapp/reset-password').send({
      resetToken,
      password: 'NewStrongPassword123',
      confirmPassword: 'NewStrongPassword123',
    });
    expect(doReset.status).toBe(200);

    // Verify Supabase user password updated
    const updatedSbUser = mockSbUsersByEmail.get(testEmail);
    expect(updatedSbUser.password).toBe('NewStrongPassword123');

    // Reusing same resetToken fails (single-use)
    const reuseToken = await request(app).post('/api/auth/whatsapp/reset-password').send({
      resetToken,
      password: 'AnotherPassword123',
      confirmPassword: 'AnotherPassword123',
    });
    expect(reuseToken.status).toBe(401);
  });
});
