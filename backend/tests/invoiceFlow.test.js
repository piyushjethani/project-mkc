import 'dotenv/config';
import fs from 'fs';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/server.js';
import prisma from '../src/config/prisma.js';
import {
  generateCreditNoteForOrder,
  generateInvoiceForOrder,
  resolveSafeInvoicePdfPath,
} from '../src/services/invoice.service.js';
import { generateInvoicePdfBuffer } from '../src/services/pdfInvoice.service.js';
import { getFinancialYear } from '../src/utils/gstCalculator.js';

describe('GST Invoice Engine, Concurrency & Ownership Security', () => {
  let customerA;
  let customerB;
  let cookieA = '';
  let cookieB = '';
  let orderA1;
  let orderA2;
  let previousCounter = null;
  const currentFy = getFinancialYear(new Date());

  const rand = Math.floor(100000 + Math.random() * 899999);

  beforeAll(async () => {
    previousCounter = await prisma.invoiceCounter.findUnique({
      where: { financialYear: currentFy },
    });
    // Register Customer A and B cleanly via customer-auth
    const resA = await request(app).post('/api/customer-auth/register').send({
      name: 'Invoice Patron A',
      phone: `91${rand}01`,
      email: `inv_a_${rand}@example.com`,
      password: 'Password@123',
    });
    customerA = resA.body.data.customer;
    cookieA = (resA.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    const resB = await request(app).post('/api/customer-auth/register').send({
      name: 'Invoice Patron B',
      phone: `91${rand}02`,
      email: `inv_b_${rand}@example.com`,
      password: 'Password@123',
    });
    customerB = resB.body.data.customer;
    cookieB = (resB.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    // Create 2 test orders for Customer A
    orderA1 = await prisma.order.create({
      data: {
        orderNumber: `MC-TST-${rand}-1`,
        customerId: customerA.id,
        customerName: customerA.name,
        customerPhone: customerA.phone,
        customerEmail: customerA.email,
        shippingAddress: '14 Heritage Street',
        city: 'Bhilwara',
        state: 'Rajasthan',
        pincode: '311001',
        subtotal: 4900,
        discountAmount: 0,
        deliveryCharge: 0,
        total: 4900,
        status: 'CONFIRMED',
        paymentMethod: 'ONLINE',
        paymentStatus: 'PAID',
        items: {
          create: [
            {
              productName: 'Rayon Printed Anarkali Suit',
              productSku: `SKU-${rand}-1`,
              colorName: 'Crimson',
              sizeName: 'M',
              hsnCode: '6204',
              gstRate: 5,
              unitPrice: 1750,
              quantity: 1,
              subtotal: 1750,
            },
            {
              productName: 'Banarasi Silk Kurti Set',
              productSku: `SKU-${rand}-2`,
              colorName: 'Ivory',
              sizeName: 'L',
              hsnCode: '6204',
              gstRate: 5,
              unitPrice: 3150,
              quantity: 1,
              subtotal: 3150,
            },
          ],
        },
      },
    });

    orderA2 = await prisma.order.create({
      data: {
        orderNumber: `MC-TST-${rand}-2`,
        customerId: customerA.id,
        customerName: customerA.name,
        customerPhone: customerA.phone,
        customerEmail: customerA.email,
        shippingAddress: '22 Marine Lines',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400002',
        subtotal: 6600,
        discountAmount: 0,
        deliveryCharge: 0,
        total: 6600,
        status: 'CONFIRMED',
        paymentMethod: 'ONLINE',
        paymentStatus: 'PAID',
        items: {
          create: [
            {
              productName: 'Zari Embroidered Lehenga',
              productSku: `SKU-${rand}-3`,
              colorName: 'Wine',
              sizeName: 'M',
              hsnCode: '6204',
              gstRate: 18,
              unitPrice: 6600,
              quantity: 1,
              subtotal: 6600,
            },
          ],
        },
      },
    });
  });

  afterAll(async () => {
    // Cleanup generated PDF files & DB rows cleanly
    const invs = await prisma.invoice.findMany({
      where: { orderId: { in: [orderA1.id, orderA2.id] } },
      include: { creditNotes: true },
    });
    for (const inv of invs) {
      if (inv.pdfPath) {
        const abs = resolveSafeInvoicePdfPath(inv.pdfPath);
        if (abs && fs.existsSync(abs)) fs.unlinkSync(abs);
      }
      for (const cn of inv.creditNotes) {
        if (cn.pdfPath) {
          const absCn = resolveSafeInvoicePdfPath(cn.pdfPath);
          if (absCn && fs.existsSync(absCn)) fs.unlinkSync(absCn);
        }
      }
    }
    await prisma.creditNote.deleteMany({ where: { orderId: { in: [orderA1.id, orderA2.id] } } });
    await prisma.invoiceJob.deleteMany({ where: { orderId: { in: [orderA1.id, orderA2.id] } } });
    await prisma.invoice.deleteMany({ where: { orderId: { in: [orderA1.id, orderA2.id] } } });
    await prisma.order.deleteMany({ where: { id: { in: [orderA1.id, orderA2.id] } } });
    await prisma.customer.deleteMany({ where: { id: { in: [customerA.id, customerB.id] } } });
    if (previousCounter) {
      await prisma.invoiceCounter.update({
        where: { financialYear: currentFy },
        data: {
          lastNumber: previousCounter.lastNumber,
          creditNoteLastNumber: previousCounter.creditNoteLastNumber,
        },
      });
    } else {
      await prisma.invoiceCounter.deleteMany({ where: { financialYear: currentFy } });
    }
    await prisma.$disconnect();
  });

  it('generates unique sequential invoices concurrently with idempotency and valid PDF', async () => {
    const [inv1, inv2, inv1Dup] = await Promise.all([
      generateInvoiceForOrder(orderA1.id, { enqueueEmail: false }),
      generateInvoiceForOrder(orderA2.id, { enqueueEmail: false }),
      generateInvoiceForOrder(orderA1.id, { enqueueEmail: false }),
    ]);

    expect(inv1.invoiceNumber).not.toBe(inv2.invoiceNumber);
    expect(inv1Dup.id).toBe(inv1.id);
    expect(inv1.pdfPath).toBeTruthy();

    const absPdf = resolveSafeInvoicePdfPath(inv1.pdfPath);
    expect(fs.existsSync(absPdf)).toBe(true);
    const bytes = fs.readFileSync(absPdf);
    expect(bytes.slice(0, 5).toString('utf8')).toBe('%PDF-');
  });

  it('renders a standalone PDF buffer without errors', async () => {
    const inv = await prisma.invoice.findUnique({ where: { orderId: orderA2.id } });
    const pdfBuf = await generateInvoicePdfBuffer({
      invoice: {
        ...inv,
        subtotalPaise: Number(inv.subtotalPaise),
        discountPaise: Number(inv.discountPaise),
        shippingPaise: Number(inv.shippingPaise),
        gstTotalPaise: Number(inv.gstTotalPaise),
        netAmountPaise: Number(inv.netAmountPaise),
      },
      storeSettings: {
        businessName: 'MUSKAN COLLECTION',
        address: 'Shop No. 13 & 26, D Plaza, Azad Chowk',
        city: 'Bhilwara',
        pincode: '311001',
        gstin: '08AFIPJ8349C1ZC',
        state: 'Rajasthan',
        stateCode: '08',
        phone1: '98293-56967',
        phone2: '92146-33654',
      },
    });
    expect(Buffer.isBuffer(pdfBuf)).toBe(true);
    expect(pdfBuf.slice(0, 5).toString('utf8')).toBe('%PDF-');
  });

  it('enforces customer ownership on metadata and download routes (same 404 for non-owner & missing)', async () => {
    const inv = await prisma.invoice.findUnique({ where: { orderId: orderA1.id } });

    // Owner A can view metadata & download PDF
    const okMeta = await request(app)
      .get(`/api/invoices/order/${orderA1.orderNumber}`)
      .set('Cookie', cookieA);
    expect(okMeta.status).toBe(200);
    expect(okMeta.body.data.invoice.invoiceNumber).toBe(inv.invoiceNumber);

    const okDl = await request(app)
      .get(`/api/invoices/${inv.id}/download`)
      .set('Cookie', cookieA);
    expect(okDl.status).toBe(200);
    expect(okDl.headers['content-type']).toContain('application/pdf');
    expect(okDl.headers['content-disposition']).toContain('attachment;');

    // Customer B receives 404 (identical to missing) when probing A's order/invoice
    const otherMeta = await request(app)
      .get(`/api/invoices/order/${orderA1.orderNumber}`)
      .set('Cookie', cookieB);
    expect(otherMeta.status).toBe(404);

    const missingMeta = await request(app)
      .get('/api/invoices/order/MC-DOES-NOT-EXIST')
      .set('Cookie', cookieB);
    expect(missingMeta.status).toBe(404);
    expect(otherMeta.body.message).toBe(missingMeta.body.message);

    const otherDl = await request(app)
      .get(`/api/invoices/${inv.id}/download`)
      .set('Cookie', cookieB);
    expect(otherDl.status).toBe(404);
  });

  it('preserves original invoice and creates a Credit Note upon cancellation', async () => {
    const cn = await generateCreditNoteForOrder(orderA1.id, 'Customer requested cancellation');
    expect(cn).toBeTruthy();
    expect(cn.creditNoteNumber).toMatch(/^CN\/\d{4}-\d{2}\/\d{6}$/);

    const origInv = await prisma.invoice.findUnique({ where: { orderId: orderA1.id } });
    expect(origInv).toBeTruthy(); // Immutable original invoice preserved
  });
});
