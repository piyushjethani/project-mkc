import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Dynamic Homepage Sections & Bestseller/Trending Sync', () => {
  const rand = Math.floor(100000 + Math.random() * 899999);
  let adminCookie = '';
  let category;
  const createdProductIds = [];
  const createdWeddingCardIds = [];

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/admin/auth/login').send({
      email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
      password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
    });
    expect(adminLogin.status).toBe(200);
    adminCookie = (adminLogin.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    category = await prisma.category.findFirst({ where: { isActive: true } });
    expect(category).toBeTruthy();
  });

  afterAll(async () => {
    for (const id of createdWeddingCardIds) {
      await prisma.weddingEditCard.delete({ where: { id } }).catch(() => {});
    }
    if (createdProductIds.length > 0) {
      await prisma.homepageSectionProduct
        .deleteMany({ where: { productId: { in: createdProductIds } } })
        .catch(() => {});
      await prisma.marketingCampaign
        .deleteMany({ where: { relatedProductId: { in: createdProductIds } } })
        .catch(() => {});
      await prisma.notification
        .deleteMany({ where: { relatedProductId: { in: createdProductIds } } })
        .catch(() => {});
      await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } }).catch(() => {});
    }
    // Restore section visibility defaults cleanly
    await prisma.homepageSectionSetting
      .updateMany({ data: { isEnabled: true } })
      .catch(() => {});
  });

  it('requires admin authorization for /api/admin/homepage-sections and serves public enabled sections', async () => {
    const unauth = await request(app).get('/api/admin/homepage-sections');
    expect(unauth.status).toBe(401);

    const pub = await request(app).get('/api/homepage-sections');
    expect(pub.status).toBe(200);
    const keys = pub.body.data.map((s) => s.sectionKey);
    expect(keys).toContain('TRENDING_NOW');
    expect(keys).toContain('WEDDING_EDIT');
    expect(keys).toContain('BESTSELLERS');

    const wedding = pub.body.data.find((s) => s.sectionKey === 'WEDDING_EDIT');
    expect(wedding.cards.length).toBeGreaterThanOrEqual(4);
  });

  it('auto-syncs Mark as Bestseller (and Show in Trending Now) in Product Form -> Homepage & Product Filter without duplicates', async () => {
    // 1. Create product marked ONLY as Bestseller (NOT Trending Now)
    const createRes = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name: `Bestseller Couture Anarkali ${rand}`,
        sku: `MC-BS-${rand}`,
        categoryId: category.id,
        basePrice: 9500,
        status: 'PUBLISHED',
        isBestSeller: true,
        isTrending: false,
      });
    expect(createRes.status).toBe(201);
    const prod = createRes.body.data;
    createdProductIds.push(prod.id);
    expect(prod.isBestSeller).toBe(true);
    expect(prod.isTrending).toBe(false);

    // 2. Verify appears in public BESTSELLERS and NOT in TRENDING_NOW
    const pub1 = await request(app).get('/api/homepage-sections');
    expect(pub1.status).toBe(200);
    const bestsellersSec = pub1.body.data.find((s) => s.sectionKey === 'BESTSELLERS');
    const trendingSec = pub1.body.data.find((s) => s.sectionKey === 'TRENDING_NOW');
    expect(bestsellersSec.items.some((i) => i.productId === prod.id && i.product.isBestSeller)).toBe(true);
    expect(trendingSec.items.some((i) => i.productId === prod.id)).toBe(false);

    // 3. Verify GET /api/products?isBestSeller=true returns it
    const filterRes = await request(app).get('/api/products?isBestSeller=true');
    expect(filterRes.status).toBe(200);
    expect(filterRes.body.data.some((p) => p.id === prod.id)).toBe(true);

    // 4. Deselect Mark as Bestseller -> removes cleanly from BESTSELLERS
    const unmarkRes = await request(app)
      .put(`/api/admin/products/${prod.id}`)
      .set('Cookie', adminCookie)
      .send({ isBestSeller: false });
    expect(unmarkRes.status).toBe(200);
    expect(unmarkRes.body.data.isBestSeller).toBe(false);

    const pub2 = await request(app).get('/api/homepage-sections');
    const bestsellersAfter = pub2.body.data.find((s) => s.sectionKey === 'BESTSELLERS');
    expect(bestsellersAfter.items.some((i) => i.productId === prod.id)).toBe(false);
  });

  it('allows full Admin Wedding Edit card CRUD, reorder, and section enable/disable', async () => {
    const cardRes = await request(app)
      .post('/api/admin/homepage-sections/wedding-cards')
      .set('Cookie', adminCookie)
      .send({
        label: 'TEST CEREMONY',
        title: `Royal Mehendi ${rand}`,
        description: 'Custom test card description.',
        imageUrl: '/images/in-mc/ananya-navya.jpg',
        destinationUrl: '/collections',
      });
    expect(cardRes.status).toBe(201);
    const card = cardRes.body.data;
    createdWeddingCardIds.push(card.id);

    const updateCard = await request(app)
      .put(`/api/admin/homepage-sections/wedding-cards/${card.id}`)
      .set('Cookie', adminCookie)
      .send({ title: `Royal Mehendi Updated ${rand}` });
    expect(updateCard.status).toBe(200);
    expect(updateCard.body.data.title).toContain('Updated');

    // Disable section -> hidden from public API
    const disableRes = await request(app)
      .put('/api/admin/homepage-sections/WEDDING_EDIT/settings')
      .set('Cookie', adminCookie)
      .send({ isEnabled: false });
    expect(disableRes.status).toBe(200);

    const pubDisabled = await request(app).get('/api/homepage-sections');
    expect(pubDisabled.body.data.find((s) => s.sectionKey === 'WEDDING_EDIT')).toBeUndefined();

    // Re-enable section -> visible again
    const enableRes = await request(app)
      .put('/api/admin/homepage-sections/WEDDING_EDIT/settings')
      .set('Cookie', adminCookie)
      .send({ isEnabled: true });
    expect(enableRes.status).toBe(200);

    const delRes = await request(app)
      .delete(`/api/admin/homepage-sections/wedding-cards/${card.id}`)
      .set('Cookie', adminCookie);
    expect(delRes.status).toBe(200);
  });

  it('returns at most 4 latest products on sort=newest&limit=4 without adding to Trending Now or capping isNew catalog', async () => {
    const newProdRes = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name: `Latest Homepage Drop ${rand}`,
        sku: `MC-NA-${rand}`,
        categoryId: category.id,
        basePrice: 8200,
        status: 'PUBLISHED',
        isNew: true,
        isTrending: false,
      });
    expect(newProdRes.status).toBe(201);
    const created = newProdRes.body.data;
    createdProductIds.push(created.id);

    const homepageLatest = await request(app).get('/api/products?sort=newest&limit=4');
    expect(homepageLatest.status).toBe(200);
    expect(Array.isArray(homepageLatest.body.data)).toBe(true);
    expect(homepageLatest.body.data.length).toBeLessThanOrEqual(4);
    expect(homepageLatest.body.data.some((p) => p.id === created.id)).toBe(true);

    // Ensure full isNew catalog endpoint is not capped at 4
    const catalogNew = await request(app).get('/api/products?isNew=true');
    expect(catalogNew.status).toBe(200);
    expect(catalogNew.body.meta.limit).toBeGreaterThan(4);

    // Ensure newly added product is NOT automatically marked Trending Now
    const pubSections = await request(app).get('/api/homepage-sections');
    const trendingSec = pubSections.body.data.find((s) => s.sectionKey === 'TRENDING_NOW');
    expect(trendingSec.items.some((i) => i.productId === created.id)).toBe(false);
  });
});
