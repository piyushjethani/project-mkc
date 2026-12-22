import prisma from '../config/prisma.js';
import { isNimbusPostConfigured, syncNimbusOrderTracking } from './nimbuspost.service.js';

const TERMINAL_SHIPMENT_STATUSES = [
  'DELIVERED',
  'CANCELLED',
  'RTO_DELIVERED',
  'RETURNED',
  'PENDING',
  'PENDING_BOOKING',
  'BOOKING_FAILED',
];

/**
 * Sync live tracking checkpoints only for non-terminal shipments that have an AWB number.
 */
export async function syncActiveShipmentsBatch(limit = 20) {
  if (!isNimbusPostConfigured()) {
    return { skipped: true, reason: 'NimbusPost not configured', processed: 0 };
  }

  const activeShipments = await prisma.shipment.findMany({
    where: {
      awbNumber: { not: null },
      shipmentStatus: { notIn: TERMINAL_SHIPMENT_STATUSES },
      order: { status: { notIn: ['DELIVERED', 'CANCELLED'] } },
    },
    include: { order: true },
    orderBy: { updatedAt: 'asc' },
    take: limit,
  });

  let updated = 0;
  for (const shipment of activeShipments) {
    try {
      const res = await syncNimbusOrderTracking(shipment.order);
      if (res.insertedCount > 0) updated += 1;
    } catch (err) {
      console.warn(`[TrackingScheduler] Sync skipped for ${shipment.awbNumber}:`, err.message);
    }
  }

  return {
    skipped: false,
    processed: activeShipments.length,
    updated,
  };
}
