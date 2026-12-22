import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import prisma from '../src/config/prisma.js';

// Mock Supabase SDK cleanly so auth & authorization flow runs deterministically in CI/local MySQL
const mockUsersByEmail = new Map();
const mockUsersByToken = new Map();

vi.mock('../src/config/supabase.js', () => {
  const client = {
    auth: {
      signUp: async ({ email, password, options }) => {
        const key = email.toLowerCase();
        if (mockUsersByEmail.has(key)) {
          return {
            data: { user: { id: mockUsersByEmail.get(key).id, identities: [] }, session: null },
            error: null,
          };
        }
        const uid = `sb-test-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
        const userObj = {
          id: uid,
          email: key,
          password,
          user_metadata: { full_name: options?.data?.full_name || 'Test User' },
        };
        const token = `mock-jwt-${uid}`;
        mockUsersByEmail.set(key, userObj);
        mockUsersByToken.set(token, userObj);
        return {
          data: {
            user: userObj,
            session: {
              access_token: token,
              refresh_token: `ref-${uid}`,
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            },
          },
          error: null,
        };
      },
      signInWithPassword: async ({ email, password }) => {
        const key = email.toLowerCase();
        const u = mockUsersByEmail.get(key);
        if (!u || u.password !== password) {
          return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
        }
        const token = `mock-jwt-${u.id}`;
        mockUsersByToken.set(token, u);
        return {
          data: {
            user: u,
            session: {
              access_token: token,
              refresh_token: `ref-${u.id}`,
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            },
          },
          error: null,
        };
      },
      getUser: async (token) => {
        const u = mockUsersByToken.get(token);
        if (!u) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user: u }, error: null };
      },
      refreshSession: async ({ refresh_token }) => {
        if (!refresh_token || !String(refresh_token).startsWith('ref-')) {
          return { data: { user: null, session: null }, error: { message: 'Invalid refresh token' } };
        }
        const uid = String(refresh_token).slice(4);
        const u = Array.from(mockUsersByEmail.values()).find((item) => item.id === uid);
        if (!u) return { data: { user: null, session: null }, error: { message: 'Not found' } };
        const freshToken = `mock-refreshed-jwt-${u.id}-${Date.now()}`;
        mockUsersByToken.set(freshToken, u);
        return {
          data: {
            user: u,
            session: {
              access_token: freshToken,
              refresh_token: `ref-${u.id}`,
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            },
          },
          error: null,
        };
      },
      resetPasswordForEmail: async () => ({ data: {}, error: null }),
    },
  };

  const adminClient = {
    auth: {
      admin: {
        updateUserById: async (uid, { password }) => {
          for (const u of mockUsersByEmail.values()) {
            if (u.id === uid) {
              u.password = password;
              return { data: { user: u }, error: null };
            }
          }
          return { data: null, error: { message: 'Not found' } };
        },
        deleteUser: async (uid) => {
          for (const [k, v] of mockUsersByEmail.entries()) {
            if (v.id === uid) mockUsersByEmail.delete(k);
          }
          return { data: {}, error: null };
        },
      },
    },
  };

  return {
    isSupabaseConfigured: () => true,
    isSupabaseAdminConfigured: () => true,
    getSupabaseAnonClient: () => client,
    getSupabaseAdminClient: () => adminClient,
    getSupabaseConfig: () => ({
      url: 'https://mock.supabase.co',
      anonKey: 'mock-anon',
      serviceRoleKey: 'mock-service',
    }),
  };
});

const { default: app } = await import('../src/server.js');

describe('Supabase + MySQL Auth & Role Authorization', () => {
  const rand = Math.floor(100000 + Math.random() * 899999);
  const regularEmail = `sb_user_${rand}@example.com`;
  const adminEmail = `sb_admin_${rand}@example.com`;

  let regularToken = '';
  let adminToken = '';

  afterAll(async () => {
    await prisma.customer.deleteMany({
      where: { email: { in: [regularEmail, adminEmail] } },
    });
    await prisma.user.deleteMany({
      where: { email: { in: [regularEmail, adminEmail] } },
    });
    await prisma.$disconnect();
  });

  it('registers a user in Supabase + MySQL and ignores injected role field', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Priya Patron',
      email: regularEmail,
      phone: `9800${rand}`,
      password: 'Password123',
      confirmPassword: 'Password123',
      role: 'admin', // Malicious escalation attempt must be ignored
    });

    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe('user');
    expect(res.body.data.user.email).toBe(regularEmail);
    expect(res.body.data.user.phone).toBe(`9800${rand}`);
    regularToken = res.body.data.accessToken;

    const dbUser = await prisma.user.findUnique({ where: { email: regularEmail } });
    expect(dbUser).toBeTruthy();
    expect(dbUser.role).toBe('user');
    expect(dbUser.phone).toBe(`9800${rand}`);
  });

  it('returns generic 401 error on wrong password without leaking email existence', async () => {
    const badEmailRes = await request(app).post('/api/auth/login').send({
      email: 'nonexistent_patron_xyz@example.com',
      password: 'WrongPassword1',
    });
    const badPwRes = await request(app).post('/api/auth/login').send({
      email: regularEmail,
      password: 'WrongPassword1',
    });

    expect(badEmailRes.status).toBe(401);
    expect(badPwRes.status).toBe(401);
    expect(badEmailRes.body.message).toBe(badPwRes.body.message);
  });

  it('blocks unauthenticated (401) and regular user (403) from /api/admin/users', async () => {
    const unauthRes = await request(app).get('/api/admin/users');
    expect(unauthRes.status).toBe(401);

    const userForbiddenRes = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${regularToken}`);
    expect(userForbiddenRes.status).toBe(403);
  });

  it('allows valid legacy admin token cookie on /api/admin/dashboard/stats even alongside regular user Bearer token', async () => {
    const adminLoginRes = await request(app).post('/api/admin/auth/login').send({
      email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
      password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
    });
    expect(adminLoginRes.status).toBe(200);
    const legacyCookie = adminLoginRes.headers['set-cookie']?.find((c) => c.startsWith('token='));
    expect(legacyCookie).toBeTruthy();

    const statsRes = await request(app)
      .get('/api/admin/dashboard/stats')
      .set('Authorization', `Bearer ${regularToken}`)
      .set('Cookie', [legacyCookie]);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.success).toBe(true);
  });

  it('loads MySQL admin role on login and grants access to /api/admin/users', async () => {
    const regAdmin = await request(app).post('/api/auth/register').send({
      fullName: 'Boutique Admin',
      email: adminEmail,
      phone: `9700${rand}`,
      password: 'AdminPass123',
      confirmPassword: 'AdminPass123',
    });
    expect(regAdmin.status).toBe(201);

    // Promote manually in MySQL (simulating DBA / SQL promotion)
    await prisma.user.update({
      where: { email: adminEmail },
      data: { role: 'admin' },
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: adminEmail,
      password: 'AdminPass123',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.role).toBe('admin');
    expect(loginRes.body.data.redirectTo).toBe('/admin');
    adminToken = loginRes.body.data.accessToken;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.role).toBe('admin');

    const adminUsersRes = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminUsersRes.status).toBe(200);
    expect(Array.isArray(adminUsersRes.body.data.users)).toBe(true);
    expect(adminUsersRes.body.data.users.some((u) => u.email === regularEmail)).toBe(true);
  });

  it('always returns generic 200 for forgot-password and updates password via reset-password', async () => {
    const forgotRes = await request(app).post('/api/auth/forgot-password').send({
      email: 'unknown_user_test@example.com',
    });
    expect(forgotRes.status).toBe(200);

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      accessToken: regularToken,
      password: 'NewPassword99',
      confirmPassword: 'NewPassword99',
    });
    expect(resetRes.status).toBe(200);

    const reLoginRes = await request(app).post('/api/auth/login').send({
      email: regularEmail,
      password: 'NewPassword99',
    });
    expect(reLoginRes.status).toBe(200);
    expect(reLoginRes.body.data.customer?.email).toBe(regularEmail);

    const setCookies = reLoginRes.headers['set-cookie'] || [];
    const customerCookie = setCookies.find((c) => c.startsWith('customer_token='));
    const refreshCookie = setCookies.find((c) => c.startsWith('mc_refresh_token='));
    expect(customerCookie).toBeTruthy();
    expect(refreshCookie).toBeTruthy();

    // Guest request to /api/auth/session-status returns HTTP 200 with explicit guest state (zero 401 errors)
    const guestStatusRes = await request(app).get('/api/auth/session-status');
    expect(guestStatusRes.status).toBe(200);
    expect(guestStatusRes.body.data.authenticated).toBe(false);
    expect(guestStatusRes.body.data.isGuest).toBe(true);
    expect(guestStatusRes.body.data.authState).toBe('guest');
    expect(guestStatusRes.body.data.user).toBeNull();
    expect(guestStatusRes.body.data.customer).toBeNull();

    // Even if mc_access_token is expired, customer_token keeps My Profile (/api/customer-auth/me) and /api/auth/session-status working
    const profileWithCustomerCookie = await request(app)
      .get('/api/customer-auth/me')
      .set('Cookie', ['mc_access_token=expired.jwt.token', customerCookie]);
    expect(profileWithCustomerCookie.status).toBe(200);
    expect(profileWithCustomerCookie.body.data.customer.email).toBe(regularEmail);

    const statusWithExpiredSbAndRefresh = await request(app)
      .get('/api/auth/session-status')
      .set('Cookie', ['mc_access_token=expired.jwt.token', refreshCookie, customerCookie]);
    expect(statusWithExpiredSbAndRefresh.status).toBe(200);
    expect(statusWithExpiredSbAndRefresh.body.data.authenticated).toBe(true);
    expect(statusWithExpiredSbAndRefresh.body.data.isGuest).toBe(false);
    expect(statusWithExpiredSbAndRefresh.body.data.customer.email).toBe(regularEmail);

    // Expired mc_access_token with valid mc_refresh_token transparently refreshes on /api/auth/me
    const refreshedAuthMe = await request(app)
      .get('/api/auth/me')
      .set('Cookie', ['mc_access_token=expired.jwt.token', refreshCookie]);
    expect(refreshedAuthMe.status).toBe(200);
    expect(refreshedAuthMe.body.data.user.email).toBe(regularEmail);
  });
});
