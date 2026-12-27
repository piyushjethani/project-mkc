import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import prisma from '../src/config/prisma.js';
import { generateToken } from '../src/utils/token.js';

const { default: app } = await import('../src/server.js');

describe('Private Customer Review Management System', () => {
  const rand = Date.now();
  let adminCookie = '';
  let custA;
  let custB;
  let custACookie = '';
  let category;
  let product;
  let orderA;
  let orderB;
  let createdReviewId = null;

  beforeAll(async () => {
    const adminLogin = await request(app).post('/api/admin/auth/login').send({
      email: process.env.ADMIN_EMAIL || 'admin@muskancollection.com',
      password: process.env.ADMIN_PASSWORD || 'ChangeThisNow!123',
    });
    expect(adminLogin.status).toBe(200);
    adminCookie = (adminLogin.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const regA = await request(app).post('/api/customer-auth/register').send({
      name: `Review Cust A ${rand}`,
      phone: `97${String(rand).slice(-7)}1`,
      email: `rev_a_${rand}@example.com`,
      password: 'Password@123',
    });
    expect(regA.status).toBe(201);
    custA = regA.body.data.customer;
    custACookie = (regA.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const regB = await request(app).post('/api/customer-auth/register').send({
      name: `Review Cust B ${rand}`,
      phone: `97${String(rand).slice(-7)}2`,
      email: `rev_b_${rand}@example.com`,
      password: 'Password@123',
    });
    expect(regB.status).toBe(201);
    custB = regB.body.data.customer;

    category = await prisma.category.findFirst({ where: { isActive: true } });
    product = await prisma.product.create({
      data: {
        name: `Private Review Saree ${rand}`,
        slug: `private-review-saree-${rand}`,
        sku: `MC-REV-${rand}`,
        basePrice: 4999,
        categoryId: category.id,
        status: 'PUBLISHED',
      },
    });

    orderA = await prisma.order.create({
      data: {
        orderNumber: `MC-REV-A-${rand}`,
        customerId: custA.id,
        customerName: custA.name,
        customerPhone: custA.phone,
        customerEmail: custA.email,
        shippingAddress: '123 Heritage Lane',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302001',
        subtotal: 4999,
        total: 4999,
        status: 'DELIVERED',
        items: {
          create: {
            productId: product.id,
            productName: product.name,
            productSku: product.sku,
            colorName: 'Crimson',
            sizeName: 'Free',
            unitPrice: 4999,
            quantity: 1,
            subtotal: 4999,
          },
        },
      },
    });

    orderB = await prisma.order.create({
      data: {
        orderNumber: `MC-REV-B-${rand}`,
        customerId: custB.id,
        customerName: custB.name,
        customerPhone: custB.phone,
        shippingAddress: '456 Royal Road',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302001',
        subtotal: 4999,
        total: 4999,
        status: 'DELIVERED',
        items: {
          create: {
            productId: product.id,
            productName: product.name,
            productSku: product.sku,
            colorName: 'Crimson',
            sizeName: 'Free',
            unitPrice: 4999,
            quantity: 1,
            subtotal: 4999,
          },
        },
      },
    });
  });

  afterAll(async () => {
    if (createdReviewId) {
      await prisma.review.delete({ where: { id: createdReviewId } }).catch(() => {});
    }
    if (orderA?.id) await prisma.order.delete({ where: { id: orderA.id } }).catch(() => {});
    if (orderB?.id) await prisma.order.delete({ where: { id: orderB.id } }).catch(() => {});
    if (product?.id) await prisma.product.delete({ where: { id: product.id } }).catch(() => {});
    if (custA?.id) await prisma.customer.delete({ where: { id: custA.id } }).catch(() => {});
    if (custB?.id) await prisma.customer.delete({ where: { id: custB.id } }).catch(() => {});
    await prisma.$disconnect();
  });

  it('rejects unauthenticated review submission, non-delivered orders, and cross-customer order IDOR', async () => {
    const unauth = await request(app).post('/api/reviews').send({
      orderId: orderA.id,
      productId: product.id,
      rating: 5,
      comment: 'Great quality!',
    });
    expect(unauth.status).toBe(401);

    // Temporarily mark orderA as CONFIRMED (not delivered) -> must reject with 400
    await prisma.order.update({ where: { id: orderA.id }, data: { status: 'CONFIRMED' } });
    try {
      const notDelivered = await request(app)
        .post('/api/reviews')
        .set('Cookie', custACookie)
        .send({
          orderId: orderA.id,
          productId: product.id,
          rating: 5,
          comment: 'Trying before delivery!',
        });
      expect(notDelivered.status).toBe(400);
    } finally {
      await prisma.order.update({ where: { id: orderA.id }, data: { status: 'DELIVERED' } });
    }

    const idorRes = await request(app)
      .post('/api/reviews')
      .set('Cookie', custACookie)
      .send({
        orderId: orderB.id,
        productId: product.id,
        rating: 5,
        comment: 'Trying to review another customer order',
      });
    expect(idorRes.status).toBe(403);
  });

  it('submits private review for own order, prevents duplicates, and never exposes on public product API', async () => {
    const createRes = await request(app)
      .post('/api/reviews')
      .set('Cookie', custACookie)
      .send({
        orderId: orderA.id,
        productId: product.id,
        rating: 5,
        comment: 'Exquisite handwork and rich fabric finish!',
        images: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'],
      });
    expect(createRes.status).toBe(201);
    createdReviewId = createRes.body.data.id;
    expect(createRes.body.data.status).toBe('NEW');

    // Duplicate prevention
    const dupRes = await request(app)
      .post('/api/reviews')
      .set('Cookie', custACookie)
      .send({
        orderId: orderA.id,
        productId: product.id,
        rating: 4,
        comment: 'Duplicate attempt',
      });
    expect(dupRes.status).toBe(409);

    // My Orders review status endpoint
    const myRes = await request(app).get('/api/reviews/my').set('Cookie', custACookie);
    expect(myRes.status).toBe(200);
    expect(myRes.body.data.reviews.some((r) => r.orderId === orderA.id && r.productId === product.id)).toBe(true);

    // Public product API must NEVER expose reviews
    const pubRes = await request(app).get(`/api/products/${product.slug}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.reviews).toBeUndefined();
  });

  it('blocks customers from admin review APIs and allows full admin review lifecycle', async () => {
    const custAdminAttempt = await request(app)
      .get('/api/admin/reviews')
      .set('Cookie', custACookie);
    expect([401, 403]).toContain(custAdminAttempt.status);

    const listRes = await request(app)
      .get(`/api/admin/reviews?status=NEW&search=${encodeURIComponent(orderA.orderNumber)}`)
      .set('Cookie', adminCookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.reviews.length).toBe(1);
    expect(listRes.body.data.reviews[0].isApproved).toBe(false);
    expect(listRes.body.data.summary.newCount).toBeGreaterThanOrEqual(1);

    const viewedRes = await request(app)
      .patch(`/api/admin/reviews/${createdReviewId}`)
      .set('Cookie', adminCookie)
      .send({ status: 'VIEWED' });
    expect(viewedRes.status).toBe(200);
    expect(viewedRes.body.data.status).toBe('VIEWED');
    expect(viewedRes.body.data.isApproved).toBe(false);

    const replyRes = await request(app)
      .patch(`/api/admin/reviews/${createdReviewId}`)
      .set('Cookie', adminCookie)
      .send({
        adminNotes: 'VIP bridal patron',
        adminReply: 'Thanked customer via concierge WhatsApp.',
      });
    expect(replyRes.status).toBe(200);
    expect(replyRes.body.data.status).toBe('RESPONDED');

    const archRes = await request(app)
      .patch(`/api/admin/reviews/${createdReviewId}`)
      .set('Cookie', adminCookie)
      .send({ status: 'ARCHIVED' });
    expect(archRes.status).toBe(200);
    expect(archRes.body.data.status).toBe('ARCHIVED');

    const delRes = await request(app)
      .delete(`/api/admin/reviews/${createdReviewId}`)
      .set('Cookie', adminCookie);
    expect(delRes.status).toBe(200);
    createdReviewId = null;
  });
});
