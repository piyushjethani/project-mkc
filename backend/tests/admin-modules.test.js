import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Phase 7: Admin Management Modules (Orders, Customers, Enquiries, Coupons, Banners, Videos, Curation, Reviews)', () => {
  let adminCookie;
  let testOrderId;
  let testCustomerId;
  let testVariantId;
  let initialVariantStock;

  beforeAll(async () => {
    // 1. Authenticate as Super Admin
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: process.env.SEED_ADMIN_EMAIL || 'admin@muskancollection.com',
        password: process.env.SEED_ADMIN_PASSWORD || 'ChangeThisNow!123',
      });

    expect(loginRes.status).toBe(200);
    adminCookie = loginRes.headers['set-cookie'];

    // 2. Fetch or create a test order
    const order = await prisma.order.findFirst({
      include: { items: true, customer: true },
    });

    if (order) {
      testOrderId = order.id;
      testCustomerId = order.customerId;
      testVariantId = order.items[0]?.variantId;
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('Orders Flow & Stock Restoration on Cancellation', () => {
    it('should list admin orders with filters and summary', async () => {
      const res = await request(app)
        .get('/api/admin/orders')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta.total).toBeGreaterThan(0);
    });

    it('should get full order details by ID', async () => {
      const res = await request(app)
        .get(`/api/admin/orders/${testOrderId}`)
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(testOrderId);
      expect(Array.isArray(res.body.data.items)).toBe(true);
      expect(Array.isArray(res.body.data.statusHistory)).toBe(true);
    });

    it('should update tracking details and set status to DISPATCHED', async () => {
      const res = await request(app)
        .patch(`/api/admin/orders/${testOrderId}/tracking`)
        .set('Cookie', adminCookie)
        .send({
          courier: 'Blue Dart Luxury Express',
          trackingNumber: 'BD-8899112233',
          trackingUrl: 'https://bluedart.com/track/BD-8899112233',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.courier).toBe('Blue Dart Luxury Express');
      expect(res.body.data.trackingNumber).toBe('BD-8899112233');
      expect(res.body.data.status).toBe('DISPATCHED');
    });

    it('should update internal notes for boutique staff', async () => {
      const res = await request(app)
        .patch(`/api/admin/orders/${testOrderId}/notes`)
        .set('Cookie', adminCookie)
        .send({
          internalNotes: 'Customer requested complimentary organza dupatta packing.',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.internalNotes).toContain('complimentary organza dupatta');
    });

    it('should transition status to CANCELLED and restore variant stock', async () => {
      if (!testVariantId) return;

      const variantBefore = await prisma.productVariant.findUnique({
        where: { id: testVariantId },
      });
      initialVariantStock = variantBefore.stock;

      const res = await request(app)
        .patch(`/api/admin/orders/${testOrderId}/status`)
        .set('Cookie', adminCookie)
        .send({
          status: 'CANCELLED',
          notes: 'Customer requested cancellation before courier pickup.',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');

      const variantAfter = await prisma.productVariant.findUnique({
        where: { id: testVariantId },
      });
      expect(variantAfter.stock).toBeGreaterThan(initialVariantStock);
    });
  });

  describe('Customer Directory (GET /api/admin/customers)', () => {
    it('should list customers with total orders count and spend metric', async () => {
      const res = await request(app)
        .get('/api/admin/customers')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data[0].phone).toBeDefined();
    });

    it('should get customer profile with orders history by ID', async () => {
      if (!testCustomerId) return;

      const res = await request(app)
        .get(`/api/admin/customers/${testCustomerId}`)
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(testCustomerId);
      expect(Array.isArray(res.body.data.orders)).toBe(true);
    });
  });

  describe('Enquiries Management CRUD', () => {
    let createdEnquiryId;

    it('should allow public submission of boutique enquiry (POST /api/enquiries)', async () => {
      const res = await request(app)
        .post('/api/enquiries')
        .send({
          name: 'Pooja Verma',
          phone: '9820011223',
          email: 'pooja.verma@example.com',
          message: 'Interested in bridal lehenga customization for December wedding.',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.id).toBeDefined();
      createdEnquiryId = res.body.data.id;
    });

    it('should list enquiries in admin view (GET /api/admin/enquiries)', async () => {
      const res = await request(app)
        .get('/api/admin/enquiries')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.data.some((e) => e.id === createdEnquiryId)).toBe(true);
    });

    it('should update enquiry status and internal notes', async () => {
      const res = await request(app)
        .patch(`/api/admin/enquiries/${createdEnquiryId}`)
        .set('Cookie', adminCookie)
        .send({
          status: 'CONTACTED',
          internalNotes: 'Contacted on WhatsApp; shared lookbook PDF.',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CONTACTED');
      expect(res.body.data.internalNotes).toContain('lookbook PDF');
    });

    it('should delete enquiry (DELETE /api/admin/enquiries/:id)', async () => {
      const res = await request(app)
        .delete(`/api/admin/enquiries/${createdEnquiryId}`)
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
    });
  });

  describe('Coupons Management CRUD', () => {
    let testCouponId;
    const testCode = `DIWALI${Date.now().toString().slice(-4)}`;

    it('should create a new boutique coupon', async () => {
      const res = await request(app)
        .post('/api/admin/coupons')
        .set('Cookie', adminCookie)
        .send({
          code: testCode,
          description: 'Special festive celebration discount',
          discountType: 'PERCENT',
          discountValue: 15,
          minOrderAmount: 30000,
          maxDiscountAmount: 20000,
          usageLimit: 100,
          perCustomerLimit: 1,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.code).toBe(testCode);
      testCouponId = res.body.data.id;
    });

    it('should list all coupons in admin view', async () => {
      const res = await request(app)
        .get('/api/admin/coupons')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.data.some((c) => c.id === testCouponId)).toBe(true);
    });

    it('should update coupon details', async () => {
      const res = await request(app)
        .put(`/api/admin/coupons/${testCouponId}`)
        .set('Cookie', adminCookie)
        .send({
          discountValue: 20,
        });

      expect(res.status).toBe(200);
      expect(Number(res.body.data.discountValue)).toBe(20);
    });

    it('should delete coupon', async () => {
      const res = await request(app)
        .delete(`/api/admin/coupons/${testCouponId}`)
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
    });
  });

  describe('Banners Management CRUD', () => {
    let testBannerId;

    it('should create a promotional banner', async () => {
      const res = await request(app)
        .post('/api/admin/banners')
        .set('Cookie', adminCookie)
        .send({
          title: 'Royal Bridal Haute Couture 2026',
          subtitle: 'Discover hand-embroidered heritage silks',
          imageUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b',
          ctaText: 'Explore Couture',
          ctaUrl: '/collections/lehengas',
          displayOrder: 1,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.title).toContain('Royal Bridal');
      testBannerId = res.body.data.id;
    });

    it('should list banners in admin view', async () => {
      const res = await request(app)
        .get('/api/admin/banners')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.data.some((b) => b.id === testBannerId)).toBe(true);
    });

    it('should update and delete banner', async () => {
      const updateRes = await request(app)
        .put(`/api/admin/banners/${testBannerId}`)
        .set('Cookie', adminCookie)
        .send({ title: 'Updated Royal Bridal Haute Couture 2026' });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.title).toContain('Updated');

      const delRes = await request(app)
        .delete(`/api/admin/banners/${testBannerId}`)
        .set('Cookie', adminCookie);

      expect(delRes.status).toBe(200);
    });
  });

  describe('Videos Management CRUD', () => {
    let testVideoId;

    it('should create a showcase video reel', async () => {
      const res = await request(app)
        .post('/api/admin/videos')
        .set('Cookie', adminCookie)
        .send({
          title: 'Behind the Seams: Zardozi Atelier Craft',
          videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-fashion-model-in-studio-41551-large.mp4',
          thumbnailUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b',
          displayOrder: 1,
        });

      expect(res.status).toBe(201);
      testVideoId = res.body.data.id;
    });

    it('should list videos in admin view', async () => {
      const res = await request(app)
        .get('/api/admin/videos')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.data.some((v) => v.id === testVideoId)).toBe(true);
    });

    it('should delete video', async () => {
      const res = await request(app)
        .delete(`/api/admin/videos/${testVideoId}`)
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
    });
  });

  describe('Customer Reviews Moderation CRUD', () => {
    let testReviewId;
    let productId;

    beforeAll(async () => {
      const p = await prisma.product.findFirst();
      productId = p.id;
    });

    it('should allow customer to submit a review (POST /api/reviews)', async () => {
      const res = await request(app)
        .post('/api/reviews')
        .send({
          productId,
          customerName: 'Meera Kapoor',
          customerPhone: '9890146340',
          rating: 5,
          comment: 'The zardozi work on my bridal lehenga was breathtaking! Thank you Piyush ji!',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.isApproved).toBe(false); // Default pending moderation
      testReviewId = res.body.data.id;
    });

    it('should list reviews in admin view (GET /api/admin/reviews)', async () => {
      const res = await request(app)
        .get('/api/admin/reviews')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.data.some((r) => r.id === testReviewId)).toBe(true);
    });

    it('should approve review (PATCH /api/admin/reviews/:id)', async () => {
      const res = await request(app)
        .patch(`/api/admin/reviews/${testReviewId}`)
        .set('Cookie', adminCookie)
        .send({ isApproved: true });

      expect(res.status).toBe(200);
      expect(res.body.data.isApproved).toBe(true);
    });

    it('should delete review (DELETE /api/admin/reviews/:id)', async () => {
      const res = await request(app)
        .delete(`/api/admin/reviews/${testReviewId}`)
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
    });
  });

  describe('Color Swatch Management (POST /api/admin/colors)', () => {
    let testColorId;

    it('should create a custom color type manually', async () => {
      const res = await request(app)
        .post('/api/admin/colors')
        .set('Cookie', adminCookie)
        .send({
          name: 'Lavender Mist',
          hex: '#E6E6FA',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Lavender Mist');
      expect(res.body.data.hex).toBe('#E6E6FA');
      testColorId = res.body.data.id;
    });

    it('should list the new color in public GET /api/colors', async () => {
      const res = await request(app).get('/api/colors');
      expect(res.status).toBe(200);
      expect(res.body.data.some((c) => c.name === 'Lavender Mist')).toBe(true);
    });

    afterAll(async () => {
      if (testColorId) {
        await prisma.color.delete({ where: { id: testColorId } }).catch(() => {});
      }
    });
  });

  describe('Celebrity Looks (In MC) CRUD', () => {
    let testLookId;

    it('should create a celebrity look (POST /api/admin/celebrity-looks)', async () => {
      const res = await request(app)
        .post('/api/admin/celebrity-looks')
        .set('Cookie', adminCookie)
        .send({
          celebrity: 'DEEPIKA PADUKONE',
          caption: 'Royal Zardozi Velvet Ensemble',
          tag: 'Couture Special',
          imageUrl: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67',
          displayOrder: 99,
          isActive: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.celebrity).toBe('DEEPIKA PADUKONE');
      testLookId = res.body.data.id;
    });

    it('should list celebrity looks in public GET /api/celebrity-looks', async () => {
      const res = await request(app).get('/api/celebrity-looks');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.some((l) => l.id === testLookId)).toBe(true);
    });

    it('should list all celebrity looks in admin GET /api/admin/celebrity-looks', async () => {
      const res = await request(app)
        .get('/api/admin/celebrity-looks')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.some((l) => l.id === testLookId)).toBe(true);
    });

    it('should update celebrity look (PUT /api/admin/celebrity-looks/:id)', async () => {
      const res = await request(app)
        .put(`/api/admin/celebrity-looks/${testLookId}`)
        .set('Cookie', adminCookie)
        .send({
          caption: 'Updated Royal Zardozi Velvet Ensemble',
          isActive: false,
        });

      expect(res.status).toBe(200);
      expect(res.body.data.caption).toBe('Updated Royal Zardozi Velvet Ensemble');
      expect(res.body.data.isActive).toBe(false);
    });

    it('should exclude inactive look from public GET /api/celebrity-looks', async () => {
      const res = await request(app).get('/api/celebrity-looks');
      expect(res.status).toBe(200);
      expect(res.body.data.some((l) => l.id === testLookId)).toBe(false);
    });

    it('should delete celebrity look (DELETE /api/admin/celebrity-looks/:id)', async () => {
      const res = await request(app)
        .delete(`/api/admin/celebrity-looks/${testLookId}`)
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
    });
  });

  describe('Upcoming Video Section CRUD', () => {
    let testUpcomingId;

    it('should create an upcoming video (POST /api/admin/upcoming-videos)', async () => {
      const res = await request(app)
        .post('/api/admin/upcoming-videos')
        .set('Cookie', adminCookie)
        .send({
          title: 'AURA 2026',
          subtitle: 'The modern bridal couture unveiling',
          badge: 'TEASER',
          videoUrl: 'https://res.cloudinary.com/demo/video/upload/sample.mp4',
          ctaText: 'EXPLORE TEASER',
          ctaUrl: '/collections',
          displayOrder: 1,
          isActive: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toBe('AURA 2026');
      testUpcomingId = res.body.data.id;
    });

    it('should list upcoming videos in public GET /api/upcoming-videos', async () => {
      const res = await request(app).get('/api/upcoming-videos');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.some((v) => v.id === testUpcomingId)).toBe(true);
    });

    it('should list upcoming videos in admin GET /api/admin/upcoming-videos', async () => {
      const res = await request(app)
        .get('/api/admin/upcoming-videos')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.data.some((v) => v.id === testUpcomingId)).toBe(true);
    });

    it('should update upcoming video (PUT /api/admin/upcoming-videos/:id)', async () => {
      const res = await request(app)
        .put(`/api/admin/upcoming-videos/${testUpcomingId}`)
        .set('Cookie', adminCookie)
        .send({
          title: 'UPDATED AURA 2026',
          isActive: false,
        });

      expect(res.status).toBe(200);
      expect(res.body.data.title).toBe('UPDATED AURA 2026');
      expect(res.body.data.isActive).toBe(false);
    });

    it('should exclude inactive video from public GET /api/upcoming-videos', async () => {
      const res = await request(app).get('/api/upcoming-videos');
      expect(res.status).toBe(200);
      expect(res.body.data.some((v) => v.id === testUpcomingId)).toBe(false);
    });

    it('should delete upcoming video (DELETE /api/admin/upcoming-videos/:id)', async () => {
      const res = await request(app)
        .delete(`/api/admin/upcoming-videos/${testUpcomingId}`)
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
    });
  });
});
