import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';
import * as razorpayService from '../src/services/razorpay.service.js';
import {
  calculateCustomerDeliveryCharge,
  normalizeProductShippingFlags,
} from '../src/services/deliveryCharge.service.js';

describe('Admin-Controlled Shipping & Delivery Charge Management System', () => {
  let adminCookie = '';
  let originalSettings = null;
  let sampleCategory = null;
  let sampleColor = null;
  let sampleSize = null;
  const createdProductIds = [];
  const createdOrderIds = [];
  const testPhone = `97${Math.floor(10000000 + Math.random() * 90000000)}`;
  const suffix = Date.now().toString().slice(-6);

  let prodA; // ₹999, applyDeliveryCharge: true, freeDelivery: false
  let prodB; // ₹1499, applyDeliveryCharge: true, freeDelivery: false
  let prodC; // ₹799, applyDeliveryCharge: false, freeDelivery: false
  let prodD; // ₹1999, freeDelivery: true (sent with conflicting applyDeliveryCharge: true)
  let prodE; // ₹2500, applyDeliveryCharge: true, freeDelivery: false (exact threshold)

  async function createTestProduct({ name, price, applyDeliveryCharge, freeDelivery }) {
    const sku = `MC-SHIP-${suffix}-${Math.floor(1000 + Math.random() * 8999)}`;
    const res = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name,
        sku,
        categoryId: sampleCategory.id,
        basePrice: price,
        applyDeliveryCharge,
        freeDelivery,
        status: 'PUBLISHED',
        variants: [
          {
            sku: `${sku}-V1`,
            colorId: sampleColor.id,
            sizeId: sampleSize.id,
            stock: 50,
          },
        ],
      });
    expect(res.status).toBe(201);
    const product = res.body.data;
    createdProductIds.push(product.id);
    return { product, variant: product.variants[0] };
  }

  beforeAll(async () => {
    originalSettings = await prisma.shopSettings.findUnique({ where: { id: 'default' } });

    const adminLogin = await request(app).post('/api/admin/auth/login').send({
      email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
      password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
    });
    expect(adminLogin.status).toBe(200);
    adminCookie = (adminLogin.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    [sampleCategory, sampleColor, sampleSize] = await Promise.all([
      prisma.category.findFirst({ where: { isActive: true } }),
      prisma.color.findFirst(),
      prisma.size.findFirst(),
    ]);
    expect(sampleCategory).toBeTruthy();
    expect(sampleColor).toBeTruthy();
    expect(sampleSize).toBeTruthy();

    vi.spyOn(razorpayService, 'createRazorpayOrder').mockImplementation(async ({ amount, receipt }) => ({
      id: `order_ship_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      amount: Math.round(Number(amount) * 100),
      currency: 'INR',
      receipt: String(receipt || 'rcpt_ship'),
    }));

    // Configure known test shipping rules: ₹80 default, Free above ₹2,500, PER_UNIT
    const updateRes = await request(app)
      .put('/api/admin/shipping-settings')
      .set('Cookie', adminCookie)
      .send({
        defaultDeliveryCharge: 80,
        freeShippingEnabled: true,
        freeShippingThreshold: 2500,
        shippingChargeMode: 'PER_UNIT',
      });
    expect(updateRes.status).toBe(200);

    prodA = await createTestProduct({
      name: `Shipping Test A ${suffix}`,
      price: 999,
      applyDeliveryCharge: true,
      freeDelivery: false,
    });
    prodB = await createTestProduct({
      name: `Shipping Test B ${suffix}`,
      price: 1499,
      applyDeliveryCharge: true,
      freeDelivery: false,
    });
    prodC = await createTestProduct({
      name: `Shipping Test C ${suffix}`,
      price: 799,
      applyDeliveryCharge: false,
      freeDelivery: false,
    });
    // Intentionally send conflicting flags: both true!
    prodD = await createTestProduct({
      name: `Shipping Test D ${suffix}`,
      price: 1999,
      applyDeliveryCharge: true,
      freeDelivery: true,
    });
    prodE = await createTestProduct({
      name: `Shipping Test E ${suffix}`,
      price: 2500,
      applyDeliveryCharge: true,
      freeDelivery: false,
    });
  });

  afterAll(async () => {
    vi.restoreAllMocks();

    // Clean up test orders and invoices first
    if (createdOrderIds.length > 0) {
      await prisma.invoice.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => {});
      await prisma.invoiceJob.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => {});
      await prisma.shipment.deleteMany({ where: { orderId: { in: createdOrderIds } } }).catch(() => {});
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } }).catch(() => {});
    }

    // Clean up test products
    if (createdProductIds.length > 0) {
      await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } }).catch(() => {});
    }

    // Clean up synthetic test customer if created
    await prisma.customer.deleteMany({ where: { phone: testPhone } }).catch(() => {});

    // Restore original ShopSettings exactly as before
    if (originalSettings) {
      await prisma.shopSettings.update({
        where: { id: 'default' },
        data: {
          defaultDeliveryCharge: originalSettings.defaultDeliveryCharge,
          freeShippingEnabled: originalSettings.freeShippingEnabled,
          freeShippingThreshold: originalSettings.freeShippingThreshold,
          shippingChargeMode: originalSettings.shippingChargeMode,
        },
      });
    }

    await prisma.$disconnect();
  });

  describe('Auth & Admin Shipping Settings API', () => {
    it('blocks unauthorized access to GET and PUT /api/admin/shipping-settings', async () => {
      const g = await request(app).get('/api/admin/shipping-settings');
      expect(g.status).toBe(401);

      const p = await request(app).put('/api/admin/shipping-settings').send({
        defaultDeliveryCharge: 10,
        freeShippingEnabled: false,
        freeShippingThreshold: 100,
        shippingChargeMode: 'PER_ORDER',
      });
      expect(p.status).toBe(401);
    });

    it('rejects invalid shipping settings payloads', async () => {
      const badCharge = await request(app)
        .put('/api/admin/shipping-settings')
        .set('Cookie', adminCookie)
        .send({
          defaultDeliveryCharge: -50,
          freeShippingEnabled: true,
          freeShippingThreshold: 2500,
          shippingChargeMode: 'PER_UNIT',
        });
      expect([400, 422]).toContain(badCharge.status);

      const badMode = await request(app)
        .put('/api/admin/shipping-settings')
        .set('Cookie', adminCookie)
        .send({
          defaultDeliveryCharge: 80,
          freeShippingEnabled: true,
          freeShippingThreshold: 2500,
          shippingChargeMode: 'INVALID_MODE',
        });
      expect([400, 422]).toContain(badMode.status);
    });

    it('returns configured settings on GET /api/admin/shipping-settings and public GET /api/settings', async () => {
      const adminRes = await request(app)
        .get('/api/admin/shipping-settings')
        .set('Cookie', adminCookie);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.data.defaultDeliveryCharge).toBe(80);
      expect(adminRes.body.data.freeShippingEnabled).toBe(true);
      expect(adminRes.body.data.freeShippingThreshold).toBe(2500);
      expect(adminRes.body.data.shippingChargeMode).toBe('PER_UNIT');

      const pubRes = await request(app).get('/api/settings');
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.data.defaultDeliveryCharge).toBe(80);
      expect(pubRes.body.data.freeShippingEnabled).toBe(true);
      expect(pubRes.body.data.freeShippingThreshold).toBe(2500);
      expect(pubRes.body.data.shippingChargeMode).toBe('PER_UNIT');
    });

    it('prevents conflicting product shipping flags (freeDelivery overrides applyDeliveryCharge)', async () => {
      const normalized = normalizeProductShippingFlags({
        applyDeliveryCharge: true,
        freeDelivery: true,
      });
      expect(normalized).toEqual({ applyDeliveryCharge: false, freeDelivery: true });

      expect(prodD.product.freeDelivery).toBe(true);
      expect(prodD.product.applyDeliveryCharge).toBe(false);
    });
  });

  describe('Core Shipping Calculation Scenarios (API + Unit)', () => {
    it('Scenario 1: Product A (₹999) with ₹80 delivery charge', async () => {
      const res = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({
          pincode: '302006',
          items: [{ variantId: prodA.variant.id, productId: prodA.product.id, quantity: 1 }],
        });
      expect(res.status).toBe(200);
      expect(res.body.data.subtotal).toBe(999);
      expect(res.body.data.deliveryCharge).toBe(80);
      expect(res.body.data.totalPayable).toBe(1079);
      expect(res.body.data.isFreeShipping).toBe(false);
    });

    it('Scenario 2: Product C (₹799) with delivery charge disabled => ₹0', async () => {
      const res = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({
          pincode: '302006',
          items: [{ variantId: prodC.variant.id, productId: prodC.product.id, quantity: 1 }],
        });
      expect(res.status).toBe(200);
      expect(res.body.data.subtotal).toBe(799);
      expect(res.body.data.deliveryCharge).toBe(0);
      expect(res.body.data.totalPayable).toBe(799);
      expect(res.body.data.isFreeShipping).toBe(true);
      expect(res.body.data.freeShippingReason).toBe('ALL_ITEMS_FREE');
    });

    it('Scenario 3: Product D (₹1,999) with Free Delivery enabled => ₹0', async () => {
      const res = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({
          pincode: '302006',
          items: [{ variantId: prodD.variant.id, productId: prodD.product.id, quantity: 1 }],
        });
      expect(res.status).toBe(200);
      expect(res.body.data.subtotal).toBe(1999);
      expect(res.body.data.deliveryCharge).toBe(0);
      expect(res.body.data.totalPayable).toBe(1999);
      expect(res.body.data.isFreeShipping).toBe(true);
    });

    it('Scenario 4: Cart below ₹2,500 threshold (A ₹999 + B ₹1,499 = ₹2,498) => ₹160 delivery, ₹2,658 total', async () => {
      const res = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({
          pincode: '302006',
          items: [
            { variantId: prodA.variant.id, quantity: 1 },
            { variantId: prodB.variant.id, quantity: 1 },
          ],
        });
      expect(res.status).toBe(200);
      expect(res.body.data.subtotal).toBe(2498);
      expect(res.body.data.deliveryCharge).toBe(160);
      expect(res.body.data.totalPayable).toBe(2658);
      expect(res.body.data.deliveryBreakdown.amountRemainingForFreeShipping).toBe(2);
    });

    it('Scenario 5: Cart equal to ₹2,500 threshold => FREE (₹0)', async () => {
      const res = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({
          pincode: '302006',
          items: [{ variantId: prodE.variant.id, quantity: 1 }],
        });
      expect(res.status).toBe(200);
      expect(res.body.data.subtotal).toBe(2500);
      expect(res.body.data.deliveryCharge).toBe(0);
      expect(res.body.data.totalPayable).toBe(2500);
      expect(res.body.data.isFreeShipping).toBe(true);
      expect(res.body.data.freeShippingReason).toBe('THRESHOLD');
    });

    it('Scenario 6: Cart above ₹2,500 threshold => FREE (₹0)', async () => {
      const res = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({
          pincode: '302006',
          items: [
            { variantId: prodA.variant.id, quantity: 2 },
            { variantId: prodB.variant.id, quantity: 1 },
          ],
        });
      expect(res.status).toBe(200);
      expect(res.body.data.subtotal).toBe(3497);
      expect(res.body.data.deliveryCharge).toBe(0);
      expect(res.body.data.totalPayable).toBe(3497);
      expect(res.body.data.freeShippingReason).toBe('THRESHOLD');
    });

    it('Scenario 7 & 8: Mixed cart & multiple quantities across PER_UNIT, PER_LINE, and PER_ORDER', () => {
      const mixedItems = [
        { productId: 'p1', productName: 'A', unitPrice: 999, quantity: 2, applyDeliveryCharge: true, freeDelivery: false },
        { productId: 'p2', productName: 'B', unitPrice: 1499, quantity: 1, applyDeliveryCharge: true, freeDelivery: false },
        { productId: 'p3', productName: 'C', unitPrice: 799, quantity: 1, applyDeliveryCharge: false, freeDelivery: false },
        { productId: 'p4', productName: 'D', unitPrice: 1999, quantity: 1, applyDeliveryCharge: false, freeDelivery: true },
      ];

      // Threshold disabled so product-level rules are tested explicitly
      const perUnit = calculateCustomerDeliveryCharge({
        items: mixedItems,
        settings: { defaultDeliveryCharge: 80, freeShippingEnabled: false, freeShippingThreshold: 2500, shippingChargeMode: 'PER_UNIT' },
      });
      expect(perUnit.deliveryCharge).toBe(240); // (2 + 1) * 80
      expect(perUnit.chargeableUnits).toBe(3);
      expect(perUnit.chargeableLines).toBe(2);

      const perLine = calculateCustomerDeliveryCharge({
        items: mixedItems,
        settings: { defaultDeliveryCharge: 80, freeShippingEnabled: false, freeShippingThreshold: 2500, shippingChargeMode: 'PER_LINE' },
      });
      expect(perLine.deliveryCharge).toBe(160); // 2 lines * 80

      const perOrder = calculateCustomerDeliveryCharge({
        items: mixedItems,
        settings: { defaultDeliveryCharge: 80, freeShippingEnabled: false, freeShippingThreshold: 2500, shippingChargeMode: 'PER_ORDER' },
      });
      expect(perOrder.deliveryCharge).toBe(80); // once per order
    });
  });

  describe('Order, Payment, Security Tamper & Historical Immutability', () => {
    it('Scenario 9: Prepaid Razorpay checkout ignores tampered frontend totals & COD stays rejected', async () => {
      // COD remains disabled by existing store policy
      const codRes = await request(app)
        .post('/api/payment/initiate')
        .send({
          customerName: 'COD Attempt',
          customerPhone: testPhone,
          customerEmail: 'ship@example.com',
          shippingAddress: '12 Heritage Road, Jaipur',
          city: 'Jaipur',
          state: 'Rajasthan',
          pincode: '302006',
          paymentMethod: 'COD',
          items: [{ variantId: prodA.variant.id, quantity: 1 }],
        });
      expect([400, 422]).toContain(codRes.status);

      // Tamper attempt: client sends fake deliveryCharge: 0 and price: 1
      const initRes = await request(app)
        .post('/api/payment/initiate')
        .send({
          customerName: 'Priya Sharma',
          customerPhone: testPhone,
          customerEmail: 'priya.ship@example.com',
          shippingAddress: '12 Heritage Road, Civil Lines',
          city: 'Jaipur',
          state: 'Rajasthan',
          pincode: '302006',
          paymentMethod: 'ONLINE',
          deliveryCharge: 0,
          total: 1,
          items: [
            { variantId: prodA.variant.id, quantity: 1, price: 1 },
            { variantId: prodB.variant.id, quantity: 1, price: 1 },
          ],
        });

      expect(initRes.status).toBe(200);
      expect(initRes.body.data.subtotal).toBe(2498);
      expect(initRes.body.data.deliveryCharge).toBe(160);
      expect(initRes.body.data.total).toBe(2658);
      expect(initRes.body.data.amount).toBe(265800);

      const { razorpayOrderId, checkoutToken } = initRes.body.data;
      const rzpPayId = `pay_ship_${Date.now()}`;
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
      expect(verifyRes.body.data.deliveryCharge).toBe(160);
      expect(verifyRes.body.data.total).toBe(2658);

      const savedOrder = await prisma.order.findUnique({
        where: { orderNumber: verifyRes.body.data.orderNumber },
      });
      expect(savedOrder).toBeTruthy();
      createdOrderIds.push(savedOrder.id);
      expect(Number(savedOrder.subtotal)).toBe(2498);
      expect(Number(savedOrder.deliveryCharge)).toBe(160);
      expect(Number(savedOrder.total)).toBe(2658);
      expect(savedOrder.shippingSettingsSnapshot).toBeTruthy();
      expect(savedOrder.shippingSettingsSnapshot.defaultDeliveryCharge).toBe(80);
      expect(savedOrder.shippingSettingsSnapshot.shippingChargeMode).toBe('PER_UNIT');

      // Scenario 10: Admin updates shipping settings AFTER order is placed
      const newSetRes = await request(app)
        .put('/api/admin/shipping-settings')
        .set('Cookie', adminCookie)
        .send({
          defaultDeliveryCharge: 200,
          freeShippingEnabled: false,
          freeShippingThreshold: 99999,
          shippingChargeMode: 'PER_ORDER',
        });
      expect(newSetRes.status).toBe(200);

      // Existing order MUST remain unchanged
      const afterOrder = await prisma.order.findUnique({
        where: { id: savedOrder.id },
      });
      expect(Number(afterOrder.deliveryCharge)).toBe(160);
      expect(Number(afterOrder.total)).toBe(2658);
      expect(afterOrder.shippingSettingsSnapshot.defaultDeliveryCharge).toBe(80);
      expect(afterOrder.shippingSettingsSnapshot.shippingChargeMode).toBe('PER_UNIT');

      // New calculation MUST reflect updated settings (PER_ORDER => ₹200 once)
      const newCalc = await request(app)
        .post('/api/delivery/calculate-rate')
        .send({
          pincode: '302006',
          items: [
            { variantId: prodA.variant.id, quantity: 1 },
            { variantId: prodB.variant.id, quantity: 1 },
          ],
        });
      expect(newCalc.status).toBe(200);
      expect(newCalc.body.data.deliveryCharge).toBe(200);
      expect(newCalc.body.data.totalPayable).toBe(2698);
    });
  });
});
