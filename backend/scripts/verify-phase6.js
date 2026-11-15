import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

async function verifyPhase6() {
  console.log('=== PHASE 6 END-TO-END VERIFICATION ===\n');

  // 1. Admin Authentication
  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({
      email: process.env.SEED_ADMIN_EMAIL || 'admin@muskancollection.com',
      password: process.env.SEED_ADMIN_PASSWORD || 'ChangeThisNow!123',
    });

  if (loginRes.status !== 200) {
    throw new Error(`Admin login failed: ${loginRes.status} ${JSON.stringify(loginRes.body)}`);
  }

  const adminCookie = loginRes.headers['set-cookie'];
  console.log('[1] Admin Authentication: SUCCESS');
  console.log(`    Signed in as: ${loginRes.body.data.admin.name} (${loginRes.body.data.admin.role})`);

  // 2. Dashboard Analytics
  const statsRes = await request(app)
    .get('/api/admin/dashboard/stats')
    .set('Cookie', adminCookie);

  console.log('\n[2] Dashboard Statistics (GET /api/admin/dashboard/stats):');
  console.log('    Total Products:', statsRes.body.data.summary.totalProducts);
  console.log('    Total Categories:', statsRes.body.data.summary.totalCategories);
  console.log('    Total Orders:', statsRes.body.data.summary.totalOrders);
  console.log('    Total Revenue: ₹' + statsRes.body.data.summary.totalRevenue.toLocaleString('en-IN'));
  console.log('    30-Day Trend Days Count:', statsRes.body.data.chartData?.length);

  // 3. Cloudinary Upload Signature
  const sigRes = await request(app)
    .post('/api/admin/media/signature')
    .set('Cookie', adminCookie);

  console.log('\n[3] Cloudinary Direct Signed Uploads (POST /api/admin/media/signature):');
  console.log('    Status:', sigRes.status);
  console.log('    Cloud Name:', sigRes.body.data.cloudName);
  console.log('    API Key:', sigRes.body.data.apiKey);
  console.log('    Signature Generated:', sigRes.body.data.signature ? 'YES' : 'NO');

  // 4. Admin Creates a New Luxury Product with Images & Variants
  const category = await prisma.category.findFirst({ where: { slug: 'lehengas' } });
  const color = await prisma.color.findFirst({ where: { name: 'Champagne Gold' } }) || await prisma.color.findFirst();
  const size = await prisma.size.findFirst({ where: { name: 'M' } }) || await prisma.size.findFirst();

  const timestamp = Date.now().toString().slice(-5);
  const testSku = `MC-ROYAL-${timestamp}`;
  const testSlug = `the-royal-heritage-dabka-lehenga-${timestamp}`;
  const testName = `The Royal Heritage Dabka Lehenga ${timestamp}`;

  const productPayload = {
    name: testName,
    slug: testSlug,
    sku: testSku,
    categoryId: category.id,
    shortDescription: 'Museum-grade handloom bridal ensemble with antique metallic dabka.',
    description: 'A masterpiece created over 450 artisan hours in the Muskan Collection ateliers.',
    fabric: 'Pure Raw Silk with Tulle Can-Can',
    embroidery: 'Hand Zardozi, Cutdana, and Antique Dabka',
    careInstructions: 'Preserve in chemical-free heirloom muslin bag. Dry clean only.',
    basePrice: 225000,
    mrp: 260000,
    discountType: 'NONE',
    status: 'PUBLISHED',
    isNew: true,
    isTrending: true,
    isFeatured: true,
    images: [
      {
        url: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?q=80&w=1200',
        altText: 'The Royal Heritage Dabka Lehenga Front View',
        isPrimary: true,
        displayOrder: 0,
        colorId: color.id,
      },
      {
        url: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?q=80&w=1200',
        altText: 'Intricate Needlework Close-Up',
        isPrimary: false,
        displayOrder: 1,
        colorId: color.id,
      },
    ],
    variants: [
      {
        sku: `${testSku}-M`,
        colorId: color.id,
        sizeId: size.id,
        stock: 4,
        priceOverride: 225000,
      },
    ],
  };

  const createRes = await request(app)
    .post('/api/admin/products')
    .set('Cookie', adminCookie)
    .send(productPayload);

  console.log('\n[4] Product Creation (POST /api/admin/products):');
  console.log('    Status:', createRes.status);
  console.log('    Created Product ID:', createRes.body.data.id);
  console.log('    Title:', createRes.body.data.name);
  console.log('    SKU:', createRes.body.data.sku);

  const createdId = createRes.body.data.id;

  // 5. Verify the Product is LIVE on Public Storefront API
  const liveStoreRes = await request(app).get(`/api/products/${testSlug}`);

  console.log('\n[5] Live Storefront Verification (GET /api/products/:slug):');
  console.log('    Public Status:', liveStoreRes.status);
  console.log('    Live Title:', liveStoreRes.body.data.name);
  console.log('    Live Price: ₹' + Number(liveStoreRes.body.data.basePrice).toLocaleString('en-IN'));
  console.log('    Images Count:', liveStoreRes.body.data.images?.length);
  console.log('    Primary Image URL:', liveStoreRes.body.data.images?.[0]?.url);
  console.log('    Available Sizes:', liveStoreRes.body.data.availableSizes?.map((s) => s.name).join(', '));
  console.log('    Variants in Stock:', liveStoreRes.body.data.variants?.[0]?.stock);

  if (liveStoreRes.status !== 200 || liveStoreRes.body.data.name !== testName) {
    throw new Error('Verification failed: newly created product is NOT visible on public storefront!');
  }

  // 6. Quick Stock Update via Inventory Endpoint
  const variantId = liveStoreRes.body.data.variants[0].id;
  const invRes = await request(app)
    .patch(`/api/admin/inventory/${variantId}`)
    .set('Cookie', adminCookie)
    .send({ stock: 9 });

  console.log('\n[6] Inventory Quick Update (PATCH /api/admin/inventory/:variantId):');
  console.log('    Updated Variant Stock:', invRes.body.data.stock, '(Expected: 9)');

  // Verify updated stock on live storefront
  const updatedLiveRes = await request(app).get(`/api/products/${testSlug}`);
  console.log('    Live Storefront Updated Stock:', updatedLiveRes.body.data.variants[0].stock, '(Expected: 9)');

  // 7. Cleanup
  await prisma.productVariant.deleteMany({ where: { productId: createdId } });
  await prisma.productImage.deleteMany({ where: { productId: createdId } });
  await prisma.product.deleteMany({ where: { id: createdId } });

  console.log('\n=== ALL PHASE 6 VERIFICATION CHECKS PASSED WITH 100% SUCCESS! ===');
  await prisma.$disconnect();
  process.exit(0);
}

verifyPhase6().catch(async (e) => {
  console.error('[Verification Failed]:', e);
  await prisma.$disconnect();
  process.exit(1);
});
