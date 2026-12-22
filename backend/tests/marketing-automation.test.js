import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';

const { sendMailMock } = vi.hoisted(() => ({
  sendMailMock: vi.fn(),
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({
      sendMail: sendMailMock,
    })),
  },
}));

import app from '../src/server.js';
import prisma from '../src/config/prisma.js';
import {
  ensureCustomerUnsubscribeToken,
  getMarketingSettings,
  processDueMarketingDeliveries,
  updateMarketingSettings,
} from '../src/services/marketing.service.js';
import { sendOrderEmails } from '../src/services/email.service.js';

describe('Customer Notification & Marketing Automation System (14 Scenarios)', () => {
  const rand = Math.floor(100000 + Math.random() * 899999);
  let adminCookie = '';
  let custConsented;
  let custConsentedCookie = '';
  let custUnsubscribed;
  let category;

  const createdProductIds = [];
  const createdCampaignIds = [];
  const prevEnv = {
    EMAIL_USER: process.env.EMAIL_USER,
    EMAIL_PASSWORD: process.env.EMAIL_PASSWORD,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
    WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET,
    ALLOW_INSECURE_WEBHOOKS: process.env.ALLOW_INSECURE_WEBHOOKS,
  };
  let originalSettings;

  beforeAll(async () => {
    originalSettings = await getMarketingSettings();

    process.env.EMAIL_USER = 'noreply@muskancollection.com';
    process.env.EMAIL_PASSWORD = 'mock-smtp-password';
    delete process.env.RESEND_API_KEY;
    process.env.WHATSAPP_ACCESS_TOKEN = 'mock-wa-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1234567890';
    delete process.env.WHATSAPP_APP_SECRET;
    process.env.ALLOW_INSECURE_WEBHOOKS = 'true';

    const adminLogin = await request(app).post('/api/admin/auth/login').send({
      email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
      password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
    });
    expect(adminLogin.status).toBe(200);
    adminCookie = (adminLogin.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    // Customer 1: Consented to BOTH Email & WhatsApp
    const reg1 = await request(app).post('/api/customer-auth/register').send({
      name: `Marketing Consented ${rand}`,
      phone: `98${rand}01`,
      email: `mkt_yes_${rand}@example.com`,
      password: 'Password@123',
    });
    expect(reg1.status).toBe(201);
    custConsented = reg1.body.data.customer;
    custConsentedCookie = (reg1.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const prefRes = await request(app)
      .patch('/api/customer-account/settings')
      .set('Cookie', custConsentedCookie)
      .send({
        whatsappNumber: `98${rand}01`,
        notifyEmailNewProduct: true,
        notifyEmailNewOffer: true,
        notifyEmailPromo: true,
        notifyWhatsappNewProduct: true,
        notifyWhatsappNewOffer: true,
        notifyWhatsappPromo: true,
      });
    expect(prefRes.status).toBe(200);

    // Customer 2: Explicitly unsubscribed / no consent
    const reg2 = await request(app).post('/api/customer-auth/register').send({
      name: `Marketing OptOut ${rand}`,
      phone: `98${rand}02`,
      email: `mkt_no_${rand}@example.com`,
      password: 'Password@123',
    });
    expect(reg2.status).toBe(201);
    custUnsubscribed = reg2.body.data.customer;

    category = await prisma.category.findFirst({ where: { isActive: true } });
    expect(category).toBeTruthy();

    await prisma.notificationTemplate.updateMany({
      where: { channel: 'WHATSAPP' },
      data: { isApproved: true },
    });
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    sendMailMock.mockReset();
    sendMailMock.mockResolvedValue({ messageId: `<smtp-${Date.now()}@test>`, accepted: ['ok'] });
  });

  afterAll(async () => {
    Object.assign(process.env, prevEnv);
    if (originalSettings) {
      await updateMarketingSettings({
        masterAutoEnabled: originalSettings.masterAutoEnabled,
        newProductEmailEnabled: originalSettings.newProductEmailEnabled,
        newProductWhatsappEnabled: originalSettings.newProductWhatsappEnabled,
        newOfferEmailEnabled: originalSettings.newOfferEmailEnabled,
        newOfferWhatsappEnabled: originalSettings.newOfferWhatsappEnabled,
        saleEmailEnabled: originalSettings.saleEmailEnabled,
        saleWhatsappEnabled: originalSettings.saleWhatsappEnabled,
      }).catch(() => {});
    }
    if (createdCampaignIds.length > 0) {
      await prisma.marketingCampaign
        .deleteMany({ where: { id: { in: createdCampaignIds } } })
        .catch(() => {});
    }
    if (createdProductIds.length > 0) {
      await prisma.marketingCampaign
        .deleteMany({ where: { relatedProductId: { in: createdProductIds } } })
        .catch(() => {});
      await prisma.notification
        .deleteMany({ where: { relatedProductId: { in: createdProductIds } } })
        .catch(() => {});
      await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } }).catch(() => {});
    }
    await prisma.customer
      .deleteMany({
        where: { id: { in: [custConsented?.id, custUnsubscribed?.id].filter(Boolean) } },
      })
      .catch(() => {});
  });

  it('Cases 1, 2, 7 & 12: Master ON + individual Email & WhatsApp ON sends both, prevents duplicate edit alerts, and persists settings', async () => {
    const waFetchMock = vi.spyOn(global, 'fetch').mockImplementation(async (url) => {
      if (String(url).includes('graph.facebook.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ messages: [{ id: `wamid.${rand}` }] }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });

    const putRes = await request(app)
      .put('/api/admin/marketing/settings')
      .set('Cookie', adminCookie)
      .send({
        masterAutoEnabled: true,
        newProductEmailEnabled: true,
        newProductWhatsappEnabled: true,
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.settings.masterAutoEnabled).toBe(true);
    expect(putRes.body.data.settings.newProductWhatsappEnabled).toBe(true);

    // Case 12: Reload persists settings
    const reloadRes = await request(app)
      .get('/api/admin/marketing/settings')
      .set('Cookie', adminCookie);
    expect(reloadRes.status).toBe(200);
    expect(reloadRes.body.data.settings.masterAutoEnabled).toBe(true);
    expect(reloadRes.body.data.settings.newProductWhatsappEnabled).toBe(true);

    // Publish product -> creates AUTO_PRODUCT campaign and sends both Email & WhatsApp to consented patron only
    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name: `Zari Silk Lehenga ${rand}`,
        sku: `MC-MKT-${rand}`,
        categoryId: category.id,
        basePrice: 12000,
        status: 'PUBLISHED',
      });
    expect(prodRes.status).toBe(201);
    const prodId = prodRes.body.data.id;
    createdProductIds.push(prodId);

    // Allow background setImmediate worker to complete and run worker explicitly
    for (let i = 0; i < 15; i += 1) {
      await processDueMarketingDeliveries();
      const pending = await prisma.marketingCampaignRecipient.count({
        where: { campaign: { relatedProductId: prodId }, status: { in: ['PENDING', 'PROCESSING'] } },
      });
      if (pending === 0) break;
      await new Promise((r) => setTimeout(r, 50));
    }

    const campaigns = await prisma.marketingCampaign.findMany({
      where: { relatedProductId: prodId },
      include: { recipients: true },
    });
    expect(campaigns.length).toBe(1);
    createdCampaignIds.push(campaigns[0].id);

    const recForConsented = campaigns[0].recipients.filter(
      (r) => r.customerId === custConsented.id
    );
    expect(recForConsented.some((r) => r.channel === 'EMAIL' && r.status === 'SENT')).toBe(true);
    expect(recForConsented.find((r) => r.channel === 'WHATSAPP')).toMatchObject({ status: 'SENT' });
    expect(
      campaigns[0].recipients.some((r) => r.customerId === custUnsubscribed.id)
    ).toBe(false);
    expect(waFetchMock).toHaveBeenCalled();
    expect(sendMailMock).toHaveBeenCalled();

    // Case 7: Edit existing already-published product -> NO duplicate campaign
    const editRes = await request(app)
      .put(`/api/admin/products/${prodId}`)
      .set('Cookie', adminCookie)
      .send({ name: `Zari Silk Lehenga Edited ${rand}`, status: 'PUBLISHED' });
    expect(editRes.status).toBe(200);

    const afterEditCount = await prisma.marketingCampaign.count({
      where: { relatedProductId: prodId },
    });
    expect(afterEditCount).toBe(1);
  });

  it('Cases 3, 4, 6 & 14: Master OFF stops automatic triggers without resetting individual settings, preserves manual & transactional emails', async () => {
    // Turn Master OFF while keeping individual settings ON
    const offRes = await request(app)
      .put('/api/admin/marketing/settings')
      .set('Cookie', adminCookie)
      .send({ masterAutoEnabled: false });
    expect(offRes.status).toBe(200);
    expect(offRes.body.data.settings.masterAutoEnabled).toBe(false);
    // Individual toggles preserved
    expect(offRes.body.data.settings.newProductEmailEnabled).toBe(true);
    expect(offRes.body.data.settings.newProductWhatsappEnabled).toBe(true);

    // Case 4: Publish new product while Master OFF -> NO automatic campaign
    const prodRes = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name: `Master Off Saree ${rand}`,
        sku: `MC-OFF-${rand}`,
        categoryId: category.id,
        basePrice: 5000,
        status: 'PUBLISHED',
      });
    expect(prodRes.status).toBe(201);
    createdProductIds.push(prodRes.body.data.id);

    const autoCamp = await prisma.marketingCampaign.findFirst({
      where: { relatedProductId: prodRes.body.data.id },
    });
    expect(autoCamp).toBeNull();
    expect(sendMailMock).not.toHaveBeenCalled();

    // Case 14: Transactional order confirmation continues regardless of Master OFF
    await sendOrderEmails({
      order: {
        orderNumber: `MC-TX-${rand}`,
        paymentStatus: 'PAID',
        customerName: custConsented.name,
        customerEmail: custConsented.email,
        customerPhone: custConsented.phone,
        subtotal: 5000,
        discountAmount: 0,
        deliveryCharge: 0,
        total: 5000,
        shippingAddress: 'Azad Chowk',
        city: 'Bhilwara',
        state: 'Rajasthan',
        pincode: '311001',
      },
      items: [{ productName: 'Silk Saree', quantity: 1, subtotal: 5000 }],
    });
    expect(sendMailMock).toHaveBeenCalledTimes(2); // customer + admin order alert

    // Case 6: Re-enable Master -> saved individual settings remain intact
    const onRes = await request(app)
      .put('/api/admin/marketing/settings')
      .set('Cookie', adminCookie)
      .send({ masterAutoEnabled: true });
    expect(onRes.status).toBe(200);
    expect(onRes.body.data.settings.newProductEmailEnabled).toBe(true);
    expect(onRes.body.data.settings.newProductWhatsappEnabled).toBe(true);

    // Turning Master back ON did NOT resend the skipped Master-OFF product campaign
    const stillNull = await prisma.marketingCampaign.findFirst({
      where: { relatedProductId: prodRes.body.data.id },
    });
    expect(stillNull).toBeNull();
  });

  it('Case 5: Manual campaigns still send when Master is OFF (requiring checklist confirmation & respecting consent)', async () => {
    await request(app)
      .put('/api/admin/marketing/settings')
      .set('Cookie', adminCookie)
      .send({ masterAutoEnabled: false });

    // Without checklist confirmation -> rejected 400
    const noCheckRes = await request(app)
      .post('/api/admin/marketing/campaigns')
      .set('Cookie', adminCookie)
      .send({
        campaignName: `Unconfirmed Manual ${rand}`,
        title: 'VIP Trunk Show',
        message: 'Join us this weekend.',
        channel: 'EMAIL',
        audienceType: 'SELECTED_CUSTOMERS',
        targetCustomerIds: [custConsented.id, custUnsubscribed.id],
        action: 'SEND_NOW',
        checklistConfirmed: false,
      });
    expect(noCheckRes.status).toBe(400);

    // With checklist confirmation -> sends to consented customer only
    const sendRes = await request(app)
      .post('/api/admin/marketing/campaigns')
      .set('Cookie', adminCookie)
      .send({
        campaignName: `Confirmed Manual ${rand}`,
        title: 'VIP Trunk Show',
        message: 'Exclusive preview for loyal patrons.',
        channel: 'EMAIL',
        audienceType: 'SELECTED_CUSTOMERS',
        targetCustomerIds: [custConsented.id, custUnsubscribed.id],
        action: 'SEND_NOW',
        checklistConfirmed: true,
      });
    expect(sendRes.status).toBe(201);
    const campId = sendRes.body.data.campaign.id;
    createdCampaignIds.push(campId);
    expect(sendRes.body.data.audienceSummary.eligibleEmailCount).toBe(1);
    expect(sendRes.body.data.audienceSummary.excluded.length).toBeGreaterThanOrEqual(1);
    expect(sendMailMock).toHaveBeenCalledTimes(1);
  });

  it('Cases 8, 9, 10, 11 & 13: Unsubscribe, WhatsApp STOP webhook, concurrency guard, retry on provider failure, and Master OFF pausing queued auto jobs', async () => {
    // Turn Master ON first
    await updateMarketingSettings({ masterAutoEnabled: true });

    // Case 13: Create a queued AUTO_PRODUCT campaign with a PENDING recipient, then turn Master OFF before worker processes it
    const pausedCamp = await prisma.marketingCampaign.create({
      data: {
        campaignName: `Queued Auto Paused ${rand}`,
        title: 'Queued Auto Item',
        message: 'Should pause when master turns OFF.',
        triggerSource: 'AUTO_PRODUCT',
        notificationType: 'NEW_PRODUCT',
        channel: 'EMAIL',
        status: 'QUEUED',
        totalRecipients: 1,
        pendingCount: 1,
        recipients: {
          create: {
            customerId: custConsented.id,
            channel: 'EMAIL',
            destination: custConsented.email,
            status: 'PENDING',
            nextRetryAt: new Date(),
          },
        },
      },
    });
    createdCampaignIds.push(pausedCamp.id);

    await updateMarketingSettings({ masterAutoEnabled: false });
    await processDueMarketingDeliveries();

    const pausedRec = await prisma.marketingCampaignRecipient.findFirst({
      where: { campaignId: pausedCamp.id },
    });
    expect(pausedRec.status).toBe('PAUSED_BY_MASTER');
    expect(sendMailMock).not.toHaveBeenCalled();

    // Case 10 & 11: Concurrency safety + Retry on provider failure on Manual campaign
    sendMailMock.mockRejectedValueOnce(new Error('Transient SMTP 421 error'));
    const manualCamp = await prisma.marketingCampaign.create({
      data: {
        campaignName: `Retry & Concurrency ${rand}`,
        title: 'Retry Test',
        message: 'Checking concurrent worker claim and retry backoff.',
        triggerSource: 'MANUAL',
        notificationType: 'CUSTOM_ANNOUNCEMENT',
        channel: 'EMAIL',
        status: 'QUEUED',
        checklistConfirmed: true,
        totalRecipients: 1,
        pendingCount: 1,
        recipients: {
          create: {
            customerId: custConsented.id,
            channel: 'EMAIL',
            destination: custConsented.email,
            status: 'PENDING',
            nextRetryAt: new Date(),
          },
        },
      },
    });
    createdCampaignIds.push(manualCamp.id);

    // Run two workers concurrently -> atomic claim ensures sendMailMock is called AT MOST ONCE!
    await Promise.all([processDueMarketingDeliveries(), processDueMarketingDeliveries()]);
    expect(sendMailMock).toHaveBeenCalledTimes(1);

    const recAfterFail = await prisma.marketingCampaignRecipient.findFirst({
      where: { campaignId: manualCamp.id },
    });
    expect(recAfterFail.status).toBe('PENDING'); // Scheduled for retry
    expect(recAfterFail.attempts).toBe(1);
    expect(recAfterFail.errorMessage).toContain('Transient SMTP');

    // Simulate retry due now & succeed
    await prisma.marketingCampaignRecipient.update({
      where: { id: recAfterFail.id },
      data: { nextRetryAt: new Date(Date.now() - 1000) },
    });
    sendMailMock.mockResolvedValueOnce({ messageId: `<retry-ok-${rand}@test>`, accepted: ['ok'] });
    await processDueMarketingDeliveries();

    const recAfterRetryOk = await prisma.marketingCampaignRecipient.findFirst({
      where: { campaignId: manualCamp.id },
    });
    expect(recAfterRetryOk.status).toBe('SENT');
    expect(recAfterRetryOk.attempts).toBe(2);

    // Case 8: Email one-click unsubscribe revokes promo consent cleanly
    const token = await ensureCustomerUnsubscribeToken(custConsented.id);
    const unsubRes = await request(app)
      .post('/api/marketing/unsubscribe')
      .send({ token });
    expect(unsubRes.status).toBe(200);

    const afterUnsub = await prisma.customer.findUnique({
      where: { id: custConsented.id },
    });
    expect(afterUnsub.emailUnsubscribedAt).toBeTruthy();
    expect(afterUnsub.notifyEmailPromo).toBe(false);
    expect(afterUnsub.notifyEmailOrders).toBe(true); // Transactional intact!

    // Case 9: WhatsApp STOP webhook sets whatsappOptOutAt immediately
    const waStopRes = await request(app)
      .post('/api/webhooks/whatsapp')
      .send({
        entry: [
          {
            changes: [
              {
                value: {
                  messages: [
                    {
                      from: `9198${rand}01`,
                      text: { body: 'STOP' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
    expect(waStopRes.status).toBe(200);

    const afterStop = await prisma.customer.findUnique({
      where: { id: custConsented.id },
    });
    expect(afterStop.whatsappOptOutAt).toBeTruthy();
    expect(afterStop.notifyWhatsappPromo).toBe(false);
  });

  it('Case 10: Registration explicit opt-in, profile channel toggle, full opt-out, and admin analytics breakdown', async () => {
    const regOptIn = await request(app).post('/api/customer-auth/register').send({
      name: `Explicit OptIn ${rand}`,
      phone: `98${rand}09`,
      email: `explicit_optin_${rand}@example.com`,
      password: 'Password@123',
      emailMarketingConsent: true,
      whatsappMarketingConsent: true,
    });
    expect(regOptIn.status).toBe(201);
    const newCust = regOptIn.body.data.customer;
    const newCustCookie = (regOptIn.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const dbCust = await prisma.customer.findUnique({ where: { id: newCust.id } });
    expect(dbCust.notifyEmailNewProduct).toBe(true);
    expect(dbCust.notifyWhatsappNewProduct).toBe(true);
    expect(dbCust.emailConsentAt).toBeTruthy();
    expect(dbCust.whatsappConsentAt).toBeTruthy();
    expect(dbCust.consentSource).toBe('REGISTRATION');

    // Disable WhatsApp only, keep Email ON
    const waOff = await request(app)
      .patch('/api/customer-account/settings')
      .set('Cookie', newCustCookie)
      .send({
        notifyWhatsappNewProduct: false,
        notifyWhatsappNewOffer: false,
        notifyWhatsappPromo: false,
      });
    expect(waOff.status).toBe(200);
    expect(waOff.body.data.customer.notifyEmailNewProduct).toBe(true);
    expect(waOff.body.data.customer.notifyWhatsappNewProduct).toBe(false);

    // Check audience preview for BOTH channels on this customer: only Email is eligible
    const previewRes = await request(app)
      .post('/api/admin/marketing/campaigns/preview-audience')
      .set('Cookie', adminCookie)
      .send({
        audienceType: 'SELECTED_CUSTOMERS',
        targetCustomerIds: [newCust.id],
        channel: 'BOTH',
        notificationType: 'NEW_PRODUCT',
      });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.eligibleEmailCount).toBe(1);
    expect(previewRes.body.data.eligibleWhatsappCount).toBe(0);

    // Opt out of Email too -> 0 eligible
    await request(app)
      .patch('/api/customer-account/settings')
      .set('Cookie', newCustCookie)
      .send({
        notifyEmailNewProduct: false,
        notifyEmailNewOffer: false,
        notifyEmailPromo: false,
      });

    const previewAfter = await request(app)
      .post('/api/admin/marketing/campaigns/preview-audience')
      .set('Cookie', adminCookie)
      .send({
        audienceType: 'SELECTED_CUSTOMERS',
        targetCustomerIds: [newCust.id],
        channel: 'BOTH',
        notificationType: 'NEW_PRODUCT',
      });
    expect(previewAfter.status).toBe(200);
    expect(previewAfter.body.data.estimatedMessages).toBe(0);

    // Verify analytics endpoint includes customer consent & exclusion breakdown
    const analyticsRes = await request(app)
      .get('/api/admin/marketing/analytics?period=monthly')
      .set('Cookie', adminCookie);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.totalCustomers).toBeGreaterThanOrEqual(1);
    expect(analyticsRes.body.data.exclusionBreakdown).toBeTruthy();

    await prisma.customer.delete({ where: { id: newCust.id } }).catch(() => {});
  });
});
