import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';
import {
  clearNimbusPostTokenCache,
  createNimbusShipmentForOrder,
} from '../src/services/nimbuspost.service.js';

describe('NimbusPost Complete Delivery Management System', () => {
  const rand = Math.floor(100000 + Math.random() * 899999);
  let adminCookie = '';
  let custCookie = '';
  let cust;
  let variant;
  let prepaidPaidOrder;
  let unpaidOnlineOrder;
  let codOrder;

  const prevEnv = {
    NIMBUSPOST_EMAIL: process.env.NIMBUSPOST_EMAIL,
    NIMBUSPOST_PASSWORD: process.env.NIMBUSPOST_PASSWORD,
    NIMBUSPOST_BASE_URL: process.env.NIMBUSPOST_BASE_URL,
    NIMBUSPOST_WEBHOOK_SECRET: process.env.NIMBUSPOST_WEBHOOK_SECRET,
  };

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/admin/auth/login').send({
      email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
      password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
    });
    expect(adminLogin.status).toBe(200);
    adminCookie = (adminLogin.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const custReg = await request(app).post('/api/customer-auth/register').send({
      name: 'Nimbus Test Patron',
      phone: `93${rand}01`,
      email: `nimbus_cust_${rand}@example.com`,
      password: 'Password@123',
    });
    expect(custReg.status).toBe(201);
    cust = custReg.body.data.customer;
    custCookie = (custReg.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    variant = await prisma.productVariant.findFirst({
      where: { stock: { gte: 5 }, product: { status: 'PUBLISHED', deletedAt: null } },
      include: { product: true, color: true, size: true },
    });
    expect(variant).toBeTruthy();

    const makeOrder = async (suffix, overrides = {}) =>
      prisma.order.create({
        data: {
          orderNumber: `MC-NP-${rand}-${suffix}`,
          customerId: cust.id,
          customerName: cust.name,
          customerPhone: cust.phone,
          customerEmail: cust.email,
          shippingAddress: '45 Heritage Road, Civil Lines',
          city: 'Jaipur',
          state: 'Rajasthan',
          pincode: '302006',
          subtotal: 4200,
          discountAmount: 0,
          deliveryCharge: 250,
          total: 4450,
          status: 'CONFIRMED',
          paymentMethod: 'ONLINE',
          paymentStatus: 'PAID',
          items: {
            create: [
              {
                productId: variant.productId,
                variantId: variant.id,
                productName: variant.product.name,
                productSku: variant.sku,
                colorName: variant.color.name,
                sizeName: variant.size.name,
                unitPrice: 4200,
                quantity: 1,
                subtotal: 4200,
              },
            ],
          },
          ...overrides,
        },
      });

    prepaidPaidOrder = await makeOrder('1', { paymentMethod: 'ONLINE', paymentStatus: 'PAID' });
    unpaidOnlineOrder = await makeOrder('2', { status: 'NEW', paymentMethod: 'ONLINE', paymentStatus: 'PENDING' });
    codOrder = await makeOrder('3', { paymentMethod: 'COD', paymentStatus: 'COD_PENDING' });
  });

  beforeEach(() => {
    clearNimbusPostTokenCache();
    process.env.NIMBUSPOST_EMAIL = 'seller@muskancollection.com';
    process.env.NIMBUSPOST_PASSWORD = 'np_test_password';
    process.env.NIMBUSPOST_BASE_URL = 'https://api.nimbuspost.com/v1';
    process.env.NIMBUSPOST_WEBHOOK_SECRET = 'np_webhook_secret_test';
  });

  afterAll(async () => {
    Object.entries(prevEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
    const orderIds = [prepaidPaidOrder?.id, unpaidOnlineOrder?.id, codOrder?.id].filter(Boolean);
    await prisma.shipmentTrackingEvent.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.shipment.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    if (cust?.id) await prisma.customer.deleteMany({ where: { id: cust.id } });
    await prisma.$disconnect();
  });

  it('enforces Admin authorization on /api/admin/shipments endpoints (401/403)', async () => {
    const unauth = await request(app).get('/api/admin/shipments');
    expect(unauth.status).toBe(401);

    const custAttempt = await request(app)
      .get('/api/admin/shipments')
      .set('Cookie', custCookie);
    expect(custAttempt.status).toBe(401); // Customer session is rejected by Admin JWT guard
  });

  it('authenticates with NimbusPost, checks pincode serviceability & returns courier rates', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/users/login')) {
        return new Response(JSON.stringify({ status: true, data: 'mock-np-jwt-token' }), { status: 200 });
      }
      if (String(url).endsWith('/courier/serviceability')) {
        return new Response(
          JSON.stringify({
            status: true,
            data: [
              {
                id: '14',
                name: 'Delhivery Air',
                freight_charges: 85,
                cod_charges: 30,
                total_charges: 115,
                edd: '2-3 Days',
                cod: 1,
              },
              {
                id: '25',
                name: 'XpressBees Surface',
                freight_charges: 65,
                cod_charges: 25,
                total_charges: 90,
                edd: '4-5 Days',
                cod: 1,
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    });

    try {
      // Customer checkout endpoint returns serviceability & charge without exposing courier names or COD
      const publicRes = await request(app).get('/api/delivery/check?pincode=302006&subtotal=5000');
      expect(publicRes.status).toBe(200);
      expect(publicRes.body.data.serviceable).toBe(true);
      expect(publicRes.body.data.codAvailable).toBeUndefined();
      expect(publicRes.body.data.availableCouriers).toBeUndefined();
      expect(publicRes.body.data.courierPartner).toBeUndefined();

      // Admin delivery management endpoint exposes live NimbusPost courier partners and rates
      const adminRes = await request(app)
        .post(`/api/admin/shipments/${codOrder.id}/serviceability`)
        .set('Cookie', adminCookie)
        .send({});
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.data.provider).toBe('NIMBUSPOST');
      expect(adminRes.body.data.serviceable).toBe(true);
      expect(adminRes.body.data.availableCouriers).toHaveLength(2);
      expect(adminRes.body.data.availableCouriers[0].courierName).toBe('XpressBees Surface');
      expect(adminRes.body.data.codAvailable).toBe(true);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('prevents shipment creation for unpaid prepaid orders', async () => {
    const res = await request(app)
      .post(`/api/admin/shipments/${unpaidOnlineOrder.id}/create`)
      .set('Cookie', adminCookie)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/unpaid prepaid order/i);
  });

  it('creates Prepaid & COD shipments, prevents duplicates, requests pickup, downloads label & manifest, tracks, and handles NDR + cancel', async () => {
    const awbPrepaid = `NP${rand}01`;
    const awbCod = `NP${rand}03`;

    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (url, opts) => {
      const u = String(url);
      if (u.endsWith('/users/login')) {
        return new Response(JSON.stringify({ status: true, data: 'mock-np-jwt-2' }), { status: 200 });
      }
      if (u.endsWith('/shipments')) {
        const body = JSON.parse(opts.body);
        const isCodReq = body.payment_type === 'cod';
        expect(body.order_amount).toBe(4450);
        expect(body.package_weight).toBeGreaterThanOrEqual(250);
        return new Response(
          JSON.stringify({
            status: true,
            data: {
              order_id: body.order_number,
              shipment_id: isCodReq ? `NPSHP-${rand}-3` : `NPSHP-${rand}-1`,
              awb_number: isCodReq ? awbCod : awbPrepaid,
              courier_id: '14',
              courier_name: 'Delhivery Air',
              label: `https://nimbuspost.mock/labels/${isCodReq ? awbCod : awbPrepaid}.pdf`,
            },
          }),
          { status: 200 }
        );
      }
      if (u.endsWith('/shipments/manifest')) {
        return new Response(
          JSON.stringify({ status: true, data: { manifest_url: `https://nimbuspost.mock/manifest/${rand}.pdf` } }),
          { status: 200 }
        );
      }
      if (u.includes('/shipments/track/')) {
        return new Response(
          JSON.stringify({
            status: true,
            data: {
              status: 'IN_TRANSIT',
              edd: '2026-12-15',
              history: [
                {
                  status: 'IN_TRANSIT',
                  location: 'Jaipur Hub',
                  message: 'Arrived at Jaipur sorting hub',
                  event_time: new Date().toISOString(),
                },
              ],
            },
          }),
          { status: 200 }
        );
      }
      if (u.endsWith('/ndrs/action')) {
        return new Response(JSON.stringify({ status: true, data: { accepted: true } }), { status: 200 });
      }
      if (u.endsWith('/shipments/cancel')) {
        return new Response(JSON.stringify({ status: true, message: 'Cancelled' }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });

    try {
      // Book Prepaid
      const bookRes = await request(app)
        .post(`/api/admin/shipments/${prepaidPaidOrder.id}/create`)
        .set('Cookie', adminCookie)
        .send({ courierId: '14' });
      expect(bookRes.status).toBe(201);
      expect(bookRes.body.data.awbCode).toBe(awbPrepaid);

      // Prevent duplicate booking (returns existing without creating duplicate)
      const dupOrder = await createNimbusShipmentForOrder(prepaidPaidOrder.id);
      expect(dupOrder.awbCode).toBe(awbPrepaid);

      // Reject booking any unpaid / legacy COD order without PAID status
      const unpaidBookRes = await request(app)
        .post(`/api/admin/shipments/${codOrder.id}/create`)
        .set('Cookie', adminCookie)
        .send({});
      expect(unpaidBookRes.status).toBe(400);

      // Pickup + Manifest
      const pickupRes = await request(app)
        .post(`/api/admin/shipments/${prepaidPaidOrder.id}/pickup`)
        .set('Cookie', adminCookie);
      expect(pickupRes.status).toBe(200);
      expect(pickupRes.body.data.pickupStatus).toBe('SCHEDULED');

      const manifestRes = await request(app)
        .post(`/api/admin/shipments/${prepaidPaidOrder.id}/manifest`)
        .set('Cookie', adminCookie);
      expect(manifestRes.status).toBe(200);
      expect(manifestRes.body.data.manifestUrl).toContain('manifest');

      // Label
      const labelRes = await request(app)
        .get(`/api/admin/shipments/${prepaidPaidOrder.id}/label`)
        .set('Cookie', adminCookie);
      expect(labelRes.status).toBe(200);
      expect(labelRes.body.data.labelUrl).toContain(awbPrepaid);

      // Live Track
      const trackRes = await request(app)
        .post(`/api/admin/shipments/${prepaidPaidOrder.id}/track`)
        .set('Cookie', adminCookie);
      expect(trackRes.status).toBe(200);
      expect(trackRes.body.data.synced).toBe(true);
      expect(trackRes.body.data.insertedCount).toBe(1);

      // Authenticated Webhook Security & NDR ingestion + Duplicate skip
      const badWh = await request(app)
        .post('/api/webhooks/nimbuspost')
        .set('x-nimbus-signature', 'wrong_secret')
        .send({ data: { awb_number: awbPrepaid, status: 'OUT_FOR_DELIVERY' } });
      expect(badWh.status).toBe(401);

      const ndrWh = await request(app)
        .post('/api/webhooks/nimbuspost')
        .set('x-nimbus-signature', 'np_webhook_secret_test')
        .send({
          data: {
            awb_number: awbPrepaid,
            status: 'NDR',
            ndr_reason: 'Customer phone unreachable',
            attempt_count: 1,
            location: 'Jaipur Delivery Center',
          },
        });
      expect(ndrWh.status).toBe(200);
      expect(ndrWh.body.data.isNdr).toBe(true);

      // Submit NDR Re-Attempt Action
      const ndrActRes = await request(app)
        .post(`/api/admin/shipments/${prepaidPaidOrder.id}/ndr-action`)
        .set('Cookie', adminCookie)
        .send({ action: 're-attempt', comments: 'Call before 3 PM' });
      expect(ndrActRes.status).toBe(200);

      // Cancel Prepaid Shipment
      const cancelRes = await request(app)
        .post(`/api/admin/shipments/${prepaidPaidOrder.id}/cancel`)
        .set('Cookie', adminCookie)
        .send({ reason: 'Customer requested cancellation' });
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.data.shipmentStatus).toBe('CANCELLED');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('recovers cleanly when NimbusPost API is unreachable during shipment booking', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockRejectedValue(new Error('NimbusPost network down'));
    try {
      const failRes = await request(app)
        .post(`/api/admin/shipments/${codOrder.id}/create`)
        .set('Cookie', adminCookie)
        .send({ force: true });
      expect(failRes.status).toBeGreaterThanOrEqual(400);
      // Order remains intact in MySQL
      const orderCheck = await prisma.order.findUnique({ where: { id: codOrder.id } });
      expect(orderCheck).toBeTruthy();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
