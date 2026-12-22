import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';
import * as razorpayService from '../src/services/razorpay.service.js';

describe('Phase 5: Orders, Checkout Transaction, Coupons & Track Order', () => {
  let testVariant = null;
  let createdOrderNumber = '';
  const testPhone = `98${Math.floor(10000000 + Math.random() * 90000000)}`;

  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;

    // Stub outbound Razorpay order creation only in offline sandbox test mode while keeping signature crypto real
    vi.spyOn(razorpayService, 'createRazorpayOrder').mockImplementation(async ({ amount, receipt }) => ({
      id: `order_mock_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      amount: Math.round(Number(amount) * 100),
      currency: 'INR',
      receipt: String(receipt || 'rcpt_test'),
    }));

    // Find a published product variant with stock > 3
    testVariant = await prisma.productVariant.findFirst({
      where: {
        stock: { gte: 4 },
        product: { status: 'PUBLISHED', deletedAt: null },
      },
      include: { product: true, color: true, size: true },
    });

    expect(testVariant).toBeDefined();
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await prisma.$disconnect();
  });

  describe('Coupon Validation API', () => {
    it('should validate WELCOME10 coupon and calculate 10% discount', async () => {
      const res = await request(app)
        .post('/api/coupons/validate')
        .send({
          code: 'WELCOME10',
          subtotal: 50000,
          customerPhone: testPhone,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.discountAmount).toBe(5000); // 10% of 50000
      expect(res.body.data.finalTotal).toBe(45000);
    });

    it('should reject coupon if subtotal is below minimum order amount', async () => {
      const res = await request(app)
        .post('/api/coupons/validate')
        .send({
          code: 'FESTIVE500', // Requires min 50,000
          subtotal: 10000,
          customerPhone: testPhone,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Minimum order amount/i);
    });

    it('should reject invalid coupon code', async () => {
      const res = await request(app)
        .post('/api/coupons/validate')
        .send({
          code: 'FAKECOUPON999',
          subtotal: 50000,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Order Creation Transaction (POST /api/orders)', () => {
    it('should reject order with insufficient stock', async () => {
      const res = await request(app)
        .post('/api/orders')
        .send({
          customerName: 'Test Buyer',
          customerPhone: testPhone,
          customerEmail: 'buyer@example.com',
          shippingAddress: '123 Royal Lane',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
          items: [
            {
              variantId: testVariant.id,
              quantity: 9999, // Exceeds stock
            },
          ],
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Insufficient stock/i);
    });

    it('should create order atomically, decrement stock, ignore client price tamper, and record coupon usage', async () => {
      const initialStock = testVariant.stock;
      const initialSoldCount = testVariant.product.soldCount;

      const res = await request(app)
        .post('/api/orders')
        .send({
          customerName: 'Meera Rajput',
          customerPhone: testPhone,
          customerEmail: 'meera.rajput@example.com',
          shippingAddress: '42 Heritage Enclave, Civil Lines',
          city: 'Jaipur',
          state: 'Rajasthan',
          pincode: '302006',
          couponCode: 'WELCOME10',
          items: [
            {
              variantId: testVariant.id,
              quantity: 2,
              price: 1, // TAMPER ATTEMPT: Client sends ₹1 instead of real price!
            },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.orderNumber).toMatch(/^MC-2026-\d{6}$/);
      expect(res.body.data.whatsappConfirmationUrl).toBeDefined();

      createdOrderNumber = res.body.data.orderNumber;

      // Verify server ignored client price tamper and charged full DB price
      const expectedDbUnitPrice = Number(testVariant.product.basePrice);
      const expectedSubtotal = expectedDbUnitPrice * 2;
      expect(res.body.data.subtotal).toBe(expectedSubtotal);
      expect(res.body.data.discountAmount).toBeGreaterThan(0);

      // Verify database state: variant stock must be decremented by 2
      const updatedVariant = await prisma.productVariant.findUnique({
        where: { id: testVariant.id },
      });
      expect(updatedVariant.stock).toBe(initialStock - 2);

      // Verify database state: product soldCount must be incremented by 2
      const updatedProduct = await prisma.product.findUnique({
        where: { id: testVariant.productId },
      });
      expect(updatedProduct.soldCount).toBe(initialSoldCount + 2);

      // Verify database state: CouponUsage recorded
      const usage = await prisma.couponUsage.findFirst({
        where: { orderNumber: createdOrderNumber },
      });
      expect(usage).toBeDefined();
      expect(usage.customerPhone).toBe(testPhone);
    });
  });

  describe('Track Order API (GET /api/orders/track)', () => {
    it('should retrieve safe tracking info when orderNumber and phone match', async () => {
      const res = await request(app)
        .get(`/api/orders/track?orderNumber=${createdOrderNumber}&phone=${testPhone}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.orderNumber).toBe(createdOrderNumber);
      expect(res.body.data.customerName).toBe('Meera Rajput');
      expect(res.body.data.items.length).toBe(1);
      expect(res.body.data.statusHistory.length).toBeGreaterThan(0);
      expect(res.body.data.internalNotes).toBeUndefined(); // Ensures no internal leak
    });

    it('should return 404 when phone number does not match orderNumber (no information leakage)', async () => {
      const res = await request(app)
        .get(`/api/orders/track?orderNumber=${createdOrderNumber}&phone=9999999999`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Order not found/i);
    });

    it('should return 404 when orderNumber does not exist', async () => {
      const res = await request(app)
        .get('/api/orders/track?orderNumber=MC-2026-999999&phone=9876543210');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Order not found/i);
    });
  });

  describe('Razorpay Payment Gateway API (/api/payment)', () => {
    it('GET /api/payment/config should return public Razorpay key and config', async () => {
      const res = await request(app).get('/api/payment/config');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.keyId).toBeDefined();
      expect(res.body.data.currency).toBe('INR');
      expect(res.body.data.name).toBe('MUSKAN COLLECTION');
    });

    it('POST /api/payment/verify should reject missing parameters', async () => {
      const res = await request(app)
        .post('/api/payment/verify')
        .send({ orderNumber: createdOrderNumber });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Missing Razorpay verification parameters/i);
    });

    it('POST /api/payment/verify should reject invalid signature', async () => {
      const res = await request(app)
        .post('/api/payment/verify')
        .send({
          orderNumber: createdOrderNumber,
          razorpayOrderId: 'order_fake_123',
          razorpayPaymentId: 'pay_fake_456',
          razorpaySignature: 'invalid_sha256_signature_hex',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/signature/i);
    });

    it('POST /api/payment/verify should accept valid HMAC signature and confirm order', async () => {
      const testRzpOrderId = `order_test_${Date.now()}`;
      const testRzpPaymentId = `pay_test_${Date.now()}`;
      await prisma.order.update({
        where: { orderNumber: createdOrderNumber },
        data: { razorpayOrderId: testRzpOrderId },
      });
      const secret = process.env.RAZORPAY_SECRET || razorpayService.getRazorpaySecret();

      const validSignature = crypto
        .createHmac('sha256', secret)
        .update(`${testRzpOrderId}|${testRzpPaymentId}`)
        .digest('hex');

      const res = await request(app)
        .post('/api/payment/verify')
        .send({
          orderNumber: createdOrderNumber,
          razorpayOrderId: testRzpOrderId,
          razorpayPaymentId: testRzpPaymentId,
          razorpaySignature: validSignature,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.paymentStatus).toBe('PAID');
      expect(res.body.data.status).toBe('CONFIRMED');

      // Check DB order was actually updated & automatic shipment was booked
      const updatedOrder = await prisma.order.findUnique({
        where: { orderNumber: createdOrderNumber },
      });
      expect(updatedOrder.paymentStatus).toBe('PAID');
      expect(updatedOrder.status).toBe('CONFIRMED');
      expect(updatedOrder.razorpayPaymentId).toBe(testRzpPaymentId);
      expect(updatedOrder.paymentMethod).toBe('ONLINE');
      expect(updatedOrder.awbCode).toBeTruthy();
      expect(updatedOrder.courier).toBeTruthy();
      expect(updatedOrder.shipmentStatus).toBe('PICKUP_SCHEDULED');
    });

    it('POST /api/payment/verify should reject an order linked to a different Razorpay order id', async () => {
      const forgedRzpOrderId = `order_forged_${Date.now()}`;
      const forgedPaymentId = `pay_forged_${Date.now()}`;
      const secret = process.env.RAZORPAY_SECRET || razorpayService.getRazorpaySecret();
      const signature = crypto
        .createHmac('sha256', secret)
        .update(`${forgedRzpOrderId}|${forgedPaymentId}`)
        .digest('hex');

      const res = await request(app)
        .post('/api/payment/verify')
        .send({
          orderNumber: createdOrderNumber,
          razorpayOrderId: forgedRzpOrderId,
          razorpayPaymentId: forgedPaymentId,
          razorpaySignature: signature,
        });

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('COD Removal, Pay-First Checkout, Razorpay Webhook & Courier Pipeline', () => {
    let onlineAwb = '';
    let payFirstOrderNumber = '';

    it('POST /api/delivery/calculate-rate should calculate PIN zone rates and delivery SLA without COD', async () => {
      const res = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({ pincode: '400050', subtotal: 5000 });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.serviceable).toBe(true);
      expect(res.body.data.city).toBe('Mumbai');
      expect(res.body.data.isFreeShipping).toBe(false);
      expect(res.body.data.shippingCharge).toBeGreaterThan(0);
      expect(res.body.data.codAvailable).toBeUndefined();

      const freeRes = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({ pincode: '400050', subtotal: 30000 });

      expect(freeRes.status).toBe(200);
      expect(freeRes.body.data.isFreeShipping).toBe(true);
      expect(freeRes.body.data.shippingCharge).toBe(0);
    });

    it('POST /api/orders and POST /api/payment/initiate should reject COD completely', async () => {
      const orderRes = await request(app)
        .post('/api/orders')
        .send({
          customerName: 'Kavya Nair',
          customerPhone: testPhone,
          customerEmail: 'kavya.nair@example.com',
          shippingAddress: '18 Indiranagar 100ft Road, HAL 2nd Stage',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560038',
          paymentMethod: 'COD',
          items: [{ variantId: testVariant.id, quantity: 1 }],
        });

      expect([400, 422]).toContain(orderRes.status);
      expect(orderRes.body.success).toBe(false);

      const initRes = await request(app)
        .post('/api/payment/initiate')
        .send({
          customerName: 'Kavya Nair',
          customerPhone: testPhone,
          customerEmail: 'kavya.nair@example.com',
          shippingAddress: '18 Indiranagar 100ft Road, HAL 2nd Stage',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560038',
          paymentMethod: 'COD',
          items: [{ variantId: testVariant.id, quantity: 1 }],
        });

      expect([400, 422]).toContain(initRes.status);
      expect(initRes.body.success).toBe(false);
    });

    it('Pay-first checkout (POST /api/payment/initiate -> /api/payment/verify) creates order ONLY after verified payment', async () => {
      const beforeCount = await prisma.order.count({
        where: { customerPhone: testPhone },
      });

      const initRes = await request(app)
        .post('/api/payment/initiate')
        .send({
          customerName: 'Kavya Nair',
          customerPhone: testPhone,
          customerEmail: 'kavya.nair@example.com',
          shippingAddress: '18 Indiranagar 100ft Road, HAL 2nd Stage',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560038',
          paymentMethod: 'ONLINE',
          items: [{ variantId: testVariant.id, quantity: 1 }],
        });

      expect(initRes.status).toBe(200);
      expect(initRes.body.success).toBe(true);
      expect(initRes.body.data.razorpayOrderId).toBeTruthy();
      expect(initRes.body.data.checkoutToken).toBeTruthy();

      // Order must NOT be persisted in database prior to payment verification
      const midCount = await prisma.order.count({
        where: { customerPhone: testPhone },
      });
      expect(midCount).toBe(beforeCount);

      const { razorpayOrderId, checkoutToken } = initRes.body.data;
      const rzpPayId = `pay_payfirst_${Date.now()}`;
      const secret = process.env.RAZORPAY_SECRET || razorpayService.getRazorpaySecret();
      const sig = crypto
        .createHmac('sha256', secret)
        .update(`${razorpayOrderId}|${rzpPayId}`)
        .digest('hex');

      const verifyRes = await request(app)
        .post('/api/payment/verify')
        .send({
          checkoutToken,
          razorpayOrderId,
          razorpayPaymentId: rzpPayId,
          razorpaySignature: sig,
          paymentMethod: 'ONLINE',
        });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.success).toBe(true);
      expect(verifyRes.body.data.paymentStatus).toBe('PAID');
      expect(verifyRes.body.data.status).toBe('CONFIRMED');
      expect(verifyRes.body.data.paymentMethod).toBe('ONLINE');

      payFirstOrderNumber = verifyRes.body.data.orderNumber;
      const dbOrder = await prisma.order.findUnique({
        where: { orderNumber: payFirstOrderNumber },
      });
      expect(dbOrder).toBeTruthy();
      expect(dbOrder.paymentStatus).toBe('PAID');
      onlineAwb = dbOrder.awbCode || '';
    });

    it('POST /api/webhooks/razorpay should reject invalid signature and accept valid HMAC-SHA256 webhook', async () => {
      const pendingOrder = await request(app)
        .post('/api/orders')
        .send({
          customerName: 'Ananya Verma',
          customerPhone: testPhone,
          customerEmail: 'ananya.verma@example.com',
          shippingAddress: '24 Park Street, Ballygunge',
          city: 'Kolkata',
          state: 'West Bengal',
          pincode: '700019',
          paymentMethod: 'ONLINE',
          items: [{ variantId: testVariant.id, quantity: 1 }],
        });
      expect(pendingOrder.status).toBe(201);
      const pendingOrderNum = pendingOrder.body.data.orderNumber;
      const pendingRzpOrderId = pendingOrder.body.data.razorpay?.orderId || `order_wh_${Date.now()}`;

      await prisma.order.update({
        where: { orderNumber: pendingOrderNum },
        data: { razorpayOrderId: pendingRzpOrderId },
      });

      const webhookBody = {
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: `pay_wh_${Date.now()}`,
              order_id: pendingRzpOrderId,
              notes: { orderNumber: pendingOrderNum },
            },
          },
        },
      };

      const badRes = await request(app)
        .post('/api/webhooks/razorpay')
        .set('x-razorpay-signature', 'invalid_webhook_sig')
        .send(webhookBody);
      expect(badRes.status).toBe(401);

      const whSecret =
        String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim() ||
        process.env.RAZORPAY_SECRET ||
        razorpayService.getRazorpaySecret();
      const rawJson = JSON.stringify(webhookBody);
      const validWhSig = crypto.createHmac('sha256', whSecret).update(rawJson).digest('hex');

      const goodRes = await request(app)
        .post('/api/webhooks/razorpay')
        .set('x-razorpay-signature', validWhSig)
        .set('Content-Type', 'application/json')
        .send(rawJson);

      expect(goodRes.status).toBe(200);
      expect(goodRes.body.data.paymentStatus).toBe('PAID');

      const verifiedOrder = await prisma.order.findUnique({
        where: { orderNumber: pendingOrderNum },
      });
      expect(verifiedOrder.paymentStatus).toBe('PAID');
      expect(verifiedOrder.status).toBe('CONFIRMED');
    });

    it('POST /api/webhooks/courier should update shipment status to IN_TRANSIT and DELIVERED', async () => {
      const paidOrder = await prisma.order.findUnique({
        where: { orderNumber: createdOrderNumber },
      });
      const targetAwb = onlineAwb || paidOrder.awbCode;
      if (!targetAwb) return;

      const targetOrderNumber = onlineAwb ? payFirstOrderNumber : createdOrderNumber;

      const trackRes = await request(app)
        .get(`/api/orders/track?orderNumber=${targetAwb}&phone=${testPhone}`);
      expect(trackRes.status).toBe(200);
      expect(trackRes.body.data.orderNumber).toBe(targetOrderNumber);

      const webhookHeaders = process.env.NIMBUSPOST_WEBHOOK_SECRET
        ? { 'x-nimbuspost-token': process.env.NIMBUSPOST_WEBHOOK_SECRET }
        : {};

      const transitRes = await request(app)
        .post('/api/webhooks/courier')
        .set(webhookHeaders)
        .send({
          awb: targetAwb,
          current_status: 'IN_TRANSIT',
          location: 'Bengaluru Sortation Hub',
          activity: 'Shipment arrived at destination city hub',
        });

      expect(transitRes.status).toBe(200);
      expect(transitRes.body.data.status).toBe('DISPATCHED');
      expect(transitRes.body.data.shipmentStatus).toBe('IN_TRANSIT');

      const deliveredRes = await request(app)
        .post('/api/webhooks/courier')
        .set(webhookHeaders)
        .send({
          awb: targetAwb,
          current_status: 'DELIVERED',
          location: 'Indiranagar, Bengaluru',
          activity: 'Delivered to customer',
        });

      expect(deliveredRes.status).toBe(200);
      expect(deliveredRes.body.data.status).toBe('DELIVERED');
      expect(deliveredRes.body.data.shipmentStatus).toBe('DELIVERED');

      const finalOrder = await prisma.order.findUnique({
        where: { orderNumber: targetOrderNumber },
        include: { statusHistory: true },
      });
      expect(finalOrder.status).toBe('DELIVERED');
      expect(finalOrder.paymentStatus).toBe('PAID');
      expect(finalOrder.deliveredAt).toBeTruthy();
    });
  });
});
