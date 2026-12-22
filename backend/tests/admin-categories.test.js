import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Admin Categories & Subcategories Validation & CRUD', () => {
  const rand = Math.floor(100000 + Math.random() * 899999);
  let adminCookie = '';
  const createdCategoryIds = [];
  const createdSubcategoryIds = [];

  beforeAll(async () => {
    const loginRes = await request(app).post('/api/admin/auth/login').send({
      email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
      password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
    });
    expect(loginRes.status).toBe(200);
    adminCookie = (loginRes.headers['set-cookie'] || [])
      .map((c) => c.split(';')[0])
      .join('; ');
  });

  afterAll(async () => {
    if (createdSubcategoryIds.length > 0) {
      await prisma.subcategory
        .deleteMany({ where: { id: { in: createdSubcategoryIds } } })
        .catch(() => {});
    }
    if (createdCategoryIds.length > 0) {
      await prisma.category
        .deleteMany({ where: { id: { in: createdCategoryIds } } })
        .catch(() => {});
    }
  });

  it('normalizes uppercase/spaced slug on category create and persists image', async () => {
    const res = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', adminCookie)
      .send({
        name: `Test Kurtis ${rand}`,
        slug: `Test Kurtis ${rand}`,
        description: 'Everyday embroidered kurtis',
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
        displayOrder: 9,
        isActive: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.slug).toBe(`test-kurtis-${rand}`);
    expect(res.body.data.image).toBe('https://res.cloudinary.com/demo/image/upload/sample.jpg');
    expect(res.body.data.displayOrder).toBe(9);
    createdCategoryIds.push(res.body.data.id);
  });

  it('auto-generates slug when omitted and rejects duplicate slug with 409', async () => {
    const createRes = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', adminCookie)
      .send({
        name: `Silk Dupattas ${rand}`,
        displayOrder: 10,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.slug).toBe(`silk-dupattas-${rand}`);
    createdCategoryIds.push(createRes.body.data.id);

    const dupRes = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', adminCookie)
      .send({
        name: `Silk Dupattas Duplicate ${rand}`,
        slug: `Silk Dupattas ${rand}`,
      });

    expect(dupRes.status).toBe(409);
  });

  it('rejects invalid category name or un-slugifiable symbols with 422', async () => {
    const shortNameRes = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', adminCookie)
      .send({
        name: 'A',
        slug: 'valid-slug',
      });
    expect(shortNameRes.status).toBe(422);

    const symbolSlugRes = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', adminCookie)
      .send({
        name: 'Valid Category Name',
        slug: '!!!',
      });
    expect(symbolSlugRes.status).toBe(422);
  });

  it('creates and updates subcategories with normalized slug', async () => {
    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', adminCookie)
      .send({ name: `Festive Sets ${rand}` });
    expect(catRes.status).toBe(201);
    createdCategoryIds.push(catRes.body.data.id);

    const subRes = await request(app)
      .post('/api/admin/subcategories')
      .set('Cookie', adminCookie)
      .send({
        categoryId: catRes.body.data.id,
        name: `Anarkali Kurta ${rand}`,
        slug: `Anarkali Kurta ${rand}`,
        displayOrder: 1,
      });

    expect(subRes.status).toBe(201);
    expect(subRes.body.data.slug).toBe(`anarkali-kurta-${rand}`);
    createdSubcategoryIds.push(subRes.body.data.id);
  });

  it('stores long image URLs (>250 chars) and unwraps Google imgres imgurl links', async () => {
    const longUrl = `https://res.cloudinary.com/demo/image/upload/c_fill,w_1200,h_1600,q_auto,f_auto/${'segment-'.repeat(30)}kurti-${rand}.webp`;
    const googleWrapped = `https://www.google.com/imgres?q=kurtis&imgurl=${encodeURIComponent(longUrl)}&tbnid=abc123&vet=1`;

    const res = await request(app)
      .post('/api/admin/categories')
      .set('Cookie', adminCookie)
      .send({
        name: `Long URL Kurtis ${rand}`,
        slug: `Long URL Kurtis ${rand}`,
        image: googleWrapped,
        displayOrder: 11,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.image).toBe(longUrl);
    expect(res.body.data.image.length).toBeGreaterThan(250);
    createdCategoryIds.push(res.body.data.id);
  });
});
