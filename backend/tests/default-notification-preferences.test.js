import 'dotenv/config';
import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import prisma from '../src/config/prisma.js';
import { findOrLinkCustomerForUser } from '../src/middleware/auth.js';

const { default: app } = await import('../src/server.js');

describe('Default Notification Preferences & Auth Cleanup', () => {
  const rand = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const createdCustomerIds = [];
  const createdUserIds = [];

  afterAll(async () => {
    if (createdCustomerIds.length) {
      await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } }).catch(() => {});
    }
    if (createdUserIds.length) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }
  });

  it('initializes email & WhatsApp/SMS preferences ON on new registration while keeping marketing opt-in OFF and ignoring frontend flags', async () => {
    const phone = `97${String(Date.now()).slice(-8)}`;
    const email = `defpref_${rand}@example.com`;

    const res = await request(app)
      .post('/api/customer-auth/register')
      .send({
        name: 'Default Pref Patron',
        phone,
        email,
        password: 'Password123',
        // Attempted frontend-supplied marketing flags must be ignored on registration
        emailMarketingConsent: true,
        whatsappMarketingConsent: true,
      });

    expect(res.status).toBe(201);
    const customer = res.body?.data?.customer;
    expect(customer?.id).toBeTruthy();
    createdCustomerIds.push(customer.id);

    // Transactional Email & WhatsApp/SMS preferences initialized ON
    expect(customer.notifyEmailOrders).toBe(true);
    expect(customer.notifySmsOrders).toBe(true);
    expect(customer.whatsappNumber).toBe(phone);

    // Marketing consent remains OFF until explicit opt-in in Account Settings
    expect(customer.notifyOffers).toBe(false);
    expect(customer.notifyEmailNewProduct).toBe(false);
    expect(customer.notifyEmailNewOffer).toBe(false);
    expect(customer.notifyEmailPromo).toBe(false);
    expect(customer.notifyWhatsappNewProduct).toBe(false);
    expect(customer.notifyWhatsappNewOffer).toBe(false);
    expect(customer.notifyWhatsappPromo).toBe(false);
  });

  it('preserves disabled preferences on existing customer login and findOrLinkCustomerForUser without duplicates', async () => {
    const phone = `96${String(Date.now()).slice(-8)}`;
    const email = `preserve_${rand}@example.com`;

    const regRes = await request(app)
      .post('/api/customer-auth/register')
      .send({
        name: 'Preserve Patron',
        phone,
        email,
        password: 'Password123',
      });
    expect(regRes.status).toBe(201);
    const customerId = regRes.body?.data?.customer?.id;
    createdCustomerIds.push(customerId);

    const cookie = regRes.headers['set-cookie'];

    // Customer disables both transactional channels via My Account -> Settings -> Notifications
    const patchRes = await request(app)
      .patch('/api/customer-account/settings')
      .set('Cookie', cookie)
      .send({
        notifyEmailOrders: false,
        notifySmsOrders: false,
      });
    expect(patchRes.status).toBe(200);
    const updatedCust = patchRes.body?.data?.customer || patchRes.body?.data;
    expect(updatedCust?.notifyEmailOrders).toBe(false);
    expect(updatedCust?.notifySmsOrders).toBe(false);

    // Existing customer logs in again -> disabled preferences MUST stay false
    const loginRes = await request(app)
      .post('/api/customer-auth/login')
      .send({ identifier: email, password: 'Password123' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body?.data?.customer?.notifyEmailOrders).toBe(false);
    expect(loginRes.body?.data?.customer?.notifySmsOrders).toBe(false);

    // Re-linking via User record also preserves disabled preferences & creates no duplicate
    const user = await prisma.user.create({
      data: {
        supabaseUid: `sb_preserve_${rand}`,
        email,
        fullName: 'Preserve Patron',
        phone,
        role: 'user',
      },
    });
    createdUserIds.push(user.id);

    const linked = await findOrLinkCustomerForUser(user);
    expect(linked.id).toBe(customerId);
    expect(linked.notifyEmailOrders).toBe(false);
    expect(linked.notifySmsOrders).toBe(false);

    const count = await prisma.customer.count({ where: { email } });
    expect(count).toBe(1);
  });
});
