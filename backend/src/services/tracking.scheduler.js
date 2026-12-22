import { isNimbusPostConfigured } from './nimbuspost.service.js';
import { syncActiveShipmentsBatch } from './tracking.service.js';

let schedulerHandle = null;

export function startTrackingScheduler(intervalMs = 15 * 60 * 1000) {
  if (schedulerHandle || process.env.NODE_ENV === 'test') {
    return schedulerHandle;
  }

  schedulerHandle = setInterval(() => {
    if (!isNimbusPostConfigured()) return;
    syncActiveShipmentsBatch().catch((err) => {
      console.warn('[TrackingScheduler] Background tick error:', err.message);
    });
  }, intervalMs);

  if (typeof schedulerHandle.unref === 'function') {
    schedulerHandle.unref();
  }

  console.log('✓ [TrackingScheduler] NimbusPost active shipment sync scheduled (15m interval)');
  return schedulerHandle;
}
