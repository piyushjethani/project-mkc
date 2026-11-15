import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

describe('Phase 8: Storefront Public APIs & Content', () => {
  let sampleFestivalSlug = '';
  let sampleOccasionSlug = '';
  let sampleProductId = '';

  beforeAll(async () => {
    const fest = await prisma.festival.findFirst({ where: { isActive: true } });
    if (fest) sampleFestivalSlug = fest.slug;

    const occ = await prisma.occasion.findFirst({ where: { isActive: true } });
    if (occ) sampleOccasionSlug = occ.slug;

    const prod = await prisma.product.findFirst({ where: { status: 'PUBLISHED' } });
    if (prod) sampleProductId = prod.id;
  });

  it('GET /api/festivals should return active festival collections', async () => {
    const res = await request(app).get('/api/festivals');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('GET /api/festivals/:slug should return single festival details', async () => {
    if (!sampleFestivalSlug) return;
    const res = await request(app).get(`/api/festivals/${sampleFestivalSlug}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.slug).toBe(sampleFestivalSlug);
  });

  it('GET /api/occasions should return occasion edits', async () => {
    const res = await request(app).get('/api/occasions');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('GET /api/occasions/:slug should return single occasion details', async () => {
    if (!sampleOccasionSlug) return;
    const res = await request(app).get(`/api/occasions/${sampleOccasionSlug}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.slug).toBe(sampleOccasionSlug);
  });

  it('GET /api/videos should return active showcase videos', async () => {
    const res = await request(app).get('/api/videos');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('POST /api/enquiries should accept valid customer enquiry from Contact page', async () => {
    const res = await request(app).post('/api/enquiries').send({
      name: 'Ritu Varma',
      phone: '9811223344',
      email: 'ritu@example.com',
      message: 'Looking for a custom reception gown with hand embroidery.',
    });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Ritu Varma');
  });

  it('POST /api/reviews should accept product review in pending status', async () => {
    if (!sampleProductId) return;
    const res = await request(app).post('/api/reviews').send({
      productId: sampleProductId,
      customerName: 'Pooja Hegde',
      rating: 5,
      comment: 'Absolutely royal quality. The zardozi work is unmatched.',
    });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.isApproved).toBe(false);
  });

  it('GET /api/settings should return boutique information for footer and contact', async () => {
    const res = await request(app).get('/api/settings');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.shopName).toBe('Muskan Collection');
    expect(res.body.data.founderName).toBe('Piyush Jethani');
  });
});
