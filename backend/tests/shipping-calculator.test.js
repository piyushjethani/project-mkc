import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';
import {
  calculateChargeableWeight,
  calculateVolumetricWeightKg,
  compareDashboardVsApiRate,
  DEFAULT_PICKUP_PINCODE,
  DEFAULT_TEST_DIMENSIONS,
  DEFAULT_VOLUMETRIC_DIVISOR,
  normalizeCourierRate,
} from '../src/services/shippingCalculator.service.js';
import { clearNimbusPostTokenCache } from '../src/services/nimbuspost.service.js';

describe('NimbusPost Standardized Shipping Rate Calculator', () => {
  const rand = Math.floor(100000 + Math.random() * 899999);
  let adminCookie = '';

  const prevEnv = {
    NIMBUSPOST_EMAIL: process.env.NIMBUSPOST_EMAIL,
    NIMBUSPOST_PASSWORD: process.env.NIMBUSPOST_PASSWORD,
    NIMBUSPOST_BASE_URL: process.env.NIMBUSPOST_BASE_URL,
    NIMBUSPOST_PICKUP_PINCODE: process.env.NIMBUSPOST_PICKUP_PINCODE,
  };

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/admin/auth/login').send({
      email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
      password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
    });
    expect(adminLogin.status).toBe(200);
    adminCookie = (adminLogin.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.NIMBUSPOST_EMAIL = 'test@muskancollection.com';
    process.env.NIMBUSPOST_PASSWORD = 'test-password';
    process.env.NIMBUSPOST_BASE_URL = 'https://api.nimbuspost.com/v1';
    process.env.NIMBUSPOST_PICKUP_PINCODE = '302001';
    clearNimbusPostTokenCache();
  });

  afterAll(async () => {
    Object.assign(process.env, prevEnv);
    clearNimbusPostTokenCache();
    await prisma.shippingRateLog.deleteMany({
      where: { deliveryPincode: { in: ['110001', '302006', '311001', '400001'] } },
    }).catch(() => {});
  });

  it('defaults to 1 KG parcel dimensions (35x25x5) under 1.0 KG volumetric so 1 KG couriers appear', () => {
    expect(DEFAULT_PICKUP_PINCODE).toBe('302001');
    expect(DEFAULT_TEST_DIMENSIONS).toEqual({ lengthCm: 35, breadthCm: 25, heightCm: 5 });
    const metrics = calculateChargeableWeight({
      actualWeightKg: 1,
      lengthCm: 35,
      breadthCm: 25,
      heightCm: 5,
    });
    expect(metrics.actualWeightKg).toBe(1);
    expect(metrics.volumetricWeightKg).toBe(0.875);
    expect(metrics.chargeableWeightKg).toBe(1);
    expect(metrics.chargeableWeightGrams).toBe(1000);
  });

  it('calculates volumetric weight using official divisor 5000 across test box dimensions', () => {
    expect(
      calculateVolumetricWeightKg({
        lengthCm: 35,
        breadthCm: 25,
        heightCm: 5,
        divisor: DEFAULT_VOLUMETRIC_DIVISOR,
      })
    ).toBe(0.875);

    expect(
      calculateVolumetricWeightKg({
        lengthCm: 30,
        breadthCm: 25,
        heightCm: 15,
        divisor: DEFAULT_VOLUMETRIC_DIVISOR,
      })
    ).toBe(2.25);

    const largeBox = calculateChargeableWeight({
      actualWeightKg: 1,
      lengthCm: 50,
      breadthCm: 40,
      heightCm: 30,
    });
    expect(largeBox.volumetricWeightKg).toBe(12);
    expect(largeBox.chargeableWeightKg).toBe(12);
  });

  it('Case 1 & Case 2: PREPAID sets codCharges = 0 while COD adds API cod_charges cleanly (no double GST)', () => {
    const rawSample = {
      id: '6a4ceb5f47ce09cc634de8f9',
      name: 'Shadowfax-Surface 1 K.G_Stressed',
      freight_charges: 89.2,
      cod_charges: 35,
      total_charges: 124.2,
      rto_charges: 89.2,
      min_weight: 1000,
      chargeable_weight: 1000,
      edd: '23-12-2026',
    };

    const prepaid = normalizeCourierRate(
      { ...rawSample, cod_charges: 0, total_charges: 89.2 },
      { paymentMode: 'PREPAID' }
    );
    expect(prepaid.codCharges).toBe(0);
    expect(prepaid.totalCharges).toBe(89.2);
    expect(prepaid.gstIncluded).toBe(true);
    expect(prepaid.isOneKgPartner).toBe(true);
    expect(prepaid.slabLabel).toBe('1 KG');

    const cod = normalizeCourierRate(rawSample, { paymentMode: 'COD' });
    expect(cod.codCharges).toBe(35);
    expect(cod.freightCharges).toBe(89.2);
    expect(cod.totalCharges).toBe(124.2);
  });

  it('Cases 3-5: POST /api/delivery/calculate-rate returns 1 KG courier options, weight breakdown, and zone info', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init = {}) => {
      const target = String(url);
      if (target.endsWith('/users/login')) {
        const loginPayload = { status: true, data: `mock-tok-${rand}` };
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => loginPayload,
          text: async () => JSON.stringify(loginPayload),
        };
      }
      if (target.endsWith('/courier/serviceability')) {
        const body = JSON.parse(init.body || '{}');
        const weight = Number(body.weight || 1000);
        const factor = weight > 1000 ? 1.5 : 1;
        const ratePayload = {
          status: true,
          data: [
            {
              id: 'sf_1kg',
              name: 'Shadowfax-Surface 1 K.G_Stressed',
              freight_charges: Number((89.2 * factor).toFixed(2)),
              cod_charges: body.payment_type === 'cod' ? 35 : 0,
              total_charges: Number((89.2 * factor + (body.payment_type === 'cod' ? 35 : 0)).toFixed(2)),
              min_weight: 1000,
              chargeable_weight: weight,
              edd: '23-12-2026',
              cod: 1,
            },
            {
              id: 'ek_1kg',
              name: 'Ekart 1 K.G_Stressed',
              freight_charges: Number((106 * factor).toFixed(2)),
              cod_charges: body.payment_type === 'cod' ? 40 : 0,
              total_charges: Number((106 * factor + (body.payment_type === 'cod' ? 40 : 0)).toFixed(2)),
              min_weight: 1000,
              chargeable_weight: weight,
              edd: '23-12-2026',
              cod: 1,
            },
          ],
        };
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ratePayload,
          text: async () => JSON.stringify(ratePayload),
        };
      }
      return { ok: false, status: 404, headers: { get: () => 'application/json' }, json: async () => ({}), text: async () => '{}' };
    });

    // Prepaid 1 KG check (Default 35x25x5)
    const prepaidRes = await request(app).post('/api/delivery/calculate-rate').send({
      pincode: '110001',
      subtotal: 1000,
      weightKg: 1,
      paymentMethod: 'ONLINE',
    });
    expect(prepaidRes.status).toBe(200);
    expect(prepaidRes.body.data.pickupPincode).toBe('302001');
    expect(prepaidRes.body.data.paymentMode).toBe('PREPAID');
    expect(prepaidRes.body.data.weightDetails.chargeableWeightKg).toBe(1);
    expect(prepaidRes.body.data.availableCouriers[0].courierName).toContain('1 K.G');
    expect(prepaidRes.body.data.availableCouriers[0].totalCharges).toBe(89.2);
    expect(prepaidRes.body.data.chargeBreakdown.codCharge).toBe(0);

    // Weight test: 2 KG
    const res2kg = await request(app).post('/api/delivery/calculate-rate').send({
      pincode: '400001',
      subtotal: 1500,
      weightKg: 2,
      paymentMethod: 'ONLINE',
    });
    expect(res2kg.status).toBe(200);
    expect(res2kg.body.data.weightDetails.chargeableWeightKg).toBe(2);
    expect(res2kg.body.data.zone).toBe('METRO');

    // Admin comparison endpoint
    const adminCompare = await request(app)
      .post('/api/admin/shipments/test-rate')
      .set('Cookie', adminCookie)
      .send({
        originPincode: '302001',
        destinationPincode: '110001',
        weightKg: 1,
        lengthCm: 35,
        breadthCm: 25,
        heightCm: 5,
        paymentMethod: 'PREPAID',
        dashboardRate: 89.2,
      });
    expect(adminCompare.status).toBe(200);
    expect(adminCompare.body.data.comparison.matchedExact).toBe(true);
    expect(adminCompare.body.data.comparison.websiteApiRate).toBe(89.2);

    // Rate logs check
    const logsRes = await request(app)
      .get('/api/admin/shipments/rate-logs')
      .set('Cookie', adminCookie);
    expect(logsRes.status).toBe(200);
    expect(Array.isArray(logsRes.body.data.logs)).toBe(true);
  });

  it('Admin compareDashboardVsApiRate reports exact match or difference cleanly', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/users/login')) {
        const p = { status: true, data: `mock-tok-${rand}` };
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => p,
          text: async () => JSON.stringify(p),
        };
      }
      const p = {
        status: true,
        data: [
          {
            id: 'sf_1kg',
            name: 'Shadowfax-Surface 1 K.G_Stressed',
            freight_charges: 89.2,
            cod_charges: 0,
            total_charges: 89.2,
            min_weight: 1000,
            chargeable_weight: 1000,
          },
        ],
      };
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => p,
        text: async () => JSON.stringify(p),
      };
    });

    const res = await compareDashboardVsApiRate({
      originPincode: '302001',
      destinationPincode: '110001',
      weightKg: 1,
      lengthCm: 35,
      breadthCm: 25,
      heightCm: 5,
      paymentMethod: 'PREPAID',
      dashboardRate: 89.2,
    });
    expect(res.comparison.difference).toBe(0);
    expect(res.comparison.matchedExact).toBe(true);
  });
});
