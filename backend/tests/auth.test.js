import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Phase 2: Auth, Settings, and Catalog APIs', () => {
  let superAdminCookie = '';
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@muskancollection.com';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeThisNow!123';

  beforeAll(async () => {
    // Ensure database connection
    await prisma.$queryRaw`SELECT 1`;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('Authentication & RBAC', () => {
    it('should reject login with invalid password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: adminEmail,
          password: 'WrongPassword999!',
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Invalid email or password/i);
    });

    it('should login successfully with valid credentials and set HTTP-only cookie', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({
          email: adminEmail,
          password: adminPassword,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.admin).toBeDefined();
      expect(res.body.data.admin.email).toBe(adminEmail);
      expect(res.body.data.admin.role).toBe('SUPER_ADMIN');

      // Check cookie
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const tokenCookie = cookies.find((c) => c.startsWith('token='));
      expect(tokenCookie).toBeDefined();
      expect(tokenCookie).toContain('HttpOnly');

      // Store cookie for subsequent authenticated tests
      superAdminCookie = tokenCookie.split(';')[0];
    });

    it('should reject GET /api/auth/me without authentication', async () => {
      const res = await request(app).get('/api/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Authentication required/i);
    });

    it('should return admin profile on GET /api/auth/me with valid cookie', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', superAdminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.admin.email).toBe(adminEmail);
      expect(res.body.data.admin.role).toBe('SUPER_ADMIN');
    });

    it('should reject protected admin endpoint without auth', async () => {
      const res = await request(app)
        .put('/api/admin/settings')
        .send({ shopName: 'Hacked Store' });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Shop Settings API', () => {
    it('should retrieve shop settings publicly', async () => {
      const res = await request(app).get('/api/settings');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.founderName).toBe('Piyush Jethani');
      expect(res.body.data.sinceYear).toBe('2015');
      expect(res.body.data.trustStrip).toBeInstanceOf(Array);
      expect(res.body.data.freeShippingThreshold).toBeDefined();
    });

    it('should allow SUPER_ADMIN to update settings', async () => {
      const res = await request(app)
        .put('/api/admin/settings')
        .set('Cookie', superAdminCookie)
        .send({
          announcementText: 'Updated: Exclusive Festive Couture Live!',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.announcementText).toBe('Updated: Exclusive Festive Couture Live!');
    });
  });

  describe('Categories & Subcategories API', () => {
    it('should retrieve active categories with subcategories', async () => {
      const res = await request(app).get('/api/categories');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(7);

      const lehengas = res.body.data.find((c) => c.slug === 'lehengas');
      expect(lehengas).toBeDefined();
      expect(lehengas.subcategories.length).toBeGreaterThan(0);
    });

    it('should retrieve single category by slug', async () => {
      const res = await request(app).get('/api/categories/lehengas');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Lehengas');
    });

    it('should return 404 for non-existent category slug', async () => {
      const res = await request(app).get('/api/categories/non-existent-category-xyz');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('should retrieve subcategories with categoryId filter', async () => {
      const catRes = await request(app).get('/api/categories/lehengas');
      const catId = catRes.body.data.id;

      const res = await request(app).get(`/api/subcategories?categoryId=${catId}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data[0].categoryId).toBe(catId);
    });
  });

  describe('Colors & Sizes API', () => {
    it('should retrieve list of colors', async () => {
      const res = await request(app).get('/api/colors');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(10);
    });

    it('should retrieve list of sizes sorted by displayOrder', async () => {
      const res = await request(app).get('/api/sizes');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(6);
      expect(res.body.data[0].name).toBe('XS');
    });
  });

  describe('Logout', () => {
    it('should clear the auth cookie on logout', async () => {
      const res = await request(app).post('/api/auth/logout');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const tokenCookie = cookies.find((c) => c.startsWith('token='));
      expect(tokenCookie).toBeDefined();
    });
  });

  describe('Customer Account Authentication (/api/customer-auth)', () => {
    const testCustomerPhone = `97${Math.floor(10000000 + Math.random() * 89999999)}`;
    const testCustomerEmail = `patron_${Date.now()}@example.com`;
    const testCustomerPass = 'CouturePass123!';
    let customerCookie;

    afterAll(async () => {
      await prisma.customer.deleteMany({
        where: { phone: testCustomerPhone },
      }).catch(() => {});
    });

    it('should reject GET /api/customer-auth/me when not logged in', async () => {
      const res = await request(app).get('/api/customer-auth/me');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should register a customer account and set customer_token cookie', async () => {
      const res = await request(app)
        .post('/api/customer-auth/register')
        .send({
          name: 'Riya Malhotra',
          phone: testCustomerPhone,
          email: testCustomerEmail,
          password: testCustomerPass,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.customer.phone).toBe(testCustomerPhone);
      const cookies = res.headers['set-cookie'];
      expect(cookies.some((c) => c.startsWith('customer_token='))).toBe(true);
      customerCookie = cookies;
    });

    it('should return customer profile on GET /api/customer-auth/me when authenticated', async () => {
      const res = await request(app)
        .get('/api/customer-auth/me')
        .set('Cookie', customerCookie);

      expect(res.status).toBe(200);
      expect(res.body.data.customer.name).toBe('Riya Malhotra');
    });

    it('should sign in existing customer via phone/email and password', async () => {
      const res = await request(app)
        .post('/api/customer-auth/login')
        .send({
          identifier: testCustomerPhone,
          password: testCustomerPass,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.customer.email).toBe(testCustomerEmail);
    });

    it('should reject invalid customer password', async () => {
      const res = await request(app)
        .post('/api/customer-auth/login')
        .send({
          identifier: testCustomerPhone,
          password: 'WrongPassword',
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });
});
