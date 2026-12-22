import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import prisma from '../src/config/prisma.js';
import { generateToken } from '../src/utils/token.js';

const { sendMarketingEmailMock } = vi.hoisted(() => ({
  sendMarketingEmailMock: vi.fn(),
}));

vi.mock('../src/services/marketingEmail.service.js', () => ({
  sendMarketingEmail: sendMarketingEmailMock,
  getEmailProviderInfo: () => ({
    provider: 'RESEND',
    configured: true,
    hasSmtpFallback: true,
    fromAddress: 'onboarding@resend.dev',
  }),
}));

const { default: app } = await import('../src/server.js');
const {
  evaluateLowStockForVariants,
  retryFailedLowStockEmails,
  LOW_STOCK_EMAIL_SUBJECT,
} = await import('../src/services/lowStockAlert.service.js');

const waitForEmailAsync = () => new Promise((resolve) => setTimeout(resolve, 120));

describe('Automated Low Stock Alert & Notification System', () => {
  let category;
  let colorBlack;
  let colorWhite;
  let sizeM;
  let sizeL;
  let product;
  let variantBlackL;
  let variantWhiteL;
  let adminRecord;
  let adminToken;

  const uniqueSuffix = Date.now();

  beforeAll(async () => {
    adminRecord = await prisma.admin.create({
      data: {
        email: `lowstock-admin-${uniqueSuffix}@muskancollection.test`,
        passwordHash: 'test-hash-not-used',
        name: 'Low Stock Test Admin',
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    });
    adminToken = generateToken({
      id: adminRecord.id,
      email: adminRecord.email,
      role: 'SUPER_ADMIN',
    });

    category = await prisma.category.create({
      data: {
        name: `Test Kurtas ${uniqueSuffix}`,
        slug: `test-kurtas-${uniqueSuffix}`,
      },
    });
    colorBlack = await prisma.color.create({
      data: { name: `Black-${uniqueSuffix}`, hex: '#111111' },
    });
    colorWhite = await prisma.color.create({
      data: { name: `White-${uniqueSuffix}`, hex: '#FFFFFF' },
    });
    sizeM = await prisma.size.create({
      data: { name: `M-${uniqueSuffix}`, displayOrder: 1 },
    });
    sizeL = await prisma.size.create({
      data: { name: `L-${uniqueSuffix}`, displayOrder: 2 },
    });

    product = await prisma.product.create({
      data: {
        name: `Royal Embroidered Kurta ${uniqueSuffix}`,
        slug: `royal-kurta-${uniqueSuffix}`,
        sku: `MC-KURTA-${uniqueSuffix}`,
        description: 'Test product for low stock monitoring',
        basePrice: 2999,
        categoryId: category.id,
        status: 'PUBLISHED',
      },
    });

    variantBlackL = await prisma.productVariant.create({
      data: {
        productId: product.id,
        colorId: colorBlack.id,
        sizeId: sizeL.id,
        sku: `MC-BLK-L-${uniqueSuffix}`,
        stock: 10,
      },
    });

    variantWhiteL = await prisma.productVariant.create({
      data: {
        productId: product.id,
        colorId: colorWhite.id,
        sizeId: sizeL.id,
        sku: `MC-WHT-L-${uniqueSuffix}`,
        stock: 5,
      },
    });
  });

  beforeEach(() => {
    sendMarketingEmailMock.mockReset();
    sendMarketingEmailMock.mockResolvedValue({ provider: 'RESEND', messageId: 'msg_test_1' });
  });

  afterAll(async () => {
    if (product?.id) {
      await prisma.adminLowStockNotification.deleteMany({ where: { productId: product.id } });
      await prisma.productVariant.deleteMany({ where: { productId: product.id } });
      await prisma.product.delete({ where: { id: product.id } }).catch(() => {});
    }
    if (category?.id) await prisma.category.delete({ where: { id: category.id } }).catch(() => {});
    if (colorBlack?.id) await prisma.color.delete({ where: { id: colorBlack.id } }).catch(() => {});
    if (colorWhite?.id) await prisma.color.delete({ where: { id: colorWhite.id } }).catch(() => {});
    if (sizeM?.id) await prisma.size.delete({ where: { id: sizeM.id } }).catch(() => {});
    if (sizeL?.id) await prisma.size.delete({ where: { id: sizeL.id } }).catch(() => {});
    if (adminRecord?.id) await prisma.admin.delete({ where: { id: adminRecord.id } }).catch(() => {});
    await prisma.$disconnect();
  });

  it('follows the exact stock transition lifecycle (10->5->2->1->0->1->10->1) without duplicate emails', async () => {
    // 10 -> 5: No alert
    await prisma.productVariant.update({ where: { id: variantBlackL.id }, data: { stock: 5 } });
    await evaluateLowStockForVariants([variantBlackL.id]);
    await waitForEmailAsync();
    expect(sendMarketingEmailMock).toHaveBeenCalledTimes(0);

    // 5 -> 2: No alert
    await prisma.productVariant.update({ where: { id: variantBlackL.id }, data: { stock: 2 } });
    await evaluateLowStockForVariants([variantBlackL.id]);
    await waitForEmailAsync();
    expect(sendMarketingEmailMock).toHaveBeenCalledTimes(0);

    // 2 -> 1: Triggers 1 notification + 1 email
    await prisma.productVariant.update({ where: { id: variantBlackL.id }, data: { stock: 1 } });
    const trig1 = await evaluateLowStockForVariants([variantBlackL.id]);
    await waitForEmailAsync();
    expect(trig1[0].action).toBe('triggered');
    expect(sendMarketingEmailMock.mock.calls.length).toBeGreaterThanOrEqual(1);
    const firstEmailArgs = sendMarketingEmailMock.mock.calls[0][0];
    expect(firstEmailArgs.subject).toBe(LOW_STOCK_EMAIL_SUBJECT);
    expect(firstEmailArgs.html).toContain('MANAGE PRODUCT INVENTORY');
    expect(firstEmailArgs.html).toContain(variantBlackL.sku);

    const emailCallsAfterFirstAlert = sendMarketingEmailMock.mock.calls.length;

    // 1 -> 0: No duplicate notification or email
    await prisma.productVariant.update({ where: { id: variantBlackL.id }, data: { stock: 0 } });
    const resZero = await evaluateLowStockForVariants([variantBlackL.id]);
    await waitForEmailAsync();
    expect(resZero[0].action).toBe('already_alerted');
    expect(sendMarketingEmailMock).toHaveBeenCalledTimes(emailCallsAfterFirstAlert);

    // 0 -> 1: No duplicate notification or email
    await prisma.productVariant.update({ where: { id: variantBlackL.id }, data: { stock: 1 } });
    const resOneAgain = await evaluateLowStockForVariants([variantBlackL.id]);
    await waitForEmailAsync();
    expect(resOneAgain[0].action).toBe('already_alerted');
    expect(sendMarketingEmailMock).toHaveBeenCalledTimes(emailCallsAfterFirstAlert);

    // 1 -> 10: Resets alert state
    await prisma.productVariant.update({ where: { id: variantBlackL.id }, data: { stock: 10 } });
    const resReset = await evaluateLowStockForVariants([variantBlackL.id]);
    await waitForEmailAsync();
    expect(resReset[0].action).toBe('reset_or_ok');
    const afterResetVariant = await prisma.productVariant.findUnique({ where: { id: variantBlackL.id } });
    expect(afterResetVariant.lowStockAlertActive).toBe(false);

    // 10 -> 1 again: Generates NEW notification + NEW email
    await prisma.productVariant.update({ where: { id: variantBlackL.id }, data: { stock: 1 } });
    const trig2 = await evaluateLowStockForVariants([variantBlackL.id]);
    await waitForEmailAsync();
    expect(trig2[0].action).toBe('triggered');
    expect(sendMarketingEmailMock.mock.calls.length).toBeGreaterThan(emailCallsAfterFirstAlert);

    const totalNotifs = await prisma.adminLowStockNotification.count({
      where: { variantId: variantBlackL.id },
    });
    expect(totalNotifs).toBe(2);
  });

  it('tracks different variants independently and prevents concurrent duplicate alerts', async () => {
    // Drop White / L to 0 concurrently from two invocations
    await prisma.productVariant.update({ where: { id: variantWhiteL.id }, data: { stock: 0 } });
    const [r1, r2] = await Promise.all([
      evaluateLowStockForVariants([variantWhiteL.id]),
      evaluateLowStockForVariants([variantWhiteL.id]),
    ]);
    await waitForEmailAsync();

    const triggeredCount = [r1[0].action, r2[0].action].filter((a) => a === 'triggered').length;
    expect(triggeredCount).toBe(1);

    const whiteNotifs = await prisma.adminLowStockNotification.findMany({
      where: { variantId: variantWhiteL.id },
    });
    expect(whiteNotifs).toHaveLength(1);
    expect(whiteNotifs[0].sku).toBe(variantWhiteL.sku);
  });

  it('exposes admin notification APIs for listing, unread count, mark-as-read, and mark-all-read', async () => {
    const listRes = await request(app)
      .get('/api/admin/notifications/low-stock')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    const items = listRes.body.data.items;
    expect(items.length).toBeGreaterThanOrEqual(3);
    expect(listRes.body.data.unreadCount).toBeGreaterThanOrEqual(3);

    const firstId = items[0].id;
    const readOneRes = await request(app)
      .patch(`/api/admin/notifications/low-stock/${firstId}/read`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(readOneRes.status).toBe(200);
    expect(readOneRes.body.data.notification.isRead).toBe(true);

    const readAllRes = await request(app)
      .patch('/api/admin/notifications/low-stock/read-all')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(readAllRes.status).toBe(200);
    expect(readAllRes.body.data.unreadCount).toBe(0);

    const unreadRes = await request(app)
      .get('/api/admin/notifications/low-stock/unread-count')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(unreadRes.status).toBe(200);
    expect(unreadRes.body.data.unreadCount).toBe(0);
  });

  it('handles email delivery failure gracefully and supports retry without duplicates', async () => {
    // Reset variantWhiteL to 10 then drop to 1 with failing email
    await prisma.productVariant.update({ where: { id: variantWhiteL.id }, data: { stock: 10 } });
    await evaluateLowStockForVariants([variantWhiteL.id]);

    sendMarketingEmailMock.mockRejectedValue(new Error('SMTP timeout'));
    await prisma.productVariant.update({ where: { id: variantWhiteL.id }, data: { stock: 1 } });
    const res = await evaluateLowStockForVariants([variantWhiteL.id]);
    await waitForEmailAsync();

    expect(res[0].action).toBe('triggered');
    const failedRow = await prisma.adminLowStockNotification.findUnique({
      where: { id: res[0].notificationId },
    });
    expect(failedRow.emailStatus).toBe('FAILED');
    expect(failedRow.emailError).toContain('SMTP timeout');

    // Now email recovers and retry succeeds once
    sendMarketingEmailMock.mockResolvedValue({ provider: 'RESEND', messageId: 'msg_recovered' });
    const retryRes = await retryFailedLowStockEmails();
    expect(retryRes.some((r) => r.id === failedRow.id && r.sent === true)).toBe(true);

    const sentRow = await prisma.adminLowStockNotification.findUnique({
      where: { id: failedRow.id },
    });
    expect(sentRow.emailStatus).toBe('SENT');
  });

  it('triggers low-stock alert automatically via PATCH /api/admin/inventory/:variantId', async () => {
    // Reset to 6 first
    const resetRes = await request(app)
      .patch(`/api/admin/inventory/${variantWhiteL.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ stock: 6 });
    expect(resetRes.status).toBe(200);

    // Drop to 1 via admin inventory endpoint
    const dropRes = await request(app)
      .patch(`/api/admin/inventory/${variantWhiteL.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ stock: 1 });
    expect(dropRes.status).toBe(200);
    await waitForEmailAsync();

    expect(sendMarketingEmailMock).toHaveBeenCalled();
    const latestNotif = await prisma.adminLowStockNotification.findFirst({
      where: { variantId: variantWhiteL.id },
      orderBy: { createdAt: 'desc' },
    });
    expect(latestNotif).toBeTruthy();
    expect(latestNotif.stockQuantity).toBe(1);
    expect(latestNotif.isRead).toBe(false);
  });
});
