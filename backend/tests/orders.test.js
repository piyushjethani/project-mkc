import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Phase 5: Orders, Checkout Transaction, Coupons & Track Order', () => {
  let testVariant = null;
  let createdOrderNumber = '';
  const testPhone = `98${Math.floor(10000000 + Math.random() * 90000000)}`;

  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;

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
      const secret = process.env.RAZORPAY_SECRET || 'U33635n0Cl4yeqONaAXMyEQc';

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
  });

  describe('Pan-India Delivery Rate, COD Auto-Shipment & Courier Webhook Pipeline', () => {
    let codOrderNumber = '';
    let codAwb = '';

    it('POST /api/delivery/calculate-rate should calculate PIN zone rates and delivery SLA', async () => {
      const res = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({ pincode: '400050', subtotal: 5000, paymentMethod: 'ONLINE' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.serviceable).toBe(true);
      expect(res.body.data.city).toBe('Mumbai');
      expect(res.body.data.isFreeShipping).toBe(false);
      expect(res.body.data.shippingCharge).toBeGreaterThan(0);

      const freeRes = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({ pincode: '400050', subtotal: 30000, paymentMethod: 'COD' });

      expect(freeRes.status).toBe(200);
      expect(freeRes.body.data.isFreeShipping).toBe(true);
      expect(freeRes.body.data.shippingCharge).toBe(0);
    });

    it('POST /api/orders (COD) should auto-create shipment and assign AWB immediately', async () => {
      const res = await request(app)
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
          items: [
            {
              variantId: testVariant.id,
              quantity: 1,
            },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('CONFIRMED');
      expect(res.body.data.awbCode).toBeTruthy();
      expect(res.body.data.trackingNumber).toBeTruthy();
      expect(res.body.data.courier).toBeTruthy();
      expect(res.body.data.trackingUrl).toContain('/track-order');

      codOrderNumber = res.body.data.orderNumber;
      codAwb = res.body.data.awbCode;
    });

    it('GET /api/orders/track should support lookup via AWB tracking number', async () => {
      const res = await request(app)
        .get(`/api/orders/track?orderNumber=${codAwb}&phone=${testPhone}`);

      expect(res.status).toBe(200);
      expect(res.body.data.orderNumber).toBe(codOrderNumber);
      expect(res.body.data.awbCode).toBe(codAwb);
      expect(res.body.data.statusHistory.length).toBeGreaterThan(0);
    });

    it('POST /api/webhooks/courier should update shipment status to IN_TRANSIT and DELIVERED (marking COD paid)', async () => {
      const transitRes = await request(app)
        .post('/api/webhooks/courier')
        .send({
          awb: codAwb,
          current_status: 'IN_TRANSIT',
          location: 'Bengaluru Sortation Hub',
          activity: 'Shipment arrived at destination city hub',
        });

      expect(transitRes.status).toBe(200);
      expect(transitRes.body.data.status).toBe('DISPATCHED');
      expect(transitRes.body.data.shipmentStatus).toBe('IN_TRANSIT');

      const deliveredRes = await request(app)
        .post('/api/webhooks/courier')
        .send({
          awb: codAwb,
          current_status: 'DELIVERED',
          location: 'Indiranagar, Bengaluru',
          activity: 'Delivered to customer and COD collected',
        });

      expect(deliveredRes.status).toBe(200);
      expect(deliveredRes.body.data.status).toBe('DELIVERED');
      expect(deliveredRes.body.data.shipmentStatus).toBe('DELIVERED');

      const finalOrder = await prisma.order.findUnique({
        where: { orderNumber: codOrderNumber },
        include: { statusHistory: true },
      });
      expect(finalOrder.status).toBe('DELIVERED');
      expect(finalOrder.paymentStatus).toBe('PAID');
      expect(finalOrder.deliveredAt).toBeTruthy();
      expect(finalOrder.statusHistory.some((h) => h.location === 'Bengaluru Sortation Hub')).toBe(true);
    });
  });
});
