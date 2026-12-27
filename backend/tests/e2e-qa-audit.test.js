import 'dotenv/config';
import crypto from 'crypto';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import prisma from '../src/config/prisma.js';
import { generateToken } from '../src/utils/token.js';

const { default: app } = await import('../src/server.js');

describe('Complete E-Commerce E2E QA Suite (Modules 1-8)', () => {
  const rand = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  let category;
  let color;
  let size;
  let product;
  let variant;
  let custA;
  let custB;
  let cookieA;
  let cookieB;
  let adminUser;
  let adminToken;
  const createdOrderIds = [];

  beforeAll(async () => {
    category = await prisma.category.create({
      data: { name: `QA Cat ${rand}`, slug: `qa-cat-${rand}`, isActive: true },
    });
    color = await prisma.color.create({
      data: { name: `QA Crimson ${rand}`, hex: '#78172F' },
    });
    size = await prisma.size.create({
      data: { name: `M-${rand}`, displayOrder: 1 },
    });
    product = await prisma.product.create({
      data: {
        name: `QA Bridal Lehenga ${rand}`,
        slug: `qa-bridal-lehenga-${rand}`,
        sku: `MC-QA-${rand}`,
        categoryId: category.id,
        description: 'Handcrafted couture lehenga for QA.',
        basePrice: 1500,
        discountValue: 300,
        gstRate: 12,
        hsnCode: '6204',
        status: 'PUBLISHED',
      },
    });
    variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        colorId: color.id,
        sizeId: size.id,
        sku: `MC-QA-VAR-${rand}`,
        stock: 5,
      },
    });

    const regA = await request(app).post('/api/customer-auth/register').send({
      name: 'QA Customer A',
      phone: `94${String(Date.now()).slice(-8)}`,
      email: `qa_a_${rand}@example.com`,
      password: 'Password123',
    });
    custA = regA.body.data.customer;
    cookieA = regA.headers['set-cookie'];

    const regB = await request(app).post('/api/customer-auth/register').send({
      name: 'QA Customer B',
      phone: `93${String(Date.now() + 1).slice(-8)}`,
      email: `qa_b_${rand}@example.com`,
      password: 'Password123',
    });
    custB = regB.body.data.customer;
    cookieB = regB.headers['set-cookie'];

    adminUser = await prisma.admin.create({
      data: {
        email: `qa_admin_${rand}@example.com`,
        passwordHash: 'not_used',
        name: 'QA Admin',
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    });
    adminToken = generateToken({ id: adminUser.id, role: 'SUPER_ADMIN' });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    for (const oid of createdOrderIds) {
      await prisma.invoice.deleteMany({ where: { orderId: oid } }).catch(() => {});
      await prisma.shipmentTrackingEvent.deleteMany({ where: { orderId: oid } }).catch(() => {});
      await prisma.orderStatusHistory.deleteMany({ where: { orderId: oid } }).catch(() => {});
      await prisma.orderItem.deleteMany({ where: { orderId: oid } }).catch(() => {});
      await prisma.order.delete({ where: { id: oid } }).catch(() => {});
    }
    if (variant?.id) await prisma.productVariant.delete({ where: { id: variant.id } }).catch(() => {});
    if (product?.id) await prisma.product.delete({ where: { id: product.id } }).catch(() => {});
    if (size?.id) await prisma.size.delete({ where: { id: size.id } }).catch(() => {});
    if (color?.id) await prisma.color.delete({ where: { id: color.id } }).catch(() => {});
    if (category?.id) await prisma.category.delete({ where: { id: category.id } }).catch(() => {});
    if (custA?.id) await prisma.customer.delete({ where: { id: custA.id } }).catch(() => {});
    if (custB?.id) await prisma.customer.delete({ where: { id: custB.id } }).catch(() => {});
    if (adminUser?.id) await prisma.admin.delete({ where: { id: adminUser.id } }).catch(() => {});
  });

  it('Module 1 & 5: rejects COD, verifies Razorpay HMAC idempotently & concurrently, and prevents overselling', async () => {
    // COD must be rejected
    const codRes = await request(app)
      .post('/api/orders')
      .set('Cookie', cookieA)
      .send({
        customerName: custA.name,
        customerPhone: custA.phone,
        shippingAddress: '101 Palace Road',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302001',
        paymentMethod: 'COD',
        items: [{ productId: product.id, variantId: variant.id, quantity: 1 }],
      });
    expect([400, 422]).toContain(codRes.status);

    // Oversell attempt (>5 stock) must fail
    const oversellRes = await request(app)
      .post('/api/orders')
      .set('Cookie', cookieA)
      .send({
        customerName: custA.name,
        customerPhone: custA.phone,
        shippingAddress: '101 Palace Road',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302001',
        paymentMethod: 'ONLINE',
        items: [{ productId: product.id, variantId: variant.id, quantity: 9 }],
      });
    expect(oversellRes.status).toBe(400);

    // Create pending online order & verify Razorpay signature concurrently
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Cookie', cookieA)
      .send({
        customerName: custA.name,
        customerPhone: custA.phone,
        customerEmail: custA.email,
        shippingAddress: '101 Palace Road',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302001',
        paymentMethod: 'ONLINE',
        items: [{ productId: product.id, variantId: variant.id, quantity: 2 }],
      });
    expect(orderRes.status).toBe(201);
    const createdOrder = orderRes.body.data;
    createdOrderIds.push(createdOrder.id);

    const rzpOrderId = `order_qa_${rand}`;
    const rzpPaymentId = `pay_qa_${rand}`;
    await prisma.order.update({
      where: { id: createdOrder.id },
      data: { razorpayOrderId: rzpOrderId },
    });

    const secret = process.env.RAZORPAY_SECRET;
    const validSig = crypto
      .createHmac('sha256', secret)
      .update(`${rzpOrderId}|${rzpPaymentId}`)
      .digest('hex');

    // Invalid signature must fail
    const badVerify = await request(app).post('/api/payment/verify').send({
      orderNumber: createdOrder.orderNumber,
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: 'invalid_sig_00000000000000000000',
      paymentMethod: 'ONLINE',
    });
    expect(badVerify.status).toBe(400);

    // Valid signature & duplicate call must both succeed idempotently
    const [v1, v2] = await Promise.all([
      request(app).post('/api/payment/verify').send({
        orderNumber: createdOrder.orderNumber,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: validSig,
        paymentMethod: 'ONLINE',
      }),
      request(app).post('/api/payment/verify').send({
        orderNumber: createdOrder.orderNumber,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: validSig,
        paymentMethod: 'ONLINE',
      }),
    ]);
    expect(v1.status).toBe(200);
    expect(v2.status).toBe(200);
    expect(v1.body.data.paymentStatus).toBe('PAID');

    // Stock should have decremented from 5 to 3 (only once!)
    const updatedVar = await prisma.productVariant.findUnique({ where: { id: variant.id } });
    expect(updatedVar.stock).toBe(3);
  });

  it('Module 2 & 7: verifies shipping rate calculation and tax-inclusive invoice totals & business address', async () => {
    const rateRes = await request(app)
      .post('/api/delivery/calculate-rate')
      .send({
        pincode: '311001',
        paymentMethod: 'ONLINE',
        items: [{ productId: product.id, variantId: variant.id, quantity: 1 }],
      });
    expect(rateRes.status).toBe(200);
    expect(rateRes.body.data.shippingCharge).toBeTypeOf('number');

    const orderId = createdOrderIds[0];
    const order = await prisma.order.findUnique({ where: { id: orderId } });

    // Generate/fetch invoice as owner Customer A
    const invRes = await request(app)
      .get(`/api/invoices/order/${order.orderNumber}`)
      .set('Cookie', cookieA);
    expect(invRes.status).toBe(200);
    const invoice = invRes.body.data.invoice;
    const invoiceTotal = invoice.netAmountPaise
      ? Number(invoice.netAmountPaise) / 100
      : Number(invoice.total ?? invoice.totalAmount ?? invoice.grandTotal);
    expect(invoiceTotal).toBe(Number(order.total));
    const store = invRes.body.data.storeSettings || invoice.sellerSnapshot || invoice.storeSnapshot || {};
    expect(store.address || '').toContain('Azad Chowk');
    expect(store.pincode).toBe('311001');
  });

  it('Module 3: processes NimbusPost webhook lifecycle, blocks unauthorized/duplicate/out-of-order events', async () => {
    const orderId = createdOrderIds[0];
    const awb = `AWBQA${Date.now()}`;
    await prisma.order.update({
      where: { id: orderId },
      data: { awbCode: awb, trackingNumber: awb },
    });

    const whSecret = process.env.NIMBUSPOST_WEBHOOK_SECRET || '';
    const baseHeaders = whSecret ? { 'x-nimbuspost-token': whSecret } : {};

    if (whSecret) {
      const unauthWh = await request(app)
        .post('/api/webhooks/nimbuspost')
        .send({ awb_number: awb, current_status: 'IN_TRANSIT' });
      expect(unauthWh.status).toBe(401);
    }

    const wh1 = await request(app)
      .post('/api/webhooks/nimbuspost')
      .set(baseHeaders)
      .send({ awb_number: awb, current_status: 'DELIVERED', remarks: 'Delivered to patron' });
    expect(wh1.status).toBe(200);
    expect(wh1.body.data.status).toBe('DELIVERED');

    // Duplicate webhook within 60s -> duplicateSkipped
    const whDup = await request(app)
      .post('/api/webhooks/nimbuspost')
      .set(baseHeaders)
      .send({ awb_number: awb, current_status: 'DELIVERED', remarks: 'Delivered to patron' });
    expect(whDup.status).toBe(200);
    expect(whDup.body.data.duplicateSkipped).toBe(true);

    // Out-of-order delayed IN_TRANSIT webhook after DELIVERED -> must NOT regress order
    const whOoe = await request(app)
      .post('/api/webhooks/nimbuspost')
      .set(baseHeaders)
      .send({ awb_number: awb, current_status: 'IN_TRANSIT', remarks: 'Delayed hub scan' });
    expect(whOoe.status).toBe(200);
    expect(whOoe.body.data.outOfOrderIgnored).toBe(true);

    const afterOrder = await prisma.order.findUnique({ where: { id: orderId } });
    expect(afterOrder.status).toBe('DELIVERED');
  });

  it('Module 4 & 6: enforces admin RBAC and prevents customer order/invoice IDOR', async () => {
    // Customer A cannot access admin orders API
    const custAdminRes = await request(app)
      .get('/api/admin/orders')
      .set('Cookie', cookieA);
    expect([401, 403]).toContain(custAdminRes.status);

    // Unauthenticated / invalid JWT rejected
    const badJwtRes = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badJwtRes.status).toBe(401);

    // Authorized admin succeeds
    const okAdminRes = await request(app)
      .get('/api/admin/orders')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okAdminRes.status).toBe(200);

    // Customer A sees own order, Customer B is blocked from A's order & invoice
    const order = await prisma.order.findUnique({ where: { id: createdOrderIds[0] } });
    const ownOrderRes = await request(app)
      .get(`/api/customer-account/orders/${order.orderNumber}`)
      .set('Cookie', cookieA);
    expect(ownOrderRes.status).toBe(200);

    const idorOrderRes = await request(app)
      .get(`/api/customer-account/orders/${order.orderNumber}`)
      .set('Cookie', cookieB);
    expect([403, 404]).toContain(idorOrderRes.status);

    const idorInvoiceRes = await request(app)
      .get(`/api/invoices/order/${order.orderNumber}`)
      .set('Cookie', cookieB);
    expect([403, 404]).toContain(idorInvoiceRes.status);
  });
});
