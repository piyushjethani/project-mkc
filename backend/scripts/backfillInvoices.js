import dotenv from 'dotenv';
import prisma from '../src/config/prisma.js';
import { generateInvoiceForOrder } from '../src/services/invoice.service.js';

dotenv.config();

const isDryRun = process.argv.includes('--dry-run');

async function backfillInvoices() {
  console.log(`[Backfill] Starting GST invoice backfill (dryRun=${isDryRun})...`);

  const confirmedOrders = await prisma.order.findMany({
    where: {
      invoice: null,
      OR: [
        { status: { in: ['CONFIRMED', 'PROCESSING', 'DISPATCHED', 'DELIVERED'] } },
        { paymentStatus: 'PAID' },
      ],
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentStatus: true,
      total: true,
      createdAt: true,
    },
  });

  console.log(`[Backfill] Found ${confirmedOrders.length} confirmed order(s) without an invoice.`);

  if (isDryRun) {
    for (const o of confirmedOrders) {
      console.log(
        `  [DRY RUN] Would generate invoice for #${o.orderNumber} (${o.status}, Rs.${Number(o.total)})`
      );
    }
    return;
  }

  let generated = 0;
  let failed = 0;

  for (const o of confirmedOrders) {
    try {
      const inv = await generateInvoiceForOrder(o.id, { enqueueEmail: false });
      console.log(`  ✓ Generated ${inv.invoiceNumber} for order #${o.orderNumber}`);
      generated += 1;
    } catch (err) {
      console.error(`  ✗ Failed for #${o.orderNumber}: ${err.message}`);
      failed += 1;
    }
  }

  console.log(`[Backfill] Completed. Generated=${generated}, Failed=${failed}`);
}

backfillInvoices()
  .catch((err) => {
    console.error('[Backfill] Fatal error:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
