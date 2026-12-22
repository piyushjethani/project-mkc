import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Advanced Product Variants, Size-Wise Stock, Color Images & Inventory API', () => {
  let adminCookie = '';
  let customerCookie = '';
  const suffix = Date.now();
  const created = {
    productIds: [],
    colorIds: [],
    sizeIds: [],
    customerId: null,
  };
  let categoryId = null;

  beforeAll(async () => {
    const adminLogin = await request(app)
      .post('/api/admin/auth/login')
      .send({
        email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
        password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
      });
    expect(adminLogin.status).toBe(200);
    adminCookie = (adminLogin.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const custReg = await request(app)
      .post('/api/customer-auth/register')
      .send({
        name: `Variant QA Customer ${suffix}`,
        phone: `96${String(suffix).slice(-8)}`,
        email: `variant_qa_${suffix}@example.com`,
        password: 'Password@123',
      });
    expect(custReg.status).toBe(201);
    customerCookie = (custReg.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
    created.customerId = custReg.body?.data?.id || custReg.body?.customer?.id || null;

    const cat = await prisma.category.findFirst({ where: { isActive: true } });
    expect(cat).toBeTruthy();
    categoryId = cat.id;
  });

  afterAll(async () => {
    if (created.productIds.length > 0) {
      await prisma.cartItem.deleteMany({
        where: { productId: { in: created.productIds } },
      });
      await prisma.productImage.deleteMany({
        where: { productId: { in: created.productIds } },
      });
      await prisma.productVariant.deleteMany({
        where: { productId: { in: created.productIds } },
      });
      await prisma.product.deleteMany({
        where: { id: { in: created.productIds } },
      });
    }
    if (created.colorIds.length > 0) {
      await prisma.color.deleteMany({
        where: { id: { in: created.colorIds } },
      });
    }
    if (created.sizeIds.length > 0) {
      await prisma.size.deleteMany({
        where: { id: { in: created.sizeIds } },
      });
    }
    if (created.customerId) {
      await prisma.cart.deleteMany({ where: { customerId: created.customerId } });
      await prisma.customer.deleteMany({ where: { id: created.customerId } });
    }
  });

  let colorA;
  let colorB;
  let sizeS;
  let sizeCustom;
  let productId;
  let productSlug;
  let firstVariantId;

  it('creates custom colors and sizes (and deduplicates repeat names)', async () => {
    const resColA = await request(app)
      .post('/api/admin/colors')
      .set('Cookie', adminCookie)
      .send({ name: `SalmonQA ${suffix}`, hex: '#FA8072' });
    expect([200, 201]).toContain(resColA.status);
    colorA = resColA.body.data;
    created.colorIds.push(colorA.id);

    const resColDup = await request(app)
      .post('/api/admin/colors')
      .set('Cookie', adminCookie)
      .send({ name: `SalmonQA ${suffix}`, hex: '#FA8072' });
    expect(resColDup.status).toBe(200);
    expect(resColDup.body.data.id).toBe(colorA.id);

    const resColB = await request(app)
      .post('/api/admin/colors')
      .set('Cookie', adminCookie)
      .send({ name: `MidnightQA ${suffix}`, hex: '#111827' });
    expect([200, 201]).toContain(resColB.status);
    colorB = resColB.body.data;
    created.colorIds.push(colorB.id);

    const existingS = await prisma.size.findFirst({ where: { name: 'S' } });
    sizeS = existingS;
    if (!sizeS) {
      const rS = await request(app)
        .post('/api/admin/sizes')
        .set('Cookie', adminCookie)
        .send({ name: `S-${suffix}` });
      expect([200, 201]).toContain(rS.status);
      sizeS = rS.body.data;
      created.sizeIds.push(sizeS.id);
    }

    const rCustom = await request(app)
      .post('/api/admin/sizes')
      .set('Cookie', adminCookie)
      .send({ name: `Petite-${suffix}` });
    expect([200, 201]).toContain(rCustom.status);
    sizeCustom = rCustom.body.data;
    created.sizeIds.push(sizeCustom.id);

    const rCustomDup = await request(app)
      .post('/api/admin/sizes')
      .set('Cookie', adminCookie)
      .send({ name: `Petite-${suffix}` });
    expect(rCustomDup.status).toBe(200);
    expect(rCustomDup.body.data.id).toBe(sizeCustom.id);
  });

  it('rejects duplicate (color, size), negative stock, and duplicate variant SKU on product create', async () => {
    const dupComboRes = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name: `Invalid Dup Combo ${suffix}`,
        sku: `INV-DUP-${suffix}`,
        categoryId,
        basePrice: 4999,
        variants: [
          { colorId: colorA.id, sizeId: sizeS.id, sku: `V1-${suffix}`, stock: 5 },
          { colorId: colorA.id, sizeId: sizeS.id, sku: `V2-${suffix}`, stock: 8 },
        ],
      });
    expect(dupComboRes.status).toBe(400);

    const negStockRes = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name: `Invalid Neg Stock ${suffix}`,
        sku: `INV-NEG-${suffix}`,
        categoryId,
        basePrice: 4999,
        variants: [
          { colorId: colorA.id, sizeId: sizeS.id, sku: `V3-${suffix}`, stock: -2 },
        ],
      });
    expect(negStockRes.status).toBe(400);

    const dupSkuRes = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name: `Invalid Dup SKU ${suffix}`,
        sku: `INV-SKU-${suffix}`,
        categoryId,
        basePrice: 4999,
        variants: [
          { colorId: colorA.id, sizeId: sizeS.id, sku: `SAME-SKU-${suffix}`, stock: 4 },
          { colorId: colorB.id, sizeId: sizeS.id, sku: `same-sku-${suffix}`, stock: 7 },
        ],
      });
    expect(dupSkuRes.status).toBe(400);
  });

  it('creates multi-color, multi-size product with color-wise images and independent stocks', async () => {
    const baseSku = `MC-QA-${suffix}`;
    const res = await request(app)
      .post('/api/admin/products')
      .set('Cookie', adminCookie)
      .send({
        name: `QA Bridal Lehenga ${suffix}`,
        sku: baseSku,
        categoryId,
        basePrice: 12500,
        status: 'PUBLISHED',
        images: [
          {
            url: '/uploads/images/salmon-qa-main.jpg',
            colorId: colorA.id,
            isPrimary: true,
            displayOrder: 0,
          },
          {
            url: '/uploads/images/midnight-qa-main.jpg',
            colorId: colorB.id,
            isPrimary: false,
            displayOrder: 1,
          },
        ],
        variants: [
          { colorId: colorA.id, sizeId: sizeS.id, sku: `${baseSku}-SAL-S`, stock: 10 },
          { colorId: colorA.id, sizeId: sizeCustom.id, sku: `${baseSku}-SAL-P`, stock: 3 },
          { colorId: colorB.id, sizeId: sizeS.id, sku: `${baseSku}-MID-S`, stock: 0 },
        ],
      });

    expect(res.status).toBe(201);
    const p = res.body.data;
    productId = p.id;
    productSlug = p.slug;
    created.productIds.push(productId);
    expect(p.variants).toHaveLength(3);
    expect(p.images).toHaveLength(2);
    expect(p.images[0].colorId).toBe(colorA.id);
    expect(p.images[1].colorId).toBe(colorB.id);
    firstVariantId = p.variants.find((v) => v.colorId === colorB.id && v.sizeId === sizeS.id).id;
  });

  it('filters inventory by product, color, size, stockStatus, and search, and validates PATCH stock', async () => {
    const outRes = await request(app)
      .get('/api/admin/inventory')
      .set('Cookie', adminCookie)
      .query({ productId, stockStatus: 'OUT' });
    expect(outRes.status).toBe(200);
    expect(outRes.body.data.variants).toHaveLength(1);
    expect(outRes.body.data.variants[0].color.id).toBe(colorB.id);

    const lowRes = await request(app)
      .get('/api/admin/inventory')
      .set('Cookie', adminCookie)
      .query({ productId, colorId: colorA.id, sizeId: sizeCustom.id, stockStatus: 'LOW' });
    expect(lowRes.status).toBe(200);
    expect(lowRes.body.data.variants).toHaveLength(1);
    expect(lowRes.body.data.variants[0].stock).toBe(3);

    const badPatch = await request(app)
      .patch(`/api/admin/inventory/${firstVariantId}`)
      .set('Cookie', adminCookie)
      .send({ stock: -5 });
    expect(badPatch.status).toBe(400);

    const goodPatch = await request(app)
      .patch(`/api/admin/inventory/${firstVariantId}`)
      .set('Cookie', adminCookie)
      .send({ stock: 14 });
    expect(goodPatch.status).toBe(200);
    expect(goodPatch.body.data.stock).toBe(14);
  });

  it('serves storefront detail variants & attaches color-specific image to cart item', async () => {
    const detailRes = await request(app).get(`/api/products/${productSlug}`);
    expect(detailRes.status).toBe(200);
    const pd = detailRes.body.data;
    expect(pd.availableColors.map((c) => c.id)).toContain(colorB.id);
    expect(pd.availableSizes.map((s) => s.id)).toContain(sizeCustom.id);

    const cartRes = await request(app)
      .post('/api/cart/items')
      .set('Cookie', customerCookie)
      .send({
        productId,
        variantId: firstVariantId, // colorB variant
        quantity: 2,
      });
    expect([200, 201]).toContain(cartRes.status);
    const cartItem = cartRes.body.data.items.find((i) => i.variantId === firstVariantId);
    expect(cartItem).toBeTruthy();
    expect(cartItem.image).toBe('/uploads/images/midnight-qa-main.jpg');
  });
});
