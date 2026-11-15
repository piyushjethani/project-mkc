import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Phase 4: Products API, Facets, Suggestions, PDP & Delivery Check', () => {
  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('Product Filtering, Search & Sorting', () => {
    it('should list published products with pagination metadata', async () => {
      const res = await request(app).get('/api/products?limit=6');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeLessThanOrEqual(6);
      expect(res.body.meta).toBeDefined();
      expect(res.body.meta.total).toBeGreaterThanOrEqual(20);
      expect(res.body.meta.page).toBe(1);
    });

    it('should filter products by category slug', async () => {
      const res = await request(app).get('/api/products?category=lehengas');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
      res.body.data.forEach((p) => {
        expect(p.category.slug).toBe('lehengas');
      });
    });

    it('should filter products by price range', async () => {
      const res = await request(app).get('/api/products?minPrice=100000&maxPrice=140000');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      res.body.data.forEach((p) => {
        const price = Number(p.basePrice);
        expect(price).toBeGreaterThanOrEqual(100000);
        expect(price).toBeLessThanOrEqual(140000);
      });
    });

    it('should sort products by price ascending', async () => {
      const res = await request(app).get('/api/products?sort=price_asc&limit=10');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const prices = res.body.data.map((p) => Number(p.basePrice));
      for (let i = 0; i < prices.length - 1; i++) {
        expect(prices[i]).toBeLessThanOrEqual(prices[i + 1]);
      }
    });

    it('should search products by keyword', async () => {
      const res = await request(app).get('/api/products?search=Sharara');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
    });
  });

  describe('Facets & Search Suggestions', () => {
    it('should return catalog facets with categories, colors, sizes, and priceRange', async () => {
      const res = await request(app).get('/api/products/facets');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.categories.length).toBeGreaterThan(0);
      expect(res.body.data.colors.length).toBeGreaterThan(0);
      expect(res.body.data.sizes.length).toBeGreaterThan(0);
      expect(res.body.data.priceRange.min).toBeGreaterThan(0);
      expect(res.body.data.priceRange.max).toBeGreaterThan(res.body.data.priceRange.min);
    });

    it('should return search suggestions for query "leh"', async () => {
      const res = await request(app).get('/api/products/search-suggestions?q=leh');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.products).toBeDefined();
    });
  });

  describe('Product Detail Page (Slug Lookup)', () => {
    it('should return complete product details with variants, colors, and related products', async () => {
      const res = await request(app).get('/api/products/ivory-embroidered-lehenga');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const product = res.body.data;
      expect(product.slug).toBe('ivory-embroidered-lehenga');
      expect(product.images.length).toBeGreaterThan(0);
      expect(product.variants.length).toBeGreaterThan(0);
      expect(product.availableColors.length).toBeGreaterThan(0);
      expect(product.availableSizes.length).toBeGreaterThan(0);
      expect(product.relatedProducts.length).toBeGreaterThan(0);
    });

    it('should return 404 for non-existent product slug', async () => {
      const res = await request(app).get('/api/products/non-existent-luxury-item');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Delivery PIN Code Serviceability Check', () => {
    it('should return serviceable response for valid 6-digit Indian PIN code', async () => {
      const res = await request(app).get('/api/delivery/check?pincode=400001');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.serviceable).toBe(true);
      expect(res.body.data.estimatedDays).toBeDefined();
      expect(res.body.data.standardShippingCharge).toBeDefined();
    });

    it('should reject invalid PIN code format', async () => {
      const res = await request(app).get('/api/delivery/check?pincode=ABC12');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });
});
