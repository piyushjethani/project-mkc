import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import prisma from '../src/config/prisma.js';
import { generateToken } from '../src/utils/token.js';
import { createPersistentSession } from '../src/services/persistentSession.service.js';

const { default: app } = await import('../src/server.js');

function extractCookieValue(setCookieHeaders, name) {
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders].filter(Boolean);
  for (const raw of list) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

function findCookieHeader(setCookieHeaders, name) {
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders].filter(Boolean);
  return list.find((raw) => raw.startsWith(`${name}=`)) || '';
}

describe('Lifetime Persistent User Authentication', () => {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  let testUser;
  let testCustomer;
  let adminUser;
  let adminToken;

  beforeAll(async () => {
    testUser = await prisma.user.create({
      data: {
        supabaseUid: `sb_persist_${suffix}`,
        email: `persist_${suffix}@example.com`,
        fullName: 'Persistent Patron',
        phone: `98${String(Date.now()).slice(-8)}`,
        role: 'user',
      },
    });

    testCustomer = await prisma.customer.create({
      data: {
        name: 'Persistent Patron',
        email: testUser.email,
        phone: testUser.phone,
      },
    });

    adminUser = await prisma.admin.create({
      data: {
        email: `admin_persist_${suffix}@example.com`,
        passwordHash: 'not_used_in_jwt_test',
        name: 'Test Admin',
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    });
    adminToken = generateToken({ id: adminUser.id, role: 'SUPER_ADMIN' });
  });

  afterAll(async () => {
    await prisma.$executeRaw`
      DELETE FROM user_sessions WHERE user_id = ${testUser.id} OR customer_id = ${testCustomer.id}
    `.catch(() => {});
    await prisma.customer.delete({ where: { id: testCustomer.id } }).catch(() => {});
    await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {});
    await prisma.admin.delete({ where: { id: adminUser.id } }).catch(() => {});
  });

  it('restores session indefinitely from mc_persist_refresh after access tokens expire or browser restarts', async () => {
    const created = await createPersistentSession({
      userId: testUser.id,
      customerId: testCustomer.id,
    });
    expect(created?.rawRefreshToken).toBeTruthy();

    // Simulate browser reopen: ONLY mc_persist_refresh cookie is sent (no access token, no customer_token)
    const statusRes = await request(app)
      .get('/api/auth/session-status')
      .set('Cookie', [`mc_persist_refresh=${created.rawRefreshToken}`]);

    expect(statusRes.status).toBe(200);
    expect(statusRes.body?.data?.authenticated).toBe(true);
    expect(statusRes.body?.data?.user?.email).toBe(testUser.email);
    expect(statusRes.body?.data?.customer?.id).toBe(testCustomer.id);

    const setCookies = statusRes.headers['set-cookie'] || [];
    const rotatedRefresh = extractCookieValue(setCookies, 'mc_persist_refresh');
    expect(rotatedRefresh).toBeTruthy();
    expect(rotatedRefresh).not.toBe(created.rawRefreshToken);

    const persistHeader = findCookieHeader(setCookies, 'mc_persist_refresh');
    expect(persistHeader).toContain('HttpOnly');
    expect(persistHeader).toContain('Max-Age=34560000'); // 400 days sliding

    // Protected customer endpoint works seamlessly with the rotated persistent cookie alone
    const meRes = await request(app)
      .get('/api/customer-auth/me')
      .set('Cookie', [`mc_persist_refresh=${rotatedRefresh}`]);

    expect(meRes.status).toBe(200);
    expect(meRes.body?.data?.customer?.id).toBe(testCustomer.id);
  });

  it('detects refresh token reuse outside grace window and revokes the entire session family', async () => {
    const created = await createPersistentSession({
      userId: testUser.id,
      customerId: testCustomer.id,
    });

    const firstRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`mc_persist_refresh=${created.rawRefreshToken}`]);

    expect(firstRefresh.status).toBe(200);
    const newerRefresh = extractCookieValue(firstRefresh.headers['set-cookie'], 'mc_persist_refresh');
    expect(newerRefresh).toBeTruthy();

    // Age rotated_at past the 15s concurrent request grace window
    await prisma.$executeRaw`
      UPDATE user_sessions
      SET rotated_at = DATE_SUB(NOW(3), INTERVAL 60 SECOND)
      WHERE id = ${created.id}
    `;

    // Replay the old token -> must be rejected and revoke family
    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`mc_persist_refresh=${created.rawRefreshToken}`]);
    expect(replayRes.status).toBe(401);

    // Even the newer token in the compromised family must now be rejected
    const compromisedRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`mc_persist_refresh=${newerRefresh}`]);
    expect(compromisedRes.status).toBe(401);
  });

  it('terminates session on manual logout and blocks protected APIs afterwards', async () => {
    const created = await createPersistentSession({
      userId: testUser.id,
      customerId: testCustomer.id,
    });

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [`mc_persist_refresh=${created.rawRefreshToken}`]);
    expect(logoutRes.status).toBe(200);

    const protectedRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`mc_persist_refresh=${created.rawRefreshToken}`]);
    expect(protectedRes.status).toBe(401);

    const customerProtectedRes = await request(app)
      .get('/api/customer-auth/me')
      .set('Cookie', [`mc_persist_refresh=${created.rawRefreshToken}`]);
    expect(customerProtectedRes.status).toBe(401);
  });

  it('immediately invalidates persistent sessions when admin revokes sessions or disables user', async () => {
    const created = await createPersistentSession({
      userId: testUser.id,
      customerId: testCustomer.id,
    });

    const revokeRes = await request(app)
      .post(`/api/admin/users/${testUser.id}/revoke-sessions`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body?.data?.revokedCount).toBeGreaterThanOrEqual(1);

    const afterRevoke = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`mc_persist_refresh=${created.rawRefreshToken}`]);
    expect(afterRevoke.status).toBe(401);

    // Create new session, then disable user via admin endpoint
    const created2 = await createPersistentSession({
      userId: testUser.id,
      customerId: testCustomer.id,
    });

    const disableRes = await request(app)
      .patch(`/api/admin/users/${testUser.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isDisabled: true });
    expect(disableRes.status).toBe(200);

    const afterDisable = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`mc_persist_refresh=${created2.rawRefreshToken}`]);
    expect(afterDisable.status).toBe(401);
  });
});
