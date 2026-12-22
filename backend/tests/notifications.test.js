import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('User Notification Bell & Admin Notification System', () => {
  const rand = Math.floor(100000 + Math.random() * 899999);
  let adminCookie = '';
  let custACookie = '';
  let custBCookie = '';
  let custA;
  let custB;
  let category;

  const createdProductIds = [];
  const createdCouponIds = [];
  const createdFestivalIds = [];
  const createdNotificationIds = [];

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/admin/auth/login').send({
      email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
      password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
    });
    expect(adminLogin.status).toBe(200);
    adminCookie = (adminLogin.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const regA = await request(app).post('/api/customer-auth/register').send({
      name: `Notif Patron A ${rand}`,
      phone: `91${rand}11`,
      email: `notif_a_${rand}@example.com`,
      password: 'Password@123',
    });
    expect(regA.status).toBe(201);
    custA = regA.body.data.customer;
    custACookie = (regA.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const regB = await request(app).post('/api/customer-auth/register').send({
      name: `Notif Patron B ${rand}`,
      phone: `91${rand}22`,
      email: `notif_b_${rand}@example.com`,
      password: 'Password@123',
    });
    expect(regB.status).toBe(201);
    custB = regB.body.data.customer;
    custBCookie = (regB.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    category = await prisma.category.findFirst({ where: { isActive: true } });
    expect(category).toBeTruthy();
  });

  afterAll(async () => {
    for (const id of createdNotificationIds) {
      await prisma.notification.delete({ where: { id } }).catch(() => {});
    }
    if (createdProductIds.length > 0) {
      await prisma.notification
        .deleteMany({ where: { relatedProductId: { in: createdProductIds } } })
        .catch(() => {});
      await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } }).catch(() => {});
    }
    if (createdCouponIds.length > 0) {
      await prisma.notification
        .deleteMany({ where: { relatedCouponId: { in: createdCouponIds } } })
        .catch(() => {});
      await prisma.coupon.deleteMany({ where: { id: { in: createdCouponIds } } }).catch(() => {});
    }
    if (createdFestivalIds.length > 0) {
      await prisma.notification
        .deleteMany({ where: { relatedFestivalId: { in: createdFestivalIds } } })
        .catch(() => {});
      await prisma.festival.deleteMany({ where: { id: { in: createdFestivalIds } } }).catch(() => {});
    }
    await prisma.customer.deleteMany({
      where: { id: { in: [custA?.id, custB?.id].filter(Boolean) } },
    }).catch(() => {});
  });

  it('Scenario 12: blocks unauthorized user from accessing or creating admin notifications', async () => {
    const unauthAdminRes = await request(app).post('/api/admin/notifications').send({
      title: 'Unauthorized',
      message: 'Should fail',
    });
    expect(unauthAdminRes.status).toBe(401);

    const custAsAdmin = await request(app)
      .post('/api/admin/notifications')
      .set('Cookie', custACookie)
      .send({
        title: 'Forbidden',
        message: 'Customer cannot publish',
      });
    expect([401, 403]).toContain(custAsAdmin.status);

    const guestNotif = await request(app).get('/api/notifications');
    expect(guestNotif.status).toBe(401);
  });

  it('Scenario 2: saving a DRAFT product does NOT generate a user notification', async () => {
    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name: `Draft Couture Lehenga ${rand}`,
        sku: `MC-DRAFT-${rand}`,
        categoryId: category.id,
        basePrice: 8500,
        status: 'DRAFT',
      });
    expect(prodRes.status).toBe(201);
    const prodId = prodRes.body.data.id;
    createdProductIds.push(prodId);

    const notif = await prisma.notification.findFirst({
      where: { relatedProductId: prodId },
    });
    expect(notif).toBeNull();
  });

  it('Scenario 1 & 10: publishing a product notifies users with /product/:slug and editing it again creates NO duplicate', async () => {
    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name: `Embroidered Festive Anarkali ${rand}`,
        sku: `MC-PUB-${rand}`,
        categoryId: category.id,
        basePrice: 6400,
        status: 'PUBLISHED',
      });
    expect(prodRes.status).toBe(201);
    const product = prodRes.body.data;
    createdProductIds.push(product.id);

    // Edit existing already-published product
    const editRes = await request(app)
      .put(`/api/admin/products/${product.id}`)
      .set('Cookie', adminCookie)
      .send({
        name: `Embroidered Festive Anarkali Updated ${rand}`,
        status: 'PUBLISHED',
      });
    expect(editRes.status).toBe(200);

    // Exactly ONE notification created for that product
    const notifs = await prisma.notification.findMany({
      where: { relatedProductId: product.id },
    });
    expect(notifs.length).toBe(1);
    expect(notifs[0].redirectUrl).toBe(`/product/${product.slug}`);
    expect(notifs[0].ctaLabel).toBe('View Product');

    // Verify User A receives it
    const userARes = await request(app).get('/api/notifications').set('Cookie', custACookie);
    expect(userARes.status).toBe(200);
    const match = userARes.body.data.notifications.find(
      (n) => n.relatedProductId === product.id
    );
    expect(match).toBeTruthy();
    expect(match.redirectUrl).toBe(`/product/${product.slug}`);
  });

  it('Scenario 3 & 4: publishing a festival sale and active coupon triggers Sale & Coupon notifications', async () => {
    const festRes = await request(app)
      .post('/api/admin/festivals')
      .set('Cookie', adminCookie)
      .send({
        name: `Grand Diwali Sale ${rand}`,
        description: 'Special festive discounts on silk couture.',
        isActive: true,
      });
    expect(festRes.status).toBe(201);
    const fest = festRes.body.data;
    createdFestivalIds.push(fest.id);

    const couponRes = await request(app)
      .post('/api/admin/coupons')
      .set('Cookie', adminCookie)
      .send({
        code: `FEST${rand}`,
        description: 'Flat 15% Off Festive Offer',
        discountType: 'PERCENT',
        discountValue: 15,
        isActive: true,
      });
    expect(couponRes.status).toBe(201);
    const coupon = couponRes.body.data;
    createdCouponIds.push(coupon.id);

    const listRes = await request(app).get('/api/notifications').set('Cookie', custACookie);
    expect(listRes.status).toBe(200);
    const items = listRes.body.data.notifications;

    const saleNotif = items.find((n) => n.relatedFestivalId === fest.id);
    expect(saleNotif).toBeTruthy();
    expect(saleNotif.notificationType).toBe('SALE');
    expect(saleNotif.redirectUrl).toBe(`/festival/${fest.slug}`);

    const couponNotif = items.find((n) => n.relatedCouponId === coupon.id);
    expect(couponNotif).toBeTruthy();
    expect(couponNotif.notificationType).toBe('COUPON');
    expect(couponNotif.redirectUrl).toContain(`coupon=FEST${rand}`);
  });

  it('Scenarios 5, 6, 7, 8, 9, 11: independent per-user read/click/mark-all states, persistence across sessions, and expired filtering', async () => {
    // Active custom notification
    const activeCreate = await request(app)
      .post('/api/admin/notifications')
      .set('Cookie', adminCookie)
      .send({
        title: `VIP Preview Invite ${rand}`,
        message: 'Exclusive early access for patrons.',
        notificationType: 'OFFER',
        redirectUrl: '/sale',
        ctaLabel: 'View Offer',
        status: 'PUBLISHED',
      });
    expect(activeCreate.status).toBe(201);
    const activeId = activeCreate.body.data.id;
    createdNotificationIds.push(activeId);

    // Already expired offer (should NOT appear to users)
    const past = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const expiredCreate = await request(app)
      .post('/api/admin/notifications')
      .set('Cookie', adminCookie)
      .send({
        title: `Expired Flash Offer ${rand}`,
        message: 'Ended yesterday.',
        notificationType: 'OFFER',
        redirectUrl: '/sale',
        expiresAt: past,
        status: 'PUBLISHED',
      });
    expect(expiredCreate.status).toBe(201);
    const expiredId = expiredCreate.body.data.id;
    createdNotificationIds.push(expiredId);

    // User A sees active, does NOT see expired
    const resA1 = await request(app).get('/api/notifications').set('Cookie', custACookie);
    expect(resA1.status).toBe(200);
    const foundExpired = resA1.body.data.notifications.find((n) => n.notificationId === expiredId);
    expect(foundExpired).toBeUndefined();

    const userANotif = resA1.body.data.notifications.find((n) => n.notificationId === activeId);
    expect(userANotif).toBeTruthy();
    const initialUnreadA = resA1.body.data.unreadCount;

    // User A clicks & reads
    const clickRes = await request(app)
      .post(`/api/notifications/${userANotif.id}/click`)
      .set('Cookie', custACookie);
    expect(clickRes.status).toBe(200);
    expect(clickRes.body.data.unreadCount).toBe(initialUnreadA - 1);

    // Verify User B still has this notification UNREAD (independent state)
    const resB1 = await request(app).get('/api/notifications').set('Cookie', custBCookie);
    expect(resB1.status).toBe(200);
    const userBNotif = resB1.body.data.notifications.find((n) => n.notificationId === activeId);
    expect(userBNotif).toBeTruthy();
    expect(userBNotif.isRead).toBe(false);

    // User A marks all remaining as read
    const readAllA = await request(app)
      .patch('/api/notifications/read-all')
      .set('Cookie', custACookie);
    expect(readAllA.status).toBe(200);
    expect(readAllA.body.data.unreadCount).toBe(0);

    // User B marks individual notification as read
    const readOneB = await request(app)
      .patch(`/api/notifications/${userBNotif.id}/read`)
      .set('Cookie', custBCookie);
    expect(readOneB.status).toBe(200);

    // User A logs in fresh -> history persists in MySQL
    const loginA = await request(app).post('/api/customer-auth/login').send({
      phone: custA.phone,
      password: 'Password@123',
    });
    expect(loginA.status).toBe(200);
    const freshCookieA = (loginA.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
    const resAAfterRelogin = await request(app)
      .get('/api/notifications')
      .set('Cookie', freshCookieA);
    expect(resAAfterRelogin.status).toBe(200);
    expect(
      resAAfterRelogin.body.data.notifications.some((n) => n.notificationId === activeId)
    ).toBe(true);
    expect(resAAfterRelogin.body.data.unreadCount).toBe(0);

    // Admin analytics reflects click & read counts
    const analyticsRes = await request(app)
      .get('/api/admin/notifications/analytics')
      .set('Cookie', adminCookie);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.totalClicks).toBeGreaterThanOrEqual(1);
    expect(analyticsRes.body.data.totalRead).toBeGreaterThanOrEqual(1);
  });

  it('auto-sets 15-day expiry, supports GET /:id & PATCH /:id/status, customer clear-all isolation, and expired purge', async () => {
    // 1. Create DRAFT notification without explicit expiresAt -> auto-sets ~15 days from now
    const createRes = await request(app)
      .post('/api/admin/notifications')
      .set('Cookie', adminCookie)
      .send({
        title: `Auto 15d Expiry ${rand}`,
        message: 'Testing 15-day expiry and status toggle.',
        notificationType: 'COLLECTION',
        redirectUrl: '/collections',
        status: 'DRAFT',
      });
    expect(createRes.status).toBe(201);
    const created = createRes.body.data;
    createdNotificationIds.push(created.id);
    expect(created.expiresAt).toBeTruthy();
    const diffDays = (new Date(created.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
    expect(diffDays).toBeGreaterThan(14.8);
    expect(diffDays).toBeLessThan(15.2);

    // 2. GET /api/admin/notifications/:id
    const detailRes = await request(app)
      .get(`/api/admin/notifications/${created.id}`)
      .set('Cookie', adminCookie);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.id).toBe(created.id);
    expect(detailRes.body.data.effectiveStatus).toBe('UNPUBLISHED');

    // 3. PATCH /api/admin/notifications/:id/status -> PUBLISH
    const pubRes = await request(app)
      .patch(`/api/admin/notifications/${created.id}/status`)
      .set('Cookie', adminCookie)
      .send({ status: 'PUBLISHED' });
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.notification.status).toBe('PUBLISHED');

    // Both Customer A & B see it
    const aBefore = await request(app).get('/api/notifications').set('Cookie', custACookie);
    const bBefore = await request(app).get('/api/notifications').set('Cookie', custBCookie);
    expect(aBefore.body.data.notifications.some((n) => n.notificationId === created.id)).toBe(true);
    expect(bBefore.body.data.notifications.some((n) => n.notificationId === created.id)).toBe(true);

    // 4. Customer A calls DELETE /api/notifications/clear-all -> clears A only, B keeps it
    const clearA = await request(app)
      .delete('/api/notifications/clear-all')
      .set('Cookie', custACookie);
    expect(clearA.status).toBe(200);
    expect(clearA.body.data.unreadCount).toBe(0);

    const aAfter = await request(app).get('/api/notifications').set('Cookie', custACookie);
    const bAfter = await request(app).get('/api/notifications').set('Cookie', custBCookie);
    expect(aAfter.body.data.notifications.length).toBe(0);
    expect(bAfter.body.data.notifications.some((n) => n.notificationId === created.id)).toBe(true);

    // 5. PATCH /api/admin/notifications/:id/status -> UNPUBLISHED hides it from Customer B too
    const unpubRes = await request(app)
      .patch(`/api/admin/notifications/${created.id}/status`)
      .set('Cookie', adminCookie)
      .send({ status: 'UNPUBLISHED' });
    expect(unpubRes.status).toBe(200);
    const bAfterUnpub = await request(app).get('/api/notifications').set('Cookie', custBCookie);
    expect(bAfterUnpub.body.data.notifications.some((n) => n.notificationId === created.id)).toBe(false);

    // 6. Expired notification purge deletes expired rows only & preserves active ones
    const { purgeExpiredNotifications } = await import('../src/services/notification.service.js');
    const expiredPast = new Date(Date.now() - 16 * 24 * 60 * 60 * 1000);
    const expRow = await prisma.notification.create({
      data: {
        title: `To Purge ${rand}`,
        message: 'Expired 16 days ago',
        notificationType: 'CUSTOM',
        status: 'PUBLISHED',
        expiresAt: expiredPast,
      },
    });
    const purgedCount = await purgeExpiredNotifications();
    expect(purgedCount).toBeGreaterThanOrEqual(1);
    const stillExists = await prisma.notification.findUnique({ where: { id: expRow.id } });
    expect(stillExists).toBeNull();
    const activeStillExists = await prisma.notification.findUnique({ where: { id: created.id } });
    expect(activeStillExists).toBeTruthy();
  });
});
