import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Admin Sales Analytics & Best-Selling Categories API', () => {
  let adminCookie;
  let customerCookie;
  const createdIds = {
    categoryIds: [],
    productIds: [],
    orderIds: [],
    customerId: null,
  };

  const TEST_YEAR = 2022;

  beforeAll(async () => {
    const adminLogin = await request(app)
      .post('/api/admin/auth/login')
      .send({
        email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
        password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
      });
    expect(adminLogin.status).toBe(200);
    adminCookie = (adminLogin.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const uniqueSuffix = Date.now();
    const custReg = await request(app).post('/api/customer-auth/register').send({
      name: 'Analytics Non-Admin',
      phone: `97${String(uniqueSuffix).slice(-8)}`,
      email: `analytics_nonadmin_${uniqueSuffix}@example.com`,
      password: 'Password@123',
    });
    if (custReg.status === 201) {
      customerCookie = (custReg.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
    }

    const catA = await prisma.category.create({
      data: { name: `Analytics Sarees ${uniqueSuffix}`, slug: `analytics-sarees-${uniqueSuffix}` },
    });
    const catB = await prisma.category.create({
      data: { name: `Analytics Kurtis ${uniqueSuffix}`, slug: `analytics-kurtis-${uniqueSuffix}` },
    });
    createdIds.categoryIds.push(catA.id, catB.id);

    const color = await prisma.color.findFirst();
    const size = await prisma.size.findFirst();
    const customer = await prisma.customer.create({
      data: { name: 'Analytics QA Customer', phone: `98${String(uniqueSuffix).slice(-8)}` },
    });
    createdIds.customerId = customer.id;

    const prodA = await prisma.product.create({
      data: {
        name: `Royal Silk Saree ${uniqueSuffix}`,
        slug: `royal-silk-saree-${uniqueSuffix}`,
        sku: `AN-SAR-${uniqueSuffix}`,
        categoryId: catA.id,
        basePrice: 6000,
        status: 'PUBLISHED',
      },
    });
    const prodB = await prisma.product.create({
      data: {
        name: `Chanderi Kurti ${uniqueSuffix}`,
        slug: `chanderi-kurti-${uniqueSuffix}`,
        sku: `AN-KUR-${uniqueSuffix}`,
        categoryId: catB.id,
        basePrice: 2000,
        status: 'PUBLISHED',
      },
    });
    createdIds.productIds.push(prodA.id, prodB.id);

    const novDate = new Date('2022-11-10T08:30:00.000Z'); // 14:00 IST Nov 10
    const decDate1 = new Date('2022-12-15T05:30:00.000Z'); // 11:00 IST Dec 15
    const decDate2 = new Date('2022-12-15T10:30:00.000Z'); // 16:00 IST Dec 15

    const makeOrder = async (suffix, overrides) => {
      const o = await prisma.order.create({
        data: {
          orderNumber: `MC-TEST-${uniqueSuffix}-${suffix}`,
          customerId: customer.id,
          customerName: customer.name,
          customerPhone: customer.phone,
          shippingAddress: 'Test Street',
          city: 'Bhilwara',
          state: 'Rajasthan',
          pincode: '311001',
          subtotal: overrides.total,
          total: overrides.total,
          status: overrides.status || 'DELIVERED',
          paymentMethod: 'ONLINE',
          paymentStatus: overrides.paymentStatus || 'PAID',
          shipmentStatus: overrides.shipmentStatus || null,
          createdAt: overrides.createdAt,
          items: { create: overrides.items },
        },
      });
      createdIds.orderIds.push(o.id);
      return o;
    };

    // Nov 2022 baseline: Kurtis = Rs 4,000
    await makeOrder('PREV', {
      total: 4000,
      createdAt: novDate,
      items: [
        {
          productId: prodB.id,
          productName: prodB.name,
          productSku: prodB.sku,
          colorName: color?.name || 'Ivory',
          sizeName: size?.name || 'M',
          unitPrice: 2000,
          quantity: 2,
          subtotal: 4000,
        },
      ],
    });

    // Dec 15, 2022 valid multi-category order: Sarees = Rs 12,000 (+12k increase), Kurtis = Rs 2,000 (-2k decrease)
    await makeOrder('VALID1', {
      total: 14000,
      createdAt: decDate1,
      items: [
        {
          productId: prodA.id,
          productName: prodA.name,
          productSku: prodA.sku,
          colorName: color?.name || 'Crimson',
          sizeName: size?.name || 'Free',
          unitPrice: 6000,
          quantity: 2,
          subtotal: 12000,
        },
        {
          productId: prodB.id,
          productName: prodB.name,
          productSku: prodB.sku,
          colorName: color?.name || 'Ivory',
          sizeName: size?.name || 'M',
          unitPrice: 2000,
          quantity: 1,
          subtotal: 2000,
        },
      ],
    });

    // Excluded CANCELLED, FAILED, RETURNED orders
    await makeOrder('CANCEL', {
      total: 5000,
      status: 'CANCELLED',
      createdAt: decDate2,
      items: [
        {
          productId: prodB.id,
          productName: prodB.name,
          productSku: prodB.sku,
          colorName: 'Black',
          sizeName: 'L',
          unitPrice: 5000,
          quantity: 1,
          subtotal: 5000,
        },
      ],
    });

    await makeOrder('FAILED', {
      total: 3000,
      status: 'NEW',
      paymentStatus: 'FAILED',
      createdAt: decDate2,
      items: [
        {
          productId: prodB.id,
          productName: prodB.name,
          productSku: prodB.sku,
          colorName: 'Black',
          sizeName: 'L',
          unitPrice: 3000,
          quantity: 1,
          subtotal: 3000,
        },
      ],
    });

    await makeOrder('RETURNED', {
      total: 2500,
      status: 'DISPATCHED',
      shipmentStatus: 'RTO_DELIVERED',
      createdAt: decDate2,
      items: [
        {
          productId: prodB.id,
          productName: prodB.name,
          productSku: prodB.sku,
          colorName: 'Black',
          sizeName: 'L',
          unitPrice: 2500,
          quantity: 1,
          subtotal: 2500,
        },
      ],
    });
  });

  afterAll(async () => {
    if (createdIds.orderIds.length > 0) {
      await prisma.order.deleteMany({ where: { id: { in: createdIds.orderIds } } });
    }
    if (createdIds.productIds.length > 0) {
      await prisma.product.deleteMany({ where: { id: { in: createdIds.productIds } } });
    }
    if (createdIds.categoryIds.length > 0) {
      await prisma.category.deleteMany({ where: { id: { in: createdIds.categoryIds } } });
    }
    if (createdIds.customerId) {
      await prisma.customer.deleteMany({ where: { id: createdIds.customerId } });
    }
    await prisma.customer.deleteMany({
      where: { email: { startsWith: 'analytics_nonadmin_' } },
    });
    await prisma.$disconnect();
  });

  it('rejects unauthenticated and non-admin customer requests to sales-analytics', async () => {
    const res = await request(app).get('/api/admin/dashboard/sales-analytics');
    expect(res.status).toBe(401);

    if (customerCookie) {
      const custRes = await request(app)
        .get('/api/admin/dashboard/sales-analytics')
        .set('Cookie', customerCookie);
      expect([401, 403]).toContain(custRes.status);
    }
  });

  it('rejects invalid filter or malformed date params with 400', async () => {
    const resPeriod = await request(app)
      .get('/api/admin/dashboard/sales-analytics?period=weekly')
      .set('Cookie', adminCookie);
    expect(resPeriod.status).toBe(400);

    const resDate = await request(app)
      .get('/api/admin/dashboard/sales-analytics?period=daily&date=2026-02-30')
      .set('Cookie', adminCookie);
    expect(resDate.status).toBe(400);
  });

  it('computes accurate Monthly sales, category increases, and excludes cancelled/failed/returned orders', async () => {
    const res = await request(app)
      .get(`/api/admin/dashboard/sales-analytics?period=monthly&month=12&year=${TEST_YEAR}`)
      .set('Cookie', adminCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const { summary, salesSeries, categories, categoryIncreases, topProducts, filter } = res.body.data;
    expect(filter.period).toBe('monthly');
    expect(summary.totalRevenue).toBe(14000);
    expect(summary.totalOrders).toBe(1);
    expect(summary.totalProductsSold).toBe(3);
    expect(summary.averageOrderValue).toBe(14000);
    expect(summary.previousRevenue).toBe(4000);
    expect(summary.previousOrders).toBe(1);
    expect(summary.growthPercentage).toBe(250);
    expect(summary.totalPositiveIncrease).toBe(12000);

    expect(salesSeries).toHaveLength(31);
    const day15 = salesSeries[14];
    expect(day15.revenue).toBe(14000);
    expect(day15.orders).toBe(1);
    expect(day15.productsSold).toBe(3);

    expect(categories).toHaveLength(2);
    expect(categories[0].name).toContain('Analytics Sarees');
    expect(categories[0].revenue).toBe(12000);
    expect(categories[0].revenueIncrease).toBe(12000);
    expect(categories[0].growthPercentage).toBe(100);
    expect(categories[0].percentage).toBeCloseTo(85.7, 1);

    expect(categories[1].name).toContain('Analytics Kurtis');
    expect(categories[1].revenue).toBe(2000);
    expect(categories[1].revenueIncrease).toBe(-2000);
    expect(categories[1].growthPercentage).toBe(-50);

    // Category Increases list only includes categories whose sales increased vs previous period
    expect(categoryIncreases).toHaveLength(1);
    expect(categoryIncreases[0].name).toContain('Analytics Sarees');
    expect(categoryIncreases[0].increaseShare).toBe(100);

    expect(topProducts[0].name).toContain('Royal Silk Saree');
    expect(topProducts[0].quantitySold).toBe(2);
    expect(topProducts[0].revenue).toBe(12000);
  });

  it('computes 24-hour breakdown for Daily sales filter', async () => {
    const res = await request(app)
      .get(`/api/admin/dashboard/sales-analytics?period=daily&date=${TEST_YEAR}-12-15`)
      .set('Cookie', adminCookie);

    expect(res.status).toBe(200);
    const { summary, salesSeries } = res.body.data;
    expect(summary.totalRevenue).toBe(14000);
    expect(summary.totalOrders).toBe(1);
    expect(salesSeries).toHaveLength(24);
    expect(salesSeries[11].revenue).toBe(14000);
    expect(salesSeries[16].revenue).toBe(0);
  });

  it('computes 12-month breakdown for Yearly sales filter', async () => {
    const res = await request(app)
      .get(`/api/admin/dashboard/sales-analytics?period=yearly&year=${TEST_YEAR}`)
      .set('Cookie', adminCookie);

    expect(res.status).toBe(200);
    const { summary, salesSeries } = res.body.data;
    expect(summary.totalRevenue).toBe(18000);
    expect(summary.totalOrders).toBe(2);
    expect(summary.totalProductsSold).toBe(5);
    expect(salesSeries).toHaveLength(12);
    expect(salesSeries[10].revenue).toBe(4000);
    expect(salesSeries[11].revenue).toBe(14000);
  });
});

