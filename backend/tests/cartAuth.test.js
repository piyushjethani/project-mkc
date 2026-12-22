import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';
import { generateToken } from '../src/utils/token.js';

describe('Authenticated Add to Cart Flow & API Security', () => {
  const uniqueSuffix = Date.now().toString().slice(-6);
  let category;
  let color;
  let size;
  let product;
  let variant;
  let customerA;
  let customerB;
  let tokenA;
  let tokenB;

  beforeAll(async () => {
    category = await prisma.category.create({
      data: {
        name: `Test Cart Cat ${uniqueSuffix}`,
        slug: `test-cart-cat-${uniqueSuffix}`,
      },
    });

    color = await prisma.color.create({
      data: {
        name: `Cart Crimson ${uniqueSuffix}`,
        hex: '#C2185B',
      },
    });

    size = await prisma.size.create({
      data: {
        name: `M-${uniqueSuffix}`,
        displayOrder: 999,
      },
    });

    product = await prisma.product.create({
      data: {
        name: `Royal Test Lehenga ${uniqueSuffix}`,
        slug: `royal-test-lehenga-${uniqueSuffix}`,
        sku: `RTL-${uniqueSuffix}`,
        basePrice: 12000,
        discountType: 'PERCENT',
        discountValue: 10,
        status: 'PUBLISHED',
        categoryId: category.id,
      },
    });

    variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        colorId: color.id,
        sizeId: size.id,
        sku: `RTL-${uniqueSuffix}-M`,
        stock: 5,
      },
    });

    customerA = await prisma.customer.create({
      data: {
        name: 'Aarohi Customer',
        email: `aarohi-${uniqueSuffix}@example.com`,
        phone: `98${uniqueSuffix}11`.slice(0, 10),
      },
    });

    customerB = await prisma.customer.create({
      data: {
        name: 'Meera Customer',
        email: `meera-${uniqueSuffix}@example.com`,
        phone: `97${uniqueSuffix}22`.slice(0, 10),
      },
    });

    tokenA = generateToken({ id: customerA.id, type: 'CUSTOMER' });
    tokenB = generateToken({ id: customerB.id, type: 'CUSTOMER' });
  });

  afterAll(async () => {
    if (customerA?.id) {
      await prisma.cart.deleteMany({ where: { customerId: customerA.id } });
      await prisma.customer.delete({ where: { id: customerA.id } }).catch(() => {});
    }
    if (customerB?.id) {
      await prisma.cart.deleteMany({ where: { customerId: customerB.id } });
      await prisma.customer.delete({ where: { id: customerB.id } }).catch(() => {});
    }
    if (variant?.id) await prisma.productVariant.delete({ where: { id: variant.id } }).catch(() => {});
    if (product?.id) await prisma.product.delete({ where: { id: product.id } }).catch(() => {});
    if (size?.id) await prisma.size.delete({ where: { id: size.id } }).catch(() => {});
    if (color?.id) await prisma.color.delete({ where: { id: color.id } }).catch(() => {});
    if (category?.id) await prisma.category.delete({ where: { id: category.id } }).catch(() => {});
    await prisma.$disconnect();
  });

  it('rejects unauthenticated guest requests on all cart endpoints with 401', async () => {
    const getRes = await request(app).get('/api/cart');
    expect(getRes.status).toBe(401);

    const postRes = await request(app)
      .post('/api/cart/items')
      .send({ variantId: variant.id, productId: product.id, quantity: 1 });
    expect(postRes.status).toBe(401);

    const patchRes = await request(app)
      .patch(`/api/cart/items/${variant.id}`)
      .send({ quantity: 2 });
    expect(patchRes.status).toBe(401);

    const delItemRes = await request(app).delete(`/api/cart/items/${variant.id}`);
    expect(delItemRes.status).toBe(401);

    const clearRes = await request(app).delete('/api/cart');
    expect(clearRes.status).toBe(401);
  });

  it('adds product for authenticated user, merges duplicate variant quantities, and computes discounted price', async () => {
    const firstAdd = await request(app)
      .post('/api/cart/items')
      .set('Cookie', [`customer_token=${tokenA}`])
      .send({ variantId: variant.id, productId: product.id, quantity: 2 });

    expect(firstAdd.status).toBe(201);
    expect(firstAdd.body.data.items).toHaveLength(1);
    expect(firstAdd.body.data.items[0].quantity).toBe(2);
    expect(firstAdd.body.data.items[0].price).toBe(10800); // 10% off 12000
    expect(firstAdd.body.data.totalItems).toBe(2);

    // Second add of the exact same variant merges quantity instead of creating duplicate row
    const secondAdd = await request(app)
      .post('/api/cart/items')
      .set('Cookie', [`customer_token=${tokenA}`])
      .send({ variantId: variant.id, productId: product.id, quantity: 2 });

    expect(secondAdd.status).toBe(200);
    expect(secondAdd.body.data.mergedExisting).toBe(true);
    expect(secondAdd.body.data.items).toHaveLength(1);
    expect(secondAdd.body.data.items[0].quantity).toBe(4);
    expect(secondAdd.body.data.subtotal).toBe(43200);
  });

  it('isolates cart data strictly per authenticated user and supports update/remove/clear', async () => {
    const userBGet = await request(app)
      .get('/api/cart')
      .set('Cookie', [`customer_token=${tokenB}`]);
    expect(userBGet.status).toBe(200);
    expect(userBGet.body.data.items).toHaveLength(0);

    const userAPatch = await request(app)
      .patch(`/api/cart/items/${variant.id}`)
      .set('Cookie', [`customer_token=${tokenA}`])
      .send({ quantity: 3 });
    expect(userAPatch.status).toBe(200);
    expect(userAPatch.body.data.items[0].quantity).toBe(3);

    const userARemove = await request(app)
      .delete(`/api/cart/items/${variant.id}`)
      .set('Cookie', [`customer_token=${tokenA}`]);
    expect(userARemove.status).toBe(200);
    expect(userARemove.body.data.items).toHaveLength(0);
  });
});
