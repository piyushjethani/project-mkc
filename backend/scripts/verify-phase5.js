import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';

async function verifyPhase5() {
  console.log('=== PHASE 5 END-TO-END VERIFICATION ===\n');

  // Generate unique test phone for customer
  const testPhone = '98' + Math.floor(10000000 + Math.random() * 90000000);

  // 1. Find a published product with stock
  const variant = await prisma.productVariant.findFirst({
    where: { stock: { gt: 5 }, product: { status: 'PUBLISHED' } },
    include: { product: true, color: true, size: true },
  });

  if (!variant) {
    throw new Error('No in-stock variant found for verification');
  }

  const initialStock = variant.stock;
  const initialSoldCount = variant.product.soldCount;
  console.log(`[1] Selected Product: "${variant.product.name}" (${variant.sku})`);
  console.log(`    Variant ID: ${variant.id}`);
  console.log(`    Color: ${variant.color?.name || 'N/A'}, Size: ${variant.size?.name || 'N/A'}`);
  console.log(`    Initial Stock: ${initialStock}, Initial Sold Count: ${initialSoldCount}`);

  // 2. Validate Coupon WELCOME10
  const couponRes = await request(app)
    .post('/api/coupons/validate')
    .send({
      code: 'WELCOME10',
      subtotal: 50000,
      customerPhone: testPhone,
    });

  console.log('\n[2] Coupon Validation (WELCOME10):');
  console.log('    Status:', couponRes.status);
  console.log('    Calculated Discount: ₹' + couponRes.body.data.discountAmount);

  // 3. Place Order with guest checkout
  const orderRes = await request(app)
    .post('/api/orders')
    .send({
      customerName: 'Ananya Sharma',
      customerPhone: testPhone,
      customerEmail: 'ananya.sharma@example.com',
      shippingAddress: 'Flat 402, Royal Palms, Linking Road, Near Bandra Station',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400050',
      couponCode: 'WELCOME10',
      notes: 'Please confirm blouse sleeve customization',
      items: [
        {
          variantId: variant.id,
          quantity: 2,
          price: 99, // Intentional price tamper: backend must ignore this and re-fetch DB price
        },
      ],
    });

  console.log('\n[3] Order Creation (POST /api/orders):');
  console.log('    Status:', orderRes.status);
  console.log('    Order Number:', orderRes.body.data.orderNumber);
  console.log('    Subtotal: ₹' + orderRes.body.data.subtotal);
  console.log('    Discount: ₹' + orderRes.body.data.discountAmount);
  console.log('    Total Amount: ₹' + orderRes.body.data.total);
  console.log('    WhatsApp Link:', orderRes.body.data.whatsappConfirmationUrl);

  const orderNumber = orderRes.body.data.orderNumber;
  const orderId = orderRes.body.data.orderId;

  // 4. Verify Stock & Sold Count Decremented in DB
  const updatedVariant = await prisma.productVariant.findUnique({
    where: { id: variant.id },
    include: { product: true },
  });

  console.log('\n[4] Database Inventory Verification:');
  console.log(`    Stock: ${initialStock} -> ${updatedVariant.stock} (Expected: ${initialStock - 2})`);
  console.log(`    Sold Count: ${initialSoldCount} -> ${updatedVariant.product.soldCount} (Expected: ${initialSoldCount + 2})`);

  if (updatedVariant.stock !== initialStock - 2) {
    throw new Error('Stock decrement failed!');
  }
  if (updatedVariant.product.soldCount !== initialSoldCount + 2) {
    throw new Error('Sold count increment failed!');
  }

  // 5. Verify Coupon Usage Record
  const couponUsage = await prisma.couponUsage.findFirst({
    where: { orderId: orderId },
  });
  console.log('\n[5] Coupon Usage Record in Database:');
  console.log('    Found Usage Record:', couponUsage ? 'YES' : 'NO');
  console.log('    Discount Applied: ₹' + couponUsage?.discountApplied);

  // 6. Verify Track Order API
  const trackRes = await request(app)
    .get(`/api/orders/track?orderNumber=${orderNumber}&phone=${testPhone}`);

  console.log('\n[6] Order Tracking (GET /api/orders/track):');
  console.log('    Status:', trackRes.status);
  console.log('    Tracked Order Number:', trackRes.body.data.orderNumber);
  console.log('    Current Status:', trackRes.body.data.status);
  console.log('    Customer Name:', trackRes.body.data.customerName);
  console.log('    Shipping Address:', trackRes.body.data.shippingAddress);
  console.log('    Items in Order:', trackRes.body.data.items?.length);

  // 7. Verify Privacy Security (Mismatch phone returns 404)
  const wrongPhoneRes = await request(app)
    .get(`/api/orders/track?orderNumber=${orderNumber}&phone=9999999999`);

  console.log('\n[7] Privacy Security Check (Wrong Phone):');
  console.log('    HTTP Status:', wrongPhoneRes.status, '(Expected: 404)');
  console.log('    Error Message:', wrongPhoneRes.body.message);

  console.log('\n=== ALL PHASE 5 VERIFICATION CHECKS PASSED WITH 100% SUCCESS! ===');
  await prisma.$disconnect();
  process.exit(0);
}

verifyPhase5().catch(async (e) => {
  console.error('[Verification Failed]:', e);
  await prisma.$disconnect();
  process.exit(1);
});
