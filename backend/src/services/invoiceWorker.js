import prisma from '../config/prisma.js';
import {
  enqueueInvoiceJob,
  generateCreditNoteForOrder,
  generateInvoiceForOrder,
} from './invoice.service.js';
import { sendInvoiceEmail } from './email.service.js';

const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [60 * 1000, 5 * 60 * 1000, 15 * 60 * 1000]; // 1m, 5m, 15m

export async function processDueInvoiceJobs() {
  const now = new Date();
  const dueJobs = await prisma.invoiceJob.findMany({
    where: {
      status: { in: ['PENDING', 'FAILED'] },
      attempts: { lt: MAX_ATTEMPTS },
      nextRunAt: { lte: now },
    },
    orderBy: { nextRunAt: 'asc' },
    take: 10,
  });

  for (const job of dueJobs) {
    // Claim job atomically
    const claimed = await prisma.invoiceJob.updateMany({
      where: { id: job.id, status: { in: ['PENDING', 'FAILED'] } },
      data: { status: 'PROCESSING' },
    });
    if (claimed.count === 0) continue;

    try {
      if (job.type === 'GENERATE') {
        await generateInvoiceForOrder(job.orderId, { enqueueEmail: true });
      } else if (job.type === 'EMAIL') {
        const inv = await prisma.invoice.findUnique({ where: { orderId: job.orderId } });
        if (!inv) {
          const generated = await generateInvoiceForOrder(job.orderId, { enqueueEmail: false });
          await sendInvoiceEmail(generated.id);
        } else {
          await sendInvoiceEmail(inv.id);
        }
      } else if (job.type === 'CREDIT_NOTE') {
        await generateCreditNoteForOrder(job.orderId, 'Order cancelled / returned');
      }

      await prisma.invoiceJob.update({
        where: { id: job.id },
        data: { status: 'COMPLETED', lastError: null },
      });
    } catch (err) {
      const nextAttempts = job.attempts + 1;
      const delayMs = BACKOFF_MS[Math.min(nextAttempts - 1, BACKOFF_MS.length - 1)];
      await prisma.invoiceJob.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          attempts: nextAttempts,
          nextRunAt: new Date(Date.now() + delayMs),
          lastError: err.message,
        },
      });
      console.warn(
        `[InvoiceWorker] Job ${job.type} for order ${job.orderId} failed (attempt ${nextAttempts}/${MAX_ATTEMPTS}): ${err.message}`
      );
    }
  }
}

/**
 * Fire-and-forget async trigger called right after order confirmation or payment verification.
 * Runs immediately in background without blocking HTTP checkout response, and queues retries on failure.
 */
export function triggerAsyncInvoicePipeline(orderId) {
  setImmediate(async () => {
    try {
      const invoice = await generateInvoiceForOrder(orderId, { enqueueEmail: false });
      try {
        await sendInvoiceEmail(invoice.id);
      } catch (emailErr) {
        console.warn(`[InvoicePipeline] Email queued for retry (${orderId}):`, emailErr.message);
        await enqueueInvoiceJob(orderId, 'EMAIL');
      }
    } catch (genErr) {
      console.warn(`[InvoicePipeline] Generation queued for retry (${orderId}):`, genErr.message);
      await enqueueInvoiceJob(orderId, 'GENERATE');
    }
  });
}

let workerTimer = null;

export function startInvoiceRetryWorker(intervalMs = 30000) {
  if (workerTimer) return workerTimer;
  workerTimer = setInterval(() => {
    processDueInvoiceJobs().catch((err) => {
      console.warn('[InvoiceWorker] Tick error:', err.message);
    });
  }, intervalMs);
  if (typeof workerTimer.unref === 'function') {
    workerTimer.unref();
  }
  console.log('✓ [InvoiceWorker] GST invoice retry worker active (30s interval)');
  return workerTimer;
}
