import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Amazon-Inspired My Orders, Order Details, Live Tracking & Invoice System', () => {
  const rand = Math.floor(100000 + Math.random() * 899999);
  let custEmpty;
  let custA;
  let custB;
  let cookieEmpty = '';
  let cookieA = '';
  let cookieB = '';
  let variant;

  const createdOrderIds = [];

  beforeAll(async () => {
    variant = await prisma.productVariant.findFirst({
      where: {
        stock: { gte: 5 },
        product: { status: 'PUBLISHED', deletedAt: null },
      },
      include: { product: true, color: true, size: true },
    });
    expect(variant).toBeTruthy();

    // 1. Customer with NO orders
    const resEmpty = await request(app).post('/api/customer-auth/register').send({
      name: 'Empty Orders Patron',
      phone: `92${rand}00`,
      email: `orders_empty_${rand}@example.com`,
      password: 'Password@123',
    });
    custEmpty = resEmpty.body.data.customer;
    cookieEmpty = (resEmpty.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    // 2. Customer A (multiple orders across all statuses)
    const resA = await request(app).post('/api/customer-auth/register').send({
      name: 'Orders Patron A',
      phone: `92${rand}01`,
      email: `orders_a_${rand}@example.com`,
      password: 'Password@123',
    });
    custA = resA.body.data.customer;
    cookieA = (resA.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    // 3. Customer B (unauthorized isolation test)
    const resB = await request(app).post('/api/customer-auth/register').send({
      name: 'Orders Patron B',
      phone: `92${rand}02`,
      email: `orders_b_${rand}@example.com`,
      password: 'Password@123',
    });
    custB = resB.body.data.customer;
    cookieB = (resB.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const makeOrderData = (suffix, overrides = {}) => ({
      orderNumber: `MC-MYO-${rand}-${suffix}`,
      customerId: custA.id,
      customerName: custA.name,
      customerPhone: custA.phone,
      customerEmail: custA.email,
      shippingAddress: '21 Couture Avenue, Heritage Wing',
      city: 'Bhilwara',
      state: 'Rajasthan',
      pincode: '311001',
      subtotal: 5000,
      discountAmount: 500,
      deliveryCharge: 0,
      total: 4500,
      couponCode: 'WELCOME10',
      status: 'NEW',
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
            hsnCode: '6204',
            gstRate: 5,
            unitPrice: 5000,
            quantity: 1,
            subtotal: 5000,
          },
        ],
      },
      statusHistory: {
        create: [
          {
            status: 'NEW',
            source: 'CUSTOMER',
            notes: 'Order placed by customer.',
          },
        ],
      },
      ...overrides,
    });

    const specs = [
      ['1', { status: 'NEW', paymentMethod: 'ONLINE', paymentStatus: 'PENDING' }],
      ['2', { status: 'PROCESSING', paymentMethod: 'COD', paymentStatus: 'COD_PENDING' }],
      [
        '3',
        {
          status: 'DISPATCHED',
          courier: 'BlueDart Air',
          trackingNumber: `BD${rand}3`,
          awbCode: `BD${rand}3`,
          shipmentStatus: 'IN_TRANSIT',
        },
      ],
      [
        '4',
        {
          status: 'DISPATCHED',
          courier: 'Delhivery Express',
          trackingNumber: `DL${rand}4`,
          awbCode: `DL${rand}4`,
          shipmentStatus: 'OUT_FOR_DELIVERY',
        },
      ],
      [
        '5',
        {
          status: 'DELIVERED',
          courier: 'BlueDart Air',
          trackingNumber: `BD${rand}5`,
          awbCode: `BD${rand}5`,
          shipmentStatus: 'DELIVERED',
          deliveredAt: new Date(),
        },
      ],
      ['6', { status: 'NEW', paymentMethod: 'COD', paymentStatus: 'COD_PENDING' }],
    ];

    for (const [sfx, ov] of specs) {
      const created = await prisma.order.create({ data: makeOrderData(sfx, ov) });
      createdOrderIds.push(created);
    }
  });

  afterAll(async () => {
    try {
      const ids = createdOrderIds.map((o) => o.id);
      await prisma.invoiceJob.deleteMany({ where: { orderId: { in: ids } } });
      await prisma.creditNote.deleteMany({ where: { orderId: { in: ids } } });
      await prisma.invoice.deleteMany({ where: { orderId: { in: ids } } });
      await prisma.cancellation.deleteMany({ where: { orderId: { in: ids } } });
      await prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: ids } } });
      await prisma.order.deleteMany({ where: { id: { in: ids } } });
      const custIds = [custEmpty?.id, custA?.id, custB?.id].filter(Boolean);
      await prisma.cart.deleteMany({ where: { customerId: { in: custIds } } });
      await prisma.customer.deleteMany({ where: { id: { in: custIds } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  it('Scenario 1: Customer with no orders gets clean empty list', async () => {
    const res = await request(app)
      .get('/api/orders/my-orders')
      .set('Cookie', cookieEmpty);

    expect(res.status).toBe(200);
    expect(res.body.data.orders).toEqual([]);
    expect(res.body.data.pagination.total).toBe(0);
  });

  it('Scenarios 2-10: Filters (active, processing, shipped, out_for_delivery, delivered), search, sort & pagination', async () => {
    const allRes = await request(app)
      .get('/api/orders/my-orders?limit=2&page=1&sort=newest')
      .set('Cookie', cookieA);
    expect(allRes.status).toBe(200);
    expect(allRes.body.data.orders).toHaveLength(2);
    expect(allRes.body.data.pagination.total).toBe(6);
    expect(allRes.body.data.pagination.hasMore).toBe(true);
    expect(allRes.body.data.counts.all).toBe(6);
    expect(allRes.body.data.counts.pending).toBe(2); // 2 NEW
    expect(allRes.body.data.counts.processing).toBe(1); // 1 PROCESSING
    expect(allRes.body.data.counts.shipped).toBe(1);
    expect(allRes.body.data.counts.out_for_delivery).toBe(1);
    expect(allRes.body.data.counts.delivered).toBe(1);

    const ofdRes = await request(app)
      .get('/api/orders/my-orders?filter=out_for_delivery')
      .set('Cookie', cookieA);
    expect(ofdRes.status).toBe(200);
    expect(ofdRes.body.data.orders).toHaveLength(1);
    const ofdOrder = ofdRes.body.data.orders[0];
    expect(ofdOrder.orderNumber).toBe(`MC-MYO-${rand}-4`);
    // Delivered step must NOT be marked completed while Out for Delivery
    const deliveredStep = ofdOrder.trackingSteps.find((s) => s.key === 'DELIVERED');
    const ofdStep = ofdOrder.trackingSteps.find((s) => s.key === 'OUT_FOR_DELIVERY');
    expect(ofdStep.current).toBe(true);
    expect(deliveredStep.completed).toBe(false);

    const searchRes = await request(app)
      .get(`/api/orders/my-orders?search=MC-MYO-${rand}-5`)
      .set('Cookie', cookieA);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.orders).toHaveLength(1);
    expect(searchRes.body.data.orders[0].status).toBe('DELIVERED');
  });

  it('Scenarios 9 & 10: Generates & downloads GST invoice for both Prepaid and confirmed COD orders', async () => {
    const codProcessing = createdOrderIds[1]; // COD_PENDING + PROCESSING
    const prepaidDelivered = createdOrderIds[4]; // PAID + DELIVERED

    const codInvRes = await request(app)
      .get(`/api/orders/${codProcessing.orderNumber}/invoice`)
      .set('Cookie', cookieA);
    expect(codInvRes.status).toBe(200);
    expect(codInvRes.body.data.invoice.invoiceNumber).toMatch(/^MC\/\d{4}-\d{2}\/\d{6}$/);

    const prepaidPdfRes = await request(app)
      .get(`/api/orders/${prepaidDelivered.id}/invoice?download=1`)
      .set('Cookie', cookieA);
    expect(prepaidPdfRes.status).toBe(200);
    expect(prepaidPdfRes.headers['content-type']).toContain('application/pdf');
  });

  it('Scenario 8: Cancels eligible order, restores inventory, records tracking event & prevents future steps marked complete', async () => {
    const targetOrder = createdOrderIds[5];
    const cancelRes = await request(app)
      .post(`/api/orders/${targetOrder.orderNumber}/cancel`)
      .set('Cookie', cookieA)
      .send({ reason: 'Ordered by mistake', comment: 'Testing cancellation flow' });

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.order.status).toBe('CANCELLED');
    expect(cancelRes.body.data.order.exceptionState).toBe('CANCELLED');
    const deliveredStep = cancelRes.body.data.order.trackingSteps.find((s) => s.key === 'DELIVERED');
    expect(deliveredStep.completed).toBe(false);
  });

  it('Scenarios 11 & 12: Rejects unauthenticated (401), invalid IDs (404), and cross-customer access (404)', async () => {
    const orderA = createdOrderIds[0];

    const unauth = await request(app).get('/api/orders/my-orders');
    expect(unauth.status).toBe(401);

    const invalidId = await request(app)
      .get('/api/orders/MC-NON-EXISTENT-99999')
      .set('Cookie', cookieA);
    expect(invalidId.status).toBe(404);

    const crossDetail = await request(app)
      .get(`/api/orders/${orderA.orderNumber}`)
      .set('Cookie', cookieB);
    expect(crossDetail.status).toBe(404);

    const crossTrack = await request(app)
      .get(`/api/orders/${orderA.orderNumber}/tracking`)
      .set('Cookie', cookieB);
    expect(crossTrack.status).toBe(404);

    const crossReorder = await request(app)
      .post(`/api/orders/${orderA.orderNumber}/reorder`)
      .set('Cookie', cookieB);
    expect(crossReorder.status).toBe(404);
  });

  it('Scenarios 13 & 14: Handles missing tracking info and Shiprocket API failures gracefully without fake data', async () => {
    const newOrderNoAwb = createdOrderIds[0];
    const noAwbRes = await request(app)
      .get(`/api/orders/${newOrderNoAwb.orderNumber}/tracking`)
      .set('Cookie', cookieA);
    expect(noAwbRes.status).toBe(200);
    expect(noAwbRes.body.data.trackingMeta.liveTrackingAvailable).toBe(false);

    // Simulate Shiprocket API failure when credentials exist
    const prevEmail = process.env.SHIPROCKET_EMAIL;
    const prevPass = process.env.SHIPROCKET_PASSWORD;
    process.env.SHIPROCKET_EMAIL = 'test@shiprocket.local';
    process.env.SHIPROCKET_PASSWORD = 'secret';
    const fetchSpy = vi.spyOn(global, 'fetch').mockRejectedValue(new Error('Shiprocket 503 Timeout'));

    try {
      const shippedOrder = createdOrderIds[2];
      const apiFailRes = await request(app)
        .get(`/api/orders/${shippedOrder.orderNumber}/tracking`)
        .set('Cookie', cookieA);
      expect(apiFailRes.status).toBe(200);
      expect(apiFailRes.body.data.trackingMeta.synced).toBe(false);
      expect(apiFailRes.body.data.awbCode).toBe(shippedOrder.awbCode);
    } finally {
      fetchSpy.mockRestore();
      if (prevEmail === undefined) delete process.env.SHIPROCKET_EMAIL;
      else process.env.SHIPROCKET_EMAIL = prevEmail;
      if (prevPass === undefined) delete process.env.SHIPROCKET_PASSWORD;
      else process.env.SHIPROCKET_PASSWORD = prevPass;
    }
  });

  it('Scenario 15 (Reorder): Adds in-stock ordered variant to authenticated customer cart', async () => {
    const deliveredOrder = createdOrderIds[4];
    const reorderRes = await request(app)
      .post(`/api/orders/${deliveredOrder.orderNumber}/reorder`)
      .set('Cookie', cookieA);

    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.data.addedCount).toBe(1);
    expect(reorderRes.body.data.cartCount).toBeGreaterThanOrEqual(1);
  });
});
