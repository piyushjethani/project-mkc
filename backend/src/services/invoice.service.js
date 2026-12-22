import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../config/prisma.js';
import {
  calculateInvoiceTaxes,
  getFinancialYear,
  toPaise,
} from '../utils/gstCalculator.js';
import { generateInvoicePdfBuffer } from './pdfInvoice.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');

export const INVOICE_STORAGE_ROOT = path.resolve(
  process.env.INVOICE_STORAGE_DIR || path.join(REPO_ROOT, 'app-data/invoices')
);

const DEFAULT_INVOICE_TERMS =
  'NO CLAIM, NO GUARANTEE, NO EXCHANGE.\nGoods once sold will not be exchanged unless found with manufacturing defect before use.\nAll subject to Bhilwara jurisdiction only.\nE. & O.E.';

export function sanitizeInvoiceFilename(invoiceNumber) {
  return String(invoiceNumber || 'invoice').replace(/[^a-zA-Z0-9._-]/g, '-');
}

export function resolveSafeInvoicePdfPath(storedRelativePath) {
  if (!storedRelativePath) return null;
  const resolved = path.resolve(INVOICE_STORAGE_ROOT, storedRelativePath);
  if (!resolved.startsWith(INVOICE_STORAGE_ROOT + path.sep) && resolved !== INVOICE_STORAGE_ROOT) {
    throw new Error('Invalid invoice storage path traversal attempt blocked.');
  }
  return resolved;
}

export async function getOrInitStoreSettings() {
  let settings = await prisma.storeSetting.findUnique({ where: { id: 'default' } });
  if (!settings) {
    await prisma.$executeRaw`
      INSERT IGNORE INTO store_settings (
        id, business_name, address, city, pincode, gstin, state, state_code,
        phone_1, phone_2, logo_path, signature_path, invoice_terms, invoice_prefix, created_at, updated_at
      ) VALUES (
        'default',
        'MUSKAN COLLECTION',
        '2nd Floor, Azad Chowk',
        'Bhilwara',
        '311001',
        '08AFIPJ8349C1ZC',
        'Rajasthan',
        '08',
        '98293-56967',
        '92146-33654',
        'frontend/public/logo/brand-emblem.jpg',
        'frontend/public/logo/authorised-signature.png',
        ${DEFAULT_INVOICE_TERMS},
        'MC',
        NOW(3),
        NOW(3)
      )
    `;
    settings = await prisma.storeSetting.findUnique({ where: { id: 'default' } });
  }
  return settings;
}

export async function ensureInvoiceCounter(tx, financialYear) {
  const client = tx || prisma;
  await client.$executeRaw`
    INSERT IGNORE INTO invoice_counters (financial_year, last_number, credit_note_last_number, updated_at)
    VALUES (${financialYear}, 3004, 0, NOW(3))
  `;
}

function buildSnapshots(order) {
  const customerSnapshot = {
    customerId: order.customerId || null,
    name: order.customerName,
    phone: order.customerPhone,
    email: order.customerEmail || null,
    gstin: order.customerGstin || null,
    orderNumber: order.orderNumber,
    paymentMethod: order.paymentMethod || 'ONLINE',
    paymentStatus: order.paymentStatus || 'PAID',
  };

  const billingAddressSnapshot = {
    address: order.billingAddress || order.shippingAddress,
    city: order.city,
    state: order.state,
    pincode: order.pincode,
  };

  const shippingAddressSnapshot = {
    address: order.shippingAddress,
    city: order.city,
    state: order.state,
    pincode: order.pincode,
  };

  return { customerSnapshot, billingAddressSnapshot, shippingAddressSnapshot };
}

/**
 * Persist PDF outside public web root (`app-data/invoices/{customerOrGuest}/{safeNumber}.pdf`)
 */
export function writeInvoicePdfToPrivateDisk({ customerKey, invoiceNumber, pdfBuffer }) {
  const safeOwnerDir = String(customerKey || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeFileName = `${sanitizeInvoiceFilename(invoiceNumber)}.pdf`;
  const relativePath = path.join(safeOwnerDir, safeFileName);
  const absPath = resolveSafeInvoicePdfPath(relativePath);

  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, pdfBuffer, { mode: 0o640 });
  return { relativePath, absPath };
}

/**
 * Generates or retrieves an idempotent GST Invoice for an Order.
 * Uses DB row-level `SELECT ... FOR UPDATE` on `invoice_counters` inside a single transaction.
 */
export async function generateInvoiceForOrder(orderId, { enqueueEmail = true } = {}) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          product: {
            include: { category: true },
          },
        },
      },
      invoice: true,
    },
  });

  if (!order) {
    throw new Error(`Order not found (${orderId}).`);
  }

  const storeSettings = await getOrInitStoreSettings();

  // 1. Idempotency: return existing invoice if already issued
  if (order.invoice) {
    let existing = order.invoice;
    const absExisting = existing.pdfPath ? resolveSafeInvoicePdfPath(existing.pdfPath) : null;
    if (!absExisting || !fs.existsSync(absExisting)) {
      const pdfBuffer = await generateInvoicePdfBuffer({
        invoice: serializeInvoiceForApi(existing),
        storeSettings,
      });
      const { relativePath } = writeInvoicePdfToPrivateDisk({
        customerKey: order.customerId || 'guest',
        invoiceNumber: existing.invoiceNumber,
        pdfBuffer,
      });
      existing = await prisma.invoice.update({
        where: { id: existing.id },
        data: { pdfPath: relativePath },
      });
    }
    return existing;
  }

  // 2. Compute integer-paise GST breakdown BEFORE acquiring row lock
  const taxResult = calculateInvoiceTaxes({
    items: (order.items || []).map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      productName: item.productName,
      colorName: item.colorName,
      sizeName: item.sizeName,
      productSku: item.productSku,
      hsnCode: item.hsnCode || item.product?.hsnCode || item.product?.category?.hsnCode || '6204',
      gstRate: Number(
        item.gstRate ?? item.product?.gstRate ?? item.product?.category?.gstRate ?? 5
      ),
      unitPrice: Number(item.unitPrice),
      quantity: item.quantity,
      subtotalPaise: toPaise(item.subtotal),
    })),
    discountPaise: toPaise(order.discountAmount),
    shippingPaise: toPaise(order.deliveryCharge),
    expectedNetPaise: toPaise(order.total),
    customerState: order.state,
    customerGstin: order.customerGstin,
    storeStateCode: storeSettings.stateCode || '08',
  });

  const invoiceDate = new Date();
  const financialYear = getFinancialYear(invoiceDate);
  const { customerSnapshot, billingAddressSnapshot, shippingAddressSnapshot } =
    buildSnapshots(order);

  // 3. Ensure FY counter row exists BEFORE starting transaction to prevent MySQL gap-lock deadlocks
  await ensureInvoiceCounter(prisma, financialYear);

  // Allocate sequential number + insert immutable invoice in ONE atomic transaction (with deadlock/idempotency handling)
  const prefix = String(storeSettings.invoicePrefix || 'MC').trim().toUpperCase();
  const invPrefixStr = `${prefix}/${financialYear}/`;
  let createdInvoice;
  for (let txAttempt = 0; txAttempt < 4; txAttempt++) {
    try {
      createdInvoice = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw`
          SELECT last_number FROM invoice_counters WHERE financial_year = ${financialYear} FOR UPDATE
        `;
        const counterLast = Number(rows?.[0]?.last_number ?? 3004);

        // Guard against counter lag behind existing invoices for the same FY
        const existingInvoices = await tx.invoice.findMany({
          where: { financialYear },
          select: { invoiceNumber: true },
        });
        let maxExistingSeq = counterLast;
        for (const invRow of existingInvoices) {
          if (invRow.invoiceNumber?.startsWith(invPrefixStr)) {
            const suffix = invRow.invoiceNumber.slice(invPrefixStr.length);
            if (/^\d+$/.test(suffix)) {
              const seq = Number(suffix);
              if (seq > maxExistingSeq) maxExistingSeq = seq;
            }
          }
        }

        const nextNum = Math.max(counterLast, maxExistingSeq) + 1 + txAttempt;

        await tx.$executeRaw`
          UPDATE invoice_counters SET last_number = ${nextNum}, updated_at = NOW(3) WHERE financial_year = ${financialYear}
        `;

        const invoiceNumber = `${invPrefixStr}${String(nextNum).padStart(6, '0')}`;

        return tx.invoice.create({
          data: {
            orderId: order.id,
            invoiceNumber,
            invoiceDate,
            financialYear,
            customerSnapshot,
            billingAddressSnapshot,
            shippingAddressSnapshot,
            itemsSnapshot: taxResult.lines,
            taxSummary: {
              isIntraState: taxResult.isIntraState,
              supplyType: taxResult.supplyType,
              storeStateCode: taxResult.storeStateCode,
              customerStateCode: taxResult.customerStateCode,
              totalQty: taxResult.totalQty,
              itemsNetPaise: taxResult.itemsNetPaise,
              totalTaxablePaise: taxResult.totalTaxablePaise,
              gstTotalPaise: taxResult.gstTotalPaise,
              totalCgstPaise: taxResult.totalCgstPaise,
              totalSgstPaise: taxResult.totalSgstPaise,
              totalIgstPaise: taxResult.totalIgstPaise,
              amountInWords: taxResult.amountInWords,
              slabs: taxResult.slabs,
            },
            subtotalPaise: BigInt(taxResult.subtotalPaise),
            discountPaise: BigInt(taxResult.discountPaise),
            shippingPaise: BigInt(taxResult.shippingPaise),
            gstTotalPaise: BigInt(taxResult.gstTotalPaise),
            netAmountPaise: BigInt(taxResult.netAmountPaise),
            emailStatus: order.customerEmail ? 'PENDING' : 'FAILED',
            lastError: order.customerEmail ? null : 'Customer email not provided on order.',
          },
        });
      });
      break;
    } catch (err) {
      // Handle concurrent P2002 race idempotently by returning existing invoice for order or retrying number collision
      if (err.code === 'P2002') {
        const fallback = await prisma.invoice.findUnique({ where: { orderId: order.id } });
        if (fallback) {
          createdInvoice = fallback;
          break;
        }
        if (txAttempt < 3) {
          await new Promise((r) => setTimeout(r, 30 * (txAttempt + 1)));
          continue;
        }
      }
      // Retry on transient InnoDB deadlock / write conflict
      const isDeadlock =
        err.code === 'P2034' || String(err.message || '').includes('1213');
      if (isDeadlock && txAttempt < 3) {
        await new Promise((r) => setTimeout(r, 40 * (txAttempt + 1)));
        continue;
      }
      throw err;
    }
  }

  // 4. Render A4 PDF & write outside web root
  const pdfBuffer = await generateInvoicePdfBuffer({
    invoice: serializeInvoiceForApi(createdInvoice),
    storeSettings,
  });

  const { relativePath } = writeInvoicePdfToPrivateDisk({
    customerKey: order.customerId || 'guest',
    invoiceNumber: createdInvoice.invoiceNumber,
    pdfBuffer,
  });

  createdInvoice = await prisma.invoice.update({
    where: { id: createdInvoice.id },
    data: { pdfPath: relativePath },
  });

  // 5. Enqueue background email dispatch if email present
  if (enqueueEmail && order.customerEmail) {
    await enqueueInvoiceJob(order.id, 'EMAIL');
  }

  return createdInvoice;
}

export async function generateCreditNoteForOrder(orderId, reason = 'Order cancelled / returned') {
  const existingCn = await prisma.creditNote.findUnique({ where: { orderId } });
  if (existingCn) return existingCn;

  const invoice = await prisma.invoice.findUnique({
    where: { orderId },
    include: { order: true },
  });
  if (!invoice) return null; // No invoice issued yet -> no Credit Note needed

  const storeSettings = await getOrInitStoreSettings();
  const financialYear = getFinancialYear(new Date());
  await ensureInvoiceCounter(prisma, financialYear);

  const cnPrefixStr = `CN/${financialYear}/`;
  const cn = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw`
      SELECT credit_note_last_number FROM invoice_counters WHERE financial_year = ${financialYear} FOR UPDATE
    `;
    const counterLast = Number(rows?.[0]?.credit_note_last_number ?? 0);
    const existingCns = await tx.creditNote.findMany({
      where: { financialYear },
      select: { creditNoteNumber: true },
    });
    let maxExistingCn = counterLast;
    for (const cnRow of existingCns) {
      if (cnRow.creditNoteNumber?.startsWith(cnPrefixStr)) {
        const suffix = cnRow.creditNoteNumber.slice(cnPrefixStr.length);
        if (/^\d+$/.test(suffix)) {
          const seq = Number(suffix);
          if (seq > maxExistingCn) maxExistingCn = seq;
        }
      }
    }
    const nextCn = Math.max(counterLast, maxExistingCn) + 1;

    await tx.$executeRaw`
      UPDATE invoice_counters SET credit_note_last_number = ${nextCn}, updated_at = NOW(3) WHERE financial_year = ${financialYear}
    `;

    const creditNoteNumber = `${cnPrefixStr}${String(nextCn).padStart(6, '0')}`;

    return tx.creditNote.create({
      data: {
        invoiceId: invoice.id,
        orderId: invoice.orderId,
        creditNoteNumber,
        financialYear,
        reason,
        amountPaise: invoice.netAmountPaise,
        taxSummary: invoice.taxSummary,
      },
    });
  });

  const pdfBuffer = await generateInvoicePdfBuffer({
    invoice: serializeInvoiceForApi(invoice),
    storeSettings,
    creditNote: serializeCreditNoteForApi(cn),
  });

  const { relativePath } = writeInvoicePdfToPrivateDisk({
    customerKey: invoice.order?.customerId || 'guest',
    invoiceNumber: cn.creditNoteNumber,
    pdfBuffer,
  });

  return prisma.creditNote.update({
    where: { id: cn.id },
    data: { pdfPath: relativePath },
  });
}

export async function enqueueInvoiceJob(orderId, type = 'GENERATE') {
  try {
    return await prisma.invoiceJob.upsert({
      where: { orderId_type: { orderId, type } },
      update: {
        status: 'PENDING',
        nextRunAt: new Date(),
      },
      create: {
        orderId,
        type,
        status: 'PENDING',
        attempts: 0,
        nextRunAt: new Date(),
      },
    });
  } catch (err) {
    console.warn(`[InvoiceJob] Could not enqueue ${type} for order ${orderId}:`, err.message);
    return null;
  }
}

export function serializeInvoiceForApi(inv) {
  if (!inv) return null;
  return {
    id: inv.id,
    orderId: inv.orderId,
    invoiceNumber: inv.invoiceNumber,
    invoiceDate: inv.invoiceDate,
    financialYear: inv.financialYear,
    customerSnapshot: inv.customerSnapshot,
    billingAddressSnapshot: inv.billingAddressSnapshot,
    shippingAddressSnapshot: inv.shippingAddressSnapshot,
    itemsSnapshot: inv.itemsSnapshot,
    taxSummary: inv.taxSummary,
    subtotalPaise: Number(inv.subtotalPaise),
    discountPaise: Number(inv.discountPaise),
    shippingPaise: Number(inv.shippingPaise),
    gstTotalPaise: Number(inv.gstTotalPaise),
    netAmountPaise: Number(inv.netAmountPaise),
    emailStatus: inv.emailStatus,
    emailAttempts: inv.emailAttempts,
    emailSentAt: inv.emailSentAt,
    lastError: inv.lastError,
    hasPdf: Boolean(inv.pdfPath),
    createdAt: inv.createdAt,
  };
}

export function serializeCreditNoteForApi(cn) {
  if (!cn) return null;
  return {
    id: cn.id,
    invoiceId: cn.invoiceId,
    orderId: cn.orderId,
    creditNoteNumber: cn.creditNoteNumber,
    issuedAt: cn.issuedAt,
    financialYear: cn.financialYear,
    reason: cn.reason,
    amountPaise: Number(cn.amountPaise),
    taxSummary: cn.taxSummary,
    hasPdf: Boolean(cn.pdfPath),
    createdAt: cn.createdAt,
  };
}
