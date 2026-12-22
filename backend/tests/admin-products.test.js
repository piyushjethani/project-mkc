import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Phase 6: Admin Dashboard, Media, Products & Inventory CRUD', () => {
  let adminCookie;
  let testCategoryId;
  let testColorId;
  let testSizeId;
  let createdProductId;
  let createdVariantId;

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
    expect(adminCookie).toBeDefined();

    // 2. Fetch seed metadata IDs for category, color, size
    const category = await prisma.category.findFirst();
    const color = await prisma.color.findFirst();
    const size = await prisma.size.findFirst();

    testCategoryId = category.id;
    testColorId = color.id;
    testSizeId = size.id;
  });

  afterAll(async () => {
    // Cleanup created test product if any
    if (createdProductId) {
      await prisma.productVariant.deleteMany({ where: { productId: createdProductId } });
      await prisma.productImage.deleteMany({ where: { productId: createdProductId } });
      await prisma.product.deleteMany({ where: { id: createdProductId } });
    }
    await prisma.$disconnect();
  });

  describe('Admin Security & Protection', () => {
    it('should reject unauthenticated access to admin products', async () => {
      const res = await request(app).get('/api/admin/products');
      expect(res.status).toBe(401);
    });

    it('should reject unauthenticated access to dashboard stats', async () => {
      const res = await request(app).get('/api/admin/dashboard/stats');
      expect(res.status).toBe(401);
    });
  });

  describe('Dashboard Analytics (GET /api/admin/dashboard/stats)', () => {
    it('should retrieve dashboard summary stats and 30-day timeline', async () => {
      const res = await request(app)
        .get('/api/admin/dashboard/stats')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.summary).toBeDefined();
      expect(res.body.data.summary.totalProducts).toBeGreaterThan(0);
      expect(res.body.data.summary.totalCategories).toBeGreaterThan(0);
      expect(Array.isArray(res.body.data.chartData)).toBe(true);
      expect(res.body.data.chartData.length).toBe(30);
      expect(Array.isArray(res.body.data.topProducts)).toBe(true);
    });
  });

  describe('Cloudinary Signed Uploads (POST /api/admin/media/signature)', () => {
    it('should generate valid upload signature and parameters for Cloudinary', async () => {
      const res = await request(app)
        .post('/api/admin/media/signature')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.signature).toBeDefined();
      expect(res.body.data.timestamp).toBeDefined();
      expect(res.body.data.apiKey).toBe(process.env.CLOUDINARY_API_KEY);
      expect(res.body.data.cloudName).toBe('muskancollection');
      expect(res.body.data.folder).toBe('muskancollection');
    });
  });

  describe('Product Creation & Multi-Variant Management', () => {
    it('should create a luxury product with variants, images and pricing', async () => {
      const uniqueSku = `TEST-LEH-${Date.now().toString().slice(-6)}`;
      const payload = {
        name: 'Zardozi Velvet Royal Bridal Lehenga',
        sku: uniqueSku,
        categoryId: testCategoryId,
        shortDescription: 'Exquisite hand-zardozi velvet lehenga for royal brides.',
        description: 'Crafted with antique gold dabka and resham embroidery over pure micro velvet.',
        fabric: 'Pure Silk Velvet',
        embroidery: 'Hand Zardozi with Swarovski Crystals',
        careInstructions: 'Strictly dry clean only. Preserve in muslin pouch.',
        basePrice: 195000,
        discountType: 'NONE',
        status: 'PUBLISHED',
        isNew: true,
        isFeatured: true,
        images: [
          {
            url: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?q=80&w=1200',
            altText: 'Front View',
            isPrimary: true,
            displayOrder: 0,
            colorId: testColorId,
          },
          {
            url: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?q=80&w=1200',
            altText: 'Embroidery Detail',
            isPrimary: false,
            displayOrder: 1,
            colorId: testColorId,
          },
        ],
        variants: [
          {
            sku: `${uniqueSku}-M`,
            colorId: testColorId,
            sizeId: testSizeId,
            stock: 5,
            priceOverride: 195000,
          },
        ],
      };

      const res = await request(app)
        .post('/api/admin/products')
        .set('Cookie', adminCookie)
        .send(payload);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBeDefined();
      expect(res.body.data.name).toBe(payload.name);

      createdProductId = res.body.data.id;

      // Verify in DB with relations
      const inDb = await prisma.product.findUnique({
        where: { id: createdProductId },
        include: { images: true, variants: true },
      });

      expect(inDb.images.length).toBe(2);
      expect(inDb.variants.length).toBe(1);
      expect(inDb.variants[0].stock).toBe(5);

      createdVariantId = inDb.variants[0].id;
    });

    it('should list the newly created product in admin products query', async () => {
      const res = await request(app)
        .get('/api/admin/products?search=Zardozi')
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
      const found = res.body.data.find((p) => p.id === createdProductId);
      expect(found).toBeDefined();
      expect(found.totalStock).toBe(5);
    });

    it('should get complete product details by ID', async () => {
      const res = await request(app)
        .get(`/api/admin/products/${createdProductId}`)
        .set('Cookie', adminCookie);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(createdProductId);
      expect(res.body.data.variants.length).toBe(1);
      expect(res.body.data.images.length).toBe(2);
    });

    it('should update product details and base price', async () => {
      const res = await request(app)
        .put(`/api/admin/products/${createdProductId}`)
        .set('Cookie', adminCookie)
        .send({
          name: 'Zardozi Velvet Royal Bridal Lehenga - Updated Edition',
          basePrice: 210000,
          isTrending: true,
        });

      expect(res.status).toBe(200);
      expect(res.body.data.name).toContain('Updated Edition');
      expect(Number(res.body.data.basePrice)).toBe(210000);
      expect(res.body.data.isTrending).toBe(true);
    });

    it('should enforce max 5 images and save 1 product video on update', async () => {
      // Send 7 images (should be capped at 5) and 1 video
      const res = await request(app)
        .put(`/api/admin/products/${createdProductId}`)
        .set('Cookie', adminCookie)
        .send({
          images: [
            { url: 'https://images.unsplash.com/img1.jpg', isPrimary: true },
            { url: 'https://images.unsplash.com/img2.jpg', isPrimary: false },
            { url: 'https://images.unsplash.com/img3.jpg', isPrimary: false },
            { url: 'https://images.unsplash.com/img4.jpg', isPrimary: false },
            { url: 'https://images.unsplash.com/img5.jpg', isPrimary: false },
            { url: 'https://images.unsplash.com/img6.jpg', isPrimary: false },
            { url: 'https://images.unsplash.com/img7.jpg', isPrimary: false },
          ],
          videos: [
            { url: 'https://assets.mixkit.co/videos/preview/mixkit-fashion-model-in-couture-41551-large.mp4', title: 'Runway Drape' },
          ],
        });

      expect(res.status).toBe(200);

      // Verify in DB
      const inDb = await prisma.product.findUnique({
        where: { id: createdProductId },
        include: { images: true, videos: true },
      });

      expect(inDb.images.length).toBe(5); // Capped at max 5 images
      expect(inDb.videos.length).toBe(1); // 1 video option saved
      expect(inDb.videos[0].url).toContain('mixkit-fashion-model');
    });

    it('should quick-update variant inventory stock via PATCH /api/admin/inventory/:variantId', async () => {
      const res = await request(app)
        .patch(`/api/admin/inventory/${createdVariantId}`)
        .set('Cookie', adminCookie)
        .send({ stock: 12 });

      expect(res.status).toBe(200);
      expect(res.body.data.stock).toBe(12);

      const updatedVariant = await prisma.productVariant.findUnique({
        where: { id: createdVariantId },
      });
      expect(updatedVariant.stock).toBe(12);
    });

    it('should soft-delete product and ensure it disappears from public storefront', async () => {
      const deleteRes = await request(app)
        .delete(`/api/admin/products/${createdProductId}`)
        .set('Cookie', adminCookie);

      expect(deleteRes.status).toBe(200);

      // Verify soft delete in DB
      const softDeleted = await prisma.product.findUnique({
        where: { id: createdProductId },
      });
      expect(softDeleted.deletedAt).toBeDefined();
      expect(softDeleted.status).toBe('DRAFT');

      // Verify public API returns 404
      const publicRes = await request(app).get(`/api/products/${softDeleted.slug}`);
      expect(publicRes.status).toBe(404);
    });
  });
});
