import 'dotenv/config';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';
import { generateToken } from '../src/utils/token.js';
import { sanitizeBlogContent } from '../src/controllers/blog.controller.js';

describe('Blog Management System API & Security', () => {
  let adminToken = '';
  let userToken = '';
  let testAdmin;
  let testUser;
  let testCat;
  const createdBlogIds = [];

  const rand = Math.floor(100000 + Math.random() * 899999);
  const draftSlug = `draft-couture-${rand}`;
  const pubSlug = `bridal-edit-${rand}`;
  const schedSlug = `scheduled-festive-${rand}`;

  beforeAll(async () => {
    testAdmin = await prisma.admin.create({
      data: {
        email: `blog_admin_${rand}@example.com`,
        passwordHash: 'hash_not_used',
        name: 'Blog Admin',
        role: 'SUPER_ADMIN',
      },
    });
    adminToken = generateToken({ id: testAdmin.id, email: testAdmin.email, role: 'SUPER_ADMIN' });

    testUser = await prisma.customer.create({
      data: {
        name: 'Customer Patron',
        phone: `9900${rand}`,
        email: `blog_cust_${rand}@example.com`,
      },
    });
    userToken = generateToken({ id: testUser.id, phone: testUser.phone, type: 'CUSTOMER' });

    testCat = await prisma.blogCategory.create({
      data: {
        name: `Cat ${rand}`,
        slug: `cat-${rand}`,
      },
    });
  });

  afterAll(async () => {
    if (createdBlogIds.length) {
      await prisma.blog.deleteMany({ where: { id: { in: createdBlogIds } } });
    }
    if (testCat?.id) {
      await prisma.blogCategory.deleteMany({ where: { id: testCat.id } });
    }
    if (testAdmin?.id) {
      await prisma.admin.deleteMany({ where: { id: testAdmin.id } });
    }
    if (testUser?.id) {
      await prisma.customer.deleteMany({ where: { id: testUser.id } });
    }
    await prisma.$disconnect();
  });

  it('sanitizes XSS scripts while keeping luxury article formatting and embedded media', () => {
    const dirty =
      '<h2>Royal Lehengas</h2><script>alert(1)</script><p onclick="evil()">Styling guide</p>' +
      '<figure><img src="https://res.cloudinary.com/demo/image/upload/v1/sample.jpg" alt="Bridal"></figure>' +
      '<video src="https://res.cloudinary.com/demo/video/upload/v1/clip.mp4" controls poster="https://res.cloudinary.com/demo/image/upload/v1/thumb.jpg"></video>';
    const clean = sanitizeBlogContent(dirty);
    expect(clean).not.toContain('<script>');
    expect(clean).not.toContain('onclick');
    expect(clean).toContain('<h2>Royal Lehengas</h2>');
    expect(clean).toContain('<img src="https://res.cloudinary.com/demo/image/upload/v1/sample.jpg"');
    expect(clean).toContain('<video src="https://res.cloudinary.com/demo/video/upload/v1/clip.mp4" controls');
  });

  it('blocks non-admin access on /api/admin/blogs with 401', async () => {
    const resNoAuth = await request(app).get('/api/admin/blogs');
    expect(resNoAuth.status).toBe(401);

    const resCust = await request(app)
      .get('/api/admin/blogs')
      .set('Authorization', `Bearer ${userToken}`);
    expect(resCust.status).toBe(401);
  });

  it('creates draft, scheduled, and published mixed-media blogs and enforces unique slugs', async () => {
    // Draft
    const draftRes = await request(app)
      .post('/api/admin/blogs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: `Draft Couture ${rand}`,
        slug: draftSlug,
        shortDescription: 'Unpublished preview draft article for editorial review.',
        content: '<p>Draft editorial notes with handloom silk exploration.</p>',
        authorName: 'Piyush Jethani',
        categoryId: testCat.id,
        mediaType: 'image',
        status: 'draft',
        tags: ['Silk', 'Editorial'],
      });
    expect(draftRes.status).toBe(201);
    createdBlogIds.push(draftRes.body.data.blog.id);

    // Published (both image + video)
    const pubRes = await request(app)
      .post('/api/admin/blogs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: `Bridal Edit ${rand}`,
        slug: pubSlug,
        shortDescription: 'Festive zardozi bridal outfits with runway movement clips.',
        content:
          '<h2>Runway Story</h2><p>Crimson embroidered lehengas in focus.</p><script>bad()</script>',
        authorName: 'Muskan Editorial',
        categoryId: testCat.id,
        mediaType: 'both',
        heroBannerUrl: 'https://res.cloudinary.com/demo/image/upload/v1/hero.jpg',
        isFeatured: true,
        status: 'published',
        tags: ['Bridal', 'Lehenga'],
        media: [
          {
            mediaType: 'image',
            cloudinaryUrl: 'https://res.cloudinary.com/demo/image/upload/v1/look1.jpg',
            cloudinaryPublicId: 'muskancollection/look1',
            altText: 'Crimson Zardozi Look',
            caption: 'Handcrafted silk zari border',
            displayOrder: 0,
          },
          {
            mediaType: 'video',
            cloudinaryUrl: 'https://res.cloudinary.com/demo/video/upload/v1/runway.mp4',
            cloudinaryPublicId: 'muskancollection/runway',
            thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/v1/thumb.jpg',
            caption: 'Atelier Walk',
            displayOrder: 1,
          },
        ],
      });
    expect(pubRes.status).toBe(201);
    expect(pubRes.body.data.blog.content).not.toContain('<script>');
    expect(pubRes.body.data.blog.media.length).toBe(2);
    createdBlogIds.push(pubRes.body.data.blog.id);

    // Duplicate slug rejected with 409
    const dupRes = await request(app)
      .post('/api/admin/blogs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Duplicate Slug Post',
        slug: pubSlug,
        shortDescription: 'Duplicate slug should be rejected immediately.',
        content: '<p>Testing unique slug constraint in MySQL.</p>',
        categoryId: testCat.id,
        mediaType: 'image',
        status: 'draft',
      });
    expect(dupRes.status).toBe(409);

    // Future Scheduled blog
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const schedRes = await request(app)
      .post('/api/admin/blogs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: `Future Festive ${rand}`,
        slug: schedSlug,
        shortDescription: 'Scheduled festive lookbook releasing tomorrow.',
        content: '<p>Upcoming celebration edit content here.</p>',
        categoryId: testCat.id,
        mediaType: 'video',
        status: 'scheduled',
        publishedAt: tomorrow,
        media: [
          {
            mediaType: 'video',
            cloudinaryUrl: 'https://res.cloudinary.com/demo/video/upload/v1/preview.mp4',
            cloudinaryPublicId: 'muskancollection/preview',
            displayOrder: 0,
          },
        ],
      });
    expect(schedRes.status).toBe(201);
    createdBlogIds.push(schedRes.body.data.blog.id);
  });

  it('serves only published posts publicly and hides drafts/future scheduled posts', async () => {
    const pubDetail = await request(app).get(`/api/blogs/${pubSlug}`);
    expect(pubDetail.status).toBe(200);
    expect(pubDetail.body.data.blog.slug).toBe(pubSlug);

    const draftDetail = await request(app).get(`/api/blogs/${draftSlug}`);
    expect(draftDetail.status).toBe(404);

    const schedDetail = await request(app).get(`/api/blogs/${schedSlug}`);
    expect(schedDetail.status).toBe(404);

    const listRes = await request(app).get(`/api/blogs?category=cat-${rand}`);
    expect(listRes.status).toBe(200);
    const slugs = listRes.body.data.blogs.map((b) => b.slug);
    expect(slugs).toContain(pubSlug);
    expect(slugs).not.toContain(draftSlug);
    expect(slugs).not.toContain(schedSlug);
  });
});
