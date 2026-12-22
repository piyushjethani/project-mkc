import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';
import { generateToken } from '../src/utils/token.js';

describe('Dynamic About Us CMS & Admin Permissions', () => {
  const uniqueSuffix = Date.now().toString().slice(-6);
  let testAdmin;
  let adminToken;
  let createdSectionId;
  let duplicatedSectionId;
  let createdMediaId;
  let createdPillarId;
  let createdMilestoneId;
  let createdValueId;

  beforeAll(async () => {
    testAdmin = await prisma.admin.create({
      data: {
        email: `about-admin-${uniqueSuffix}@example.com`,
        passwordHash: 'not-used-for-jwt',
        name: 'About CMS Admin',
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    });
    adminToken = generateToken({ id: testAdmin.id, role: 'SUPER_ADMIN' });
  });

  afterAll(async () => {
    if (createdValueId) await prisma.aboutBrandValue.delete({ where: { id: createdValueId } }).catch(() => {});
    if (createdMilestoneId) await prisma.aboutJourneyMilestone.delete({ where: { id: createdMilestoneId } }).catch(() => {});
    if (createdPillarId) await prisma.aboutPillar.delete({ where: { id: createdPillarId } }).catch(() => {});
    if (createdMediaId) await prisma.aboutSectionMedia.delete({ where: { id: createdMediaId } }).catch(() => {});
    if (duplicatedSectionId) await prisma.aboutSection.delete({ where: { id: duplicatedSectionId } }).catch(() => {});
    if (createdSectionId) await prisma.aboutSection.delete({ where: { id: createdSectionId } }).catch(() => {});
    if (testAdmin?.id) await prisma.admin.delete({ where: { id: testAdmin.id } }).catch(() => {});
    await prisma.$disconnect();
  });

  it('blocks unauthenticated requests on /api/admin/about/* with 401', async () => {
    const res = await request(app).get('/api/admin/about/overview');
    expect(res.status).toBe(401);
  });

  it('auto-seeds default About Us CMS sections and serves published active items publicly', async () => {
    const res = await request(app).get('/api/about');
    expect(res.status).toBe(200);
    expect(res.body.data.sections.length).toBeGreaterThanOrEqual(9);
    expect(res.body.data.pillars.length).toBeGreaterThanOrEqual(4);
    expect(res.body.data.milestones.length).toBeGreaterThanOrEqual(4);
    expect(res.body.data.brandValues.length).toBeGreaterThanOrEqual(4);
  });

  it('supports full Admin workflow: create draft -> upload media -> reorder -> publish -> reflect live', async () => {
    // 1. Create Draft section
    const createRes = await request(app)
      .post('/api/admin/about/sections')
      .set('Cookie', [`token=${adminToken}`])
      .send({
        sectionName: `Atelier Showcase ${uniqueSuffix}`,
        sectionType: 'custom',
        title: `Royal Craftsmanship ${uniqueSuffix}`,
        subtitle: 'Custom Couture',
        shortDescription: 'Handcrafted silk edits.',
        layoutType: 'image_video_combo',
        backgroundColor: 'dark_couture',
        textAlignment: 'center',
        isActive: true,
        status: 'draft',
      });

    expect(createRes.status).toBe(201);
    createdSectionId = createRes.body.data.section.id;

    // Draft MUST stay hidden from public endpoint
    const pubBefore = await request(app).get('/api/about');
    expect(pubBefore.body.data.sections.some((s) => s.id === createdSectionId)).toBe(false);

    // 2. Attach media + pillar + milestone + brand value
    const mediaRes = await request(app)
      .post('/api/admin/about/media')
      .set('Cookie', [`token=${adminToken}`])
      .send({
        sectionId: createdSectionId,
        category: 'gallery',
        mediaType: 'image',
        mediaUrl: 'https://res.cloudinary.com/muskancollection/image/upload/v1/sample.jpg',
        title: 'Test Couture Frame',
        altText: 'Couture Embroidery',
      });
    expect(mediaRes.status).toBe(201);
    createdMediaId = mediaRes.body.data.item.id;

    const pillarRes = await request(app)
      .post('/api/admin/about/pillars')
      .set('Cookie', [`token=${adminToken}`])
      .send({
        iconName: 'Crown',
        title: `Pillar ${uniqueSuffix}`,
        shortDescription: 'Artisanal bridal heritage.',
      });
    expect(pillarRes.status).toBe(201);
    createdPillarId = pillarRes.body.data.pillar.id;

    const msRes = await request(app)
      .post('/api/admin/about/milestones')
      .set('Cookie', [`token=${adminToken}`])
      .send({
        year: '2027',
        title: `Milestone ${uniqueSuffix}`,
        description: 'New showroom opening.',
        imageUrl: '/uploads/mc_test_milestone.png',
      });
    expect(msRes.status).toBe(201);
    createdMilestoneId = msRes.body.data.milestone.id;
    expect(msRes.body.data.milestone.imageUrl).toBe('/uploads/mc_test_milestone.png');

    const valRes = await request(app)
      .post('/api/admin/about/values')
      .set('Cookie', [`token=${adminToken}`])
      .send({
        iconName: 'Gem',
        title: `Value ${uniqueSuffix}`,
        description: 'Verified pure silk weaves.',
      });
    expect(valRes.status).toBe(201);
    createdValueId = valRes.body.data.brandValue.id;

    // 3. Duplicate section (remains draft)
    const dupRes = await request(app)
      .post(`/api/admin/about/sections/${createdSectionId}/duplicate`)
      .set('Cookie', [`token=${adminToken}`]);
    expect(dupRes.status).toBe(201);
    duplicatedSectionId = dupRes.body.data.section.id;
    expect(dupRes.body.data.section.status).toBe('draft');

    // 4. Publish section
    const pubToggle = await request(app)
      .patch(`/api/admin/about/sections/${createdSectionId}/publish`)
      .set('Cookie', [`token=${adminToken}`])
      .send({ status: 'published', isActive: true });
    expect(pubToggle.status).toBe(200);

    // 5. Reorder placing published custom section first
    const allSecs = await request(app)
      .get('/api/admin/about/sections')
      .set('Cookie', [`token=${adminToken}`]);
    const ids = allSecs.body.data.sections.map((s) => s.id);
    const reordered = [createdSectionId, ...ids.filter((id) => id !== createdSectionId)];
    const reorderRes = await request(app)
      .patch('/api/admin/about/sections/reorder')
      .set('Cookie', [`token=${adminToken}`])
      .send({ orderedIds: reordered });
    expect(reorderRes.status).toBe(200);

    // Verify public About endpoint now reflects published section first with attached media
    const pubAfter = await request(app).get('/api/about');
    expect(pubAfter.status).toBe(200);
    expect(pubAfter.body.data.sections[0].id).toBe(createdSectionId);
    expect(pubAfter.body.data.sections[0].mediaItems).toHaveLength(1);
    expect(pubAfter.body.data.sections.some((s) => s.id === duplicatedSectionId)).toBe(false);
    const savedMs = pubAfter.body.data.milestones.find((m) => m.id === createdMilestoneId);
    expect(savedMs?.imageUrl).toBe('/uploads/mc_test_milestone.png');
  });
});
