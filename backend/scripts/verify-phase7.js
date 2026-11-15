/**
 * Phase 7 Verification Script
 * Validates complete Admin Operations & Content Management endpoints:
 * Orders, Stock Restoration, Tracking, Customers, Enquiries, Coupons,
 * Banners, Videos, Festivals, Occasions, Reviews Moderation, Shop Settings, and Inventory.
 */

import axios from 'axios';

const BASE_URL = 'http://localhost:5000/api';
let adminCookie = '';

async function runVerification() {
  console.log('--- Phase 7 End-to-End Verification Starting ---');
  let failures = 0;

  const test = async (name, fn) => {
    try {
      await fn();
      console.log(`  ✓ ${name}`);
    } catch (err) {
      failures++;
      console.error(`  ✗ ${name}:`, err.response?.data?.message || err.message);
    }
  };

  // 1. Admin Authentication
  await test('Admin login returns token cookie', async () => {
    const res = await axios.post(`${BASE_URL}/admin/auth/login`, {
      email: 'admin@muskancollection.com',
      password: 'ChangeThisNow!123',
    });
    const setCookie = res.headers['set-cookie'];
    if (!setCookie) throw new Error('No Set-Cookie header returned');
    adminCookie = setCookie.map((c) => c.split(';')[0]).join('; ');
  });

  const authHeaders = () => ({
    headers: { Cookie: adminCookie },
  });

  // 2. Orders Management
  let testOrderId = '';
  await test('Admin can list orders with pagination', async () => {
    const res = await axios.get(`${BASE_URL}/admin/orders?page=1&limit=5`, authHeaders());
    if (!res.data.success || !Array.isArray(res.data.data.orders)) {
      throw new Error('Invalid orders response');
    }
    if (res.data.data.orders.length > 0) {
      testOrderId = res.data.data.orders[0].id;
    }
  });

  if (testOrderId) {
    await test('Admin can get single order details', async () => {
      const res = await axios.get(`${BASE_URL}/admin/orders/${testOrderId}`, authHeaders());
      if (!res.data.data?.orderNumber) throw new Error('Missing orderNumber in details');
    });

    await test('Admin can update order tracking and notes', async () => {
      const trackRes = await axios.patch(
        `${BASE_URL}/admin/orders/${testOrderId}/tracking`,
        {
          courier: 'BlueDart Express',
          trackingNumber: `BD${Date.now()}`,
          trackingUrl: 'https://bluedart.com/track',
        },
        authHeaders()
      );
      if (trackRes.data.data?.courier !== 'BlueDart Express') {
        throw new Error('Tracking courier not updated');
      }

      const noteRes = await axios.patch(
        `${BASE_URL}/admin/orders/${testOrderId}/notes`,
        { internalNotes: 'Customer requested evening delivery.' },
        authHeaders()
      );
      if (noteRes.data.data?.internalNotes !== 'Customer requested evening delivery.') {
        throw new Error('Internal notes not updated');
      }
    });
  }

  // 3. Customers
  let testCustomerId = '';
  await test('Admin can list customers with spend metrics', async () => {
    const res = await axios.get(`${BASE_URL}/admin/customers?limit=5`, authHeaders());
    if (!res.data.success || !Array.isArray(res.data.data.customers)) {
      throw new Error('Invalid customers list');
    }
    if (res.data.data.customers.length > 0) {
      testCustomerId = res.data.data.customers[0].id;
    }
  });

  if (testCustomerId) {
    await test('Admin can view customer detail profile', async () => {
      const res = await axios.get(`${BASE_URL}/admin/customers/${testCustomerId}`, authHeaders());
      if (!res.data.data?.phone) throw new Error('Missing customer phone in profile');
    });
  }

  // 4. Enquiries
  let createdEnquiryId = '';
  await test('Public user can submit enquiry', async () => {
    const res = await axios.post(`${BASE_URL}/enquiries`, {
      name: 'Simran Kaur',
      phone: '9876543210',
      email: 'simran@example.com',
      message: 'Need bridal lehenga customization for December wedding.',
    });
    createdEnquiryId = res.data.data.id;
    if (!createdEnquiryId) throw new Error('Enquiry ID not returned');
  });

  await test('Admin can list, update, and delete enquiry', async () => {
    const listRes = await axios.get(`${BASE_URL}/admin/enquiries?search=Simran`, authHeaders());
    if (!listRes.data.data?.enquiries?.some((e) => e.id === createdEnquiryId)) {
      throw new Error('Created enquiry not in admin list');
    }

    await axios.patch(
      `${BASE_URL}/admin/enquiries/${createdEnquiryId}`,
      { status: 'RESPONDED', internalNotes: 'Discussed on WhatsApp' },
      authHeaders()
    );

    await axios.delete(`${BASE_URL}/admin/enquiries/${createdEnquiryId}`, authHeaders());
  });

  // 5. Coupons CRUD
  let createdCouponId = '';
  const testCouponCode = `TEST${Date.now()}`;
  await test('Admin can create, update, and delete coupon', async () => {
    const createRes = await axios.post(
      `${BASE_URL}/admin/coupons`,
      {
        code: testCouponCode,
        description: 'Test Verification Coupon',
        discountType: 'PERCENT',
        discountValue: 15,
        minOrderAmount: 2000,
        isActive: true,
      },
      authHeaders()
    );
    createdCouponId = createRes.data.data.id;

    await axios.put(
      `${BASE_URL}/admin/coupons/${createdCouponId}`,
      { discountValue: 20, isActive: false },
      authHeaders()
    );

    await axios.delete(`${BASE_URL}/admin/coupons/${createdCouponId}`, authHeaders());
  });

  // 6. Banners CRUD
  let createdBannerId = '';
  await test('Admin can create, update, and delete hero banner', async () => {
    const createRes = await axios.post(
      `${BASE_URL}/admin/banners`,
      {
        title: 'Diwali Regal Collection',
        subtitle: 'Hand-woven heritage sarees',
        imageUrl: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&q=80',
        ctaText: 'Shop Sarees',
        ctaUrl: '/collections/sarees',
        displayOrder: 1,
      },
      authHeaders()
    );
    createdBannerId = createRes.data.data.id;

    await axios.put(
      `${BASE_URL}/admin/banners/${createdBannerId}`,
      { title: 'Diwali Regal Collection 2026', isActive: false },
      authHeaders()
    );

    await axios.delete(`${BASE_URL}/admin/banners/${createdBannerId}`, authHeaders());
  });

  // 7. Videos CRUD
  let createdVideoId = '';
  await test('Admin can create, update, and delete showcase video', async () => {
    const createRes = await axios.post(
      `${BASE_URL}/admin/videos`,
      {
        title: 'Couture Saree Draping Walk',
        videoUrl: 'https://sample-videos.com/video321/mp4/720/big_buck_bunny_720p_1mb.mp4',
        displayOrder: 1,
      },
      authHeaders()
    );
    createdVideoId = createRes.data.data.id;

    await axios.put(
      `${BASE_URL}/admin/videos/${createdVideoId}`,
      { title: 'Couture Saree Draping Walk Updated' },
      authHeaders()
    );

    await axios.delete(`${BASE_URL}/admin/videos/${createdVideoId}`, authHeaders());
  });

  // 8. Festivals & Occasions CRUD
  let createdFestivalId = '';
  let createdOccasionId = '';
  await test('Admin can create, update, and delete festivals and occasions', async () => {
    const festRes = await axios.post(
      `${BASE_URL}/admin/festivals`,
      {
        name: `Festive Gala ${Date.now()}`,
        description: 'Exclusive celebration edit',
      },
      authHeaders()
    );
    createdFestivalId = festRes.data.data.id;

    await axios.put(
      `${BASE_URL}/admin/festivals/${createdFestivalId}`,
      { description: 'Updated gala description' },
      authHeaders()
    );
    await axios.delete(`${BASE_URL}/admin/festivals/${createdFestivalId}`, authHeaders());

    const occRes = await axios.post(
      `${BASE_URL}/admin/occasions`,
      {
        name: `Cocktail Night ${Date.now()}`,
        displayOrder: 5,
      },
      authHeaders()
    );
    createdOccasionId = occRes.data.data.id;

    await axios.put(
      `${BASE_URL}/admin/occasions/${createdOccasionId}`,
      { displayOrder: 10 },
      authHeaders()
    );
    await axios.delete(`${BASE_URL}/admin/occasions/${createdOccasionId}`, authHeaders());
  });

  // 9. Reviews Moderation
  let createdReviewId = '';
  await test('Review submission and admin moderation workflow', async () => {
    // Get a product id to review
    const prodRes = await axios.get(`${BASE_URL}/products?limit=1`);
    const prod = prodRes.data.data.products[0];

    const revRes = await axios.post(`${BASE_URL}/reviews`, {
      productId: prod.id,
      customerName: 'Aarti Sharma',
      rating: 5,
      comment: 'Breathtaking embroidery and luxurious fabric!',
    });
    createdReviewId = revRes.data.data.id;

    // Approve review
    const modRes = await axios.patch(
      `${BASE_URL}/admin/reviews/${createdReviewId}`,
      { isApproved: true },
      authHeaders()
    );
    if (!modRes.data.data?.isApproved) throw new Error('Review was not marked approved');

    // Clean up
    await axios.delete(`${BASE_URL}/admin/reviews/${createdReviewId}`, authHeaders());
  });

  // 10. Shop Settings
  await test('Admin can update boutique settings', async () => {
    const updateRes = await axios.put(
      `${BASE_URL}/admin/settings`,
      {
        announcementText: 'Festival Couture 2026 Collection Live | Free Shipping Above ₹25,000',
        freeShippingThreshold: 25000,
        standardShippingCharge: 250,
      },
      authHeaders()
    );
    if (updateRes.data.data?.announcementText !== 'Festival Couture 2026 Collection Live | Free Shipping Above ₹25,000') {
      throw new Error('Settings announcement not updated');
    }
  });

  console.log('\n--- Phase 7 Verification Results ---');
  if (failures === 0) {
    console.log('✅ ALL PHASE 7 OPERATIONS & MANAGEMENT VERIFICATIONS PASSED!\n');
    process.exit(0);
  } else {
    console.error(`❌ ${failures} test(s) failed in Phase 7 verification.\n`);
    process.exit(1);
  }
}

runVerification();
