import prisma from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';

const DEFAULT_BASE_URL = 'https://api.nimbuspost.com/v1';
const REQUEST_TIMEOUT_MS = 12000;
const TOKEN_TTL_MS = 11 * 60 * 60 * 1000; // Refresh proactively before 12h/24h expiry

let cachedToken = null;
let cachedTokenExpiry = 0;

export function getNimbusPostBaseUrl() {
  return String(process.env.NIMBUSPOST_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

export function isNimbusPostConfigured() {
  const hasLoginCreds = Boolean(
    process.env.NIMBUSPOST_EMAIL?.trim() && process.env.NIMBUSPOST_PASSWORD?.trim()
  );
  const hasApiKey = Boolean(process.env.NIMBUSPOST_API_KEY?.trim());
  return hasLoginCreds || hasApiKey;
}

export function clearNimbusPostTokenCache() {
  cachedToken = null;
  cachedTokenExpiry = 0;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new AppError('NimbusPost API request timed out. Please try again.', 504);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Authenticate against NimbusPost v1 (`POST /users/login`) and cache JWT token in memory.
 */
export async function authenticateNimbusPost(forceRefresh = false) {
  if (!isNimbusPostConfigured()) {
    throw new AppError(
      'NimbusPost credentials are not configured. Set NIMBUSPOST_EMAIL and NIMBUSPOST_PASSWORD (or NIMBUSPOST_API_KEY) in backend/.env.',
      503
    );
  }

  if (!forceRefresh && cachedToken && Date.now() < cachedTokenExpiry) {
    return cachedToken;
  }

  const email = process.env.NIMBUSPOST_EMAIL?.trim();
  const password = process.env.NIMBUSPOST_PASSWORD?.trim();
  const apiKey = process.env.NIMBUSPOST_API_KEY?.trim();

  if (email && password) {
    const baseUrl = getNimbusPostBaseUrl();
    const res = await fetchWithTimeout(`${baseUrl}/users/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const json = await res.json().catch(() => ({}));
    const token =
      typeof json?.data === 'string'
        ? json.data
        : json?.data?.token || json?.token || null;

    if (!res.ok || json?.status === false || !token) {
      clearNimbusPostTokenCache();
      throw new AppError(
        json?.message || 'NimbusPost authentication failed. Verify NIMBUSPOST_EMAIL and NIMBUSPOST_PASSWORD.',
        401
      );
    }

    cachedToken = token;
    cachedTokenExpiry = Date.now() + TOKEN_TTL_MS;
    return cachedToken;
  }

  if (apiKey) {
    cachedToken = apiKey;
    cachedTokenExpiry = Date.now() + TOKEN_TTL_MS;
    return cachedToken;
  }

  throw new AppError('NimbusPost credentials missing.', 503);
}

/**
 * Authenticated NimbusPost HTTP helper with automatic 401 token refresh & retry.
 */
export async function nimbusRequest(endpointPath, { method = 'GET', body = null, retryOnAuth = true } = {}) {
  const token = await authenticateNimbusPost(false);
  const baseUrl = getNimbusPostBaseUrl();
  const url = `${baseUrl}${endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`}`;

  const headers = {
    Authorization: `Bearer ${token}`,
  };
  if (process.env.NIMBUSPOST_API_KEY?.trim()) {
    headers['NP-API-KEY'] = process.env.NIMBUSPOST_API_KEY.trim();
  }
  if (body !== null && body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetchWithTimeout(url, {
    method,
    headers,
    ...(body !== null && body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (res.status === 401 && retryOnAuth) {
    clearNimbusPostTokenCache();
    const refreshedToken = await authenticateNimbusPost(true);
    headers.Authorization = `Bearer ${refreshedToken}`;
    const retryRes = await fetchWithTimeout(url, {
      method,
      headers,
      ...(body !== null && body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const retryJson = await retryRes.json().catch(() => ({}));
    if (!retryRes.ok || retryJson?.status === false) {
      throw new AppError(
        retryJson?.message || `NimbusPost API failed (${retryRes.status}).`,
        retryRes.status >= 400 ? retryRes.status : 502
      );
    }
    return retryJson;
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.status === false) {
    throw new AppError(
      json?.message || `NimbusPost API failed (${res.status}).`,
      res.status >= 400 ? res.status : 502
    );
  }

  return json;
}

/**
 * Resolve registered pickup warehouse details from backend configuration / database.
 */
export async function getPickupWarehouseConfig() {
  const [shopSettings, storeSettings] = await Promise.all([
    prisma.shopSettings.findUnique({ where: { id: 'default' } }).catch(() => null),
    prisma.storeSetting.findUnique({ where: { id: 'default' } }).catch(() => null),
  ]);

  const warehouseName =
    process.env.NIMBUSPOST_PICKUP_WAREHOUSE?.trim() || 'Primary';
  const envPickup = process.env.NIMBUSPOST_PICKUP_PINCODE?.trim();
  const pincode = /^\d{6}$/.test(envPickup || '')
    ? envPickup
    : '302001';
  const rawPhone =
    process.env.NIMBUSPOST_PICKUP_PHONE?.trim() ||
    storeSettings?.phone1 ||
    shopSettings?.phone ||
    '9829356967';
  const cleanPhone = String(rawPhone).replace(/\D/g, '').slice(-10) || '9829356967';

  return {
    warehouseName,
    contactName: shopSettings?.founderName || 'Muskan Collection Dispatch',
    address: storeSettings?.address || shopSettings?.address || 'Shop No. 13 & 26, D Plaza, Azad Chowk',
    city: storeSettings?.city || shopSettings?.city || 'Bhilwara',
    state: storeSettings?.state || shopSettings?.state || 'Rajasthan',
    pincode: String(pincode).trim(),
    phone: cleanPhone,
    shopSettings,
  };
}

/**
 * Compute aggregate package weight (grams) and outer box dimensions (cm) from MySQL products.
 */
export async function computeOrderPackageMetrics(order) {
  const { resolveShipmentPackageMetrics } = await import('./shippingCalculator.service.js');
  const items = Array.isArray(order?.items) ? order.items : [];
  const metrics = await resolveShipmentPackageMetrics({ items });
  return {
    weightGrams: metrics.actualWeightGrams,
    lengthCm: metrics.dimensions.lengthCm,
    breadthCm: metrics.dimensions.breadthCm,
    heightCm: metrics.dimensions.heightCm,
    actualWeightKg: metrics.actualWeightKg,
    volumetricWeightKg: metrics.volumetricWeightKg,
    chargeableWeightKg: metrics.chargeableWeightKg,
    volumetricDivisor: metrics.dimensions.divisor,
  };
}

export function normalizeNimbusStatus(rawStatus) {
  const s = String(rawStatus || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (['DELIVERED', 'DLVD'].includes(s)) {
    return { orderStatus: 'DELIVERED', shipmentStatus: 'DELIVERED', pickupStatus: 'PICKED_UP' };
  }
  if (['OUT_FOR_DELIVERY', 'OFD'].includes(s)) {
    return { orderStatus: 'DISPATCHED', shipmentStatus: 'OUT_FOR_DELIVERY', pickupStatus: 'PICKED_UP' };
  }
  if (['IN_TRANSIT', 'SHIPPED', 'TRANSIT', 'DISPATCHED', 'REACHED_AT_DESTINATION'].includes(s)) {
    return { orderStatus: 'DISPATCHED', shipmentStatus: 'IN_TRANSIT', pickupStatus: 'PICKED_UP' };
  }
  if (['PICKED_UP', 'PICKEDUP'].includes(s)) {
    return { orderStatus: 'DISPATCHED', shipmentStatus: 'PICKED_UP', pickupStatus: 'PICKED_UP' };
  }
  if (['PICKUP_SCHEDULED', 'MANIFESTED', 'OUT_FOR_PICKUP'].includes(s)) {
    return { orderStatus: 'PROCESSING', shipmentStatus: s, pickupStatus: 'SCHEDULED' };
  }
  if (['BOOKED', 'AWB_ASSIGNED', 'READY_TO_SHIP', 'PROCESSING', 'PACKED'].includes(s)) {
    return { orderStatus: 'PROCESSING', shipmentStatus: s, pickupStatus: 'NOT_SCHEDULED' };
  }
  if (['NDR', 'UNDELIVERED', 'FAILED', 'DELIVERY_FAILED', 'ATTEMPTED'].includes(s)) {
    return { orderStatus: 'DISPATCHED', shipmentStatus: 'NDR', pickupStatus: 'PICKED_UP', isNdr: true };
  }
  if (['RTO', 'RTO_INITIATED', 'RTO_IN_TRANSIT', 'RTO_OFD'].includes(s)) {
    return { orderStatus: 'DISPATCHED', shipmentStatus: s, pickupStatus: 'PICKED_UP', isRto: true };
  }
  if (['RTO_DELIVERED', 'RETURNED'].includes(s)) {
    return { orderStatus: 'CANCELLED', shipmentStatus: s, pickupStatus: 'PICKED_UP', isRto: true };
  }
  if (['CANCELLED', 'CANCELED'].includes(s)) {
    return { orderStatus: 'CANCELLED', shipmentStatus: 'CANCELLED', pickupStatus: 'CANCELLED' };
  }

  return { orderStatus: 'PROCESSING', shipmentStatus: s || 'IN_TRANSIT', pickupStatus: 'SCHEDULED' };
}

/**
 * Check PIN serviceability and fetch courier rates via NimbusPost (`POST /courier/serviceability`).
 * Delegates to the centralized shippingCalculator service for consistent volumetric/rate rules.
 */
export async function checkNimbusPostServiceability({
  pincode,
  originPincode = '',
  subtotal = 0,
  paymentMethod = 'ONLINE',
  items = null,
  weightGrams = null,
  lengthCm = null,
  breadthCm = null,
  heightCm = null,
  courierId = null,
  source = 'CHECKOUT',
  bypassCache = false,
}) {
  const { calculateStandardizedShipping } = await import('./shippingCalculator.service.js');
  return calculateStandardizedShipping({
    originPincode,
    destinationPincode: pincode,
    subtotal,
    paymentMethod,
    items,
    weightKg: weightGrams !== null && weightGrams !== undefined ? Number(weightGrams) / 1000 : null,
    lengthCm,
    breadthCm,
    heightCm,
    courierId,
    source,
    bypassCache,
  });
}

/**
 * Create/book shipment on NimbusPost (`POST /shipments`) & save in MySQL `shipments`.
 * Enforces payment/confirmation rules, prevents duplicate shipments, and saves errors safely.
 */
export async function createNimbusShipmentForOrder(
  orderId,
  { courierId = null, force = false } = {}
) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      shipment: true,
    },
  });

  if (!order) {
    throw new AppError('Order not found.', 404);
  }
  if (order.status === 'CANCELLED') {
    throw new AppError('Cannot create a shipment for a cancelled order.', 400);
  }

  if (String(order.paymentStatus || '').toUpperCase() !== 'PAID') {
    throw new AppError(
      'Cannot create a shipment for an unpaid prepaid order.',
      400
    );
  }

  // Prevent duplicate shipment creation
  if (order.shipment?.awbNumber && !force) {
    return prisma.order.findUnique({
      where: { id: order.id },
      include: { items: true, shipment: true },
    });
  }

  const metrics = await computeOrderPackageMetrics(order);
  const warehouse = await getPickupWarehouseConfig();

  if (!isNimbusPostConfigured()) {
    throw new AppError(
      'NimbusPost API credentials are missing. Please configure NIMBUSPOST_EMAIL and NIMBUSPOST_PASSWORD in backend/.env before creating live shipments.',
      503
    );
  }

  const npPayload = {
    order_number: order.orderNumber,
    shipping_charges: Number(order.deliveryCharge || 0),
    discount: Number(order.discountAmount || 0),
    cod_charges: 0,
    payment_type: 'prepaid',
    order_amount: Number(order.total),
    package_weight: metrics.weightGrams,
    package_length: metrics.lengthCm,
    package_breadth: metrics.breadthCm,
    package_height: metrics.heightCm,
    request_auto_pickup: 'no',
    ...(courierId ? { courier_id: courierId } : {}),
    consignee: {
      name: order.customerName,
      address: order.shippingAddress,
      address_2: '',
      city: order.city,
      state: order.state,
      pincode: order.pincode,
      phone: String(order.customerPhone).replace(/\D/g, '').slice(-10),
    },
    pickup: {
      warehouse_name: warehouse.warehouseName,
      name: warehouse.contactName,
      address: warehouse.address,
      city: warehouse.city,
      state: warehouse.state,
      pincode: warehouse.pincode,
      phone: warehouse.phone,
    },
    order_items: (order.items || []).map((item) => ({
      name: item.productName,
      qty: String(item.quantity || 1),
      price: String(Number(item.unitPrice || 0)),
      sku: item.productSku || `SKU-${item.id}`,
    })),
    is_insurance: 'no',
    tags: 'Muskan Collection Boutique',
  };

  try {
    const npRes = await nimbusRequest('/shipments', {
      method: 'POST',
      body: npPayload,
    });

    const data = npRes?.data || {};
    const awbNumber = data.awb_number ? String(data.awb_number) : null;
    const nimbuspostShipmentId = data.shipment_id ? String(data.shipment_id) : null;
    const nimbuspostOrderId = data.order_id ? String(data.order_id) : order.orderNumber;
    const courierName = data.courier_name ? String(data.courier_name) : 'NimbusPost Partner';
    const assignedCourierId = data.courier_id ? String(data.courier_id) : courierId ? String(courierId) : null;
    const labelUrl = data.label ? String(data.label) : null;
    const trackingUrl = awbNumber
      ? `https://ship.nimbuspost.com/shipping/tracking/${encodeURIComponent(awbNumber)}`
      : null;

    const shipmentStatus = awbNumber ? 'AWB_ASSIGNED' : 'BOOKED';
    const nextOrderStatus = order.status === 'NEW' ? 'CONFIRMED' : order.status;

    const saved = await prisma.$transaction(async (tx) => {
      const shipmentRecord = await tx.shipment.upsert({
        where: { orderId: order.id },
        update: {
          nimbuspostOrderId,
          nimbuspostShipmentId,
          awbNumber,
          courierId: assignedCourierId,
          courierName,
          trackingUrl,
          shipmentStatus,
          labelUrl,
          packageWeightGrams: metrics.weightGrams,
          packageLengthCm: metrics.lengthCm,
          packageBreadthCm: metrics.breadthCm,
          packageHeightCm: metrics.heightCm,
          errorMessage: null,
          rawPayload: npRes,
        },
        create: {
          orderId: order.id,
          nimbuspostOrderId,
          nimbuspostShipmentId,
          awbNumber,
          courierId: assignedCourierId,
          courierName,
          trackingUrl,
          shipmentStatus,
          pickupStatus: 'NOT_SCHEDULED',
          labelUrl,
          packageWeightGrams: metrics.weightGrams,
          packageLengthCm: metrics.lengthCm,
          packageBreadthCm: metrics.breadthCm,
          packageHeightCm: metrics.heightCm,
          rawPayload: npRes,
        },
      });

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          courier: courierName,
          trackingNumber: awbNumber,
          awbCode: awbNumber,
          shipmentId: nimbuspostShipmentId,
          trackingUrl,
          shipmentStatus,
          status: nextOrderStatus,
        },
        include: { items: true, shipment: true },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: nextOrderStatus,
          location: `${warehouse.city}, ${warehouse.state}`,
          eventCode: shipmentStatus,
          source: 'NIMBUSPOST',
          eventTimestamp: new Date(),
          notes: awbNumber
            ? `NimbusPost shipment booked with ${courierName}. AWB: ${awbNumber}.`
            : `NimbusPost shipment created (${nimbuspostShipmentId || order.orderNumber}).`,
        },
      });

      await tx.shipmentTrackingEvent.create({
        data: {
          orderId: order.id,
          shipmentId: shipmentRecord.id,
          awbNumber,
          status: shipmentStatus,
          courierRemarks: `Shipment booked via NimbusPost (${courierName}).`,
          location: `${warehouse.city}, ${warehouse.state}`,
          eventDate: new Date(),
          source: 'NIMBUSPOST',
        },
      });

      return updatedOrder;
    });

    return saved;
  } catch (err) {
    // Persist shipment booking error without losing the original order
    await prisma.shipment
      .upsert({
        where: { orderId: order.id },
        update: {
          errorMessage: err.message,
          shipmentStatus: order.shipment?.awbNumber ? order.shipment.shipmentStatus : 'BOOKING_FAILED',
        },
        create: {
          orderId: order.id,
          shipmentStatus: 'BOOKING_FAILED',
          pickupStatus: 'NOT_SCHEDULED',
          packageWeightGrams: metrics.weightGrams,
          packageLengthCm: metrics.lengthCm,
          packageBreadthCm: metrics.breadthCm,
          packageHeightCm: metrics.heightCm,
          errorMessage: err.message,
        },
      })
      .catch(() => {});

    throw err;
  }
}

/**
 * Request courier pickup & generate manifest for an existing NimbusPost shipment.
 */
export async function requestNimbusPickup(orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { shipment: true },
  });
  if (!order) throw new AppError('Order not found.', 404);

  const awb = order.shipment?.awbNumber || order.awbCode;
  if (!awb) {
    throw new AppError('Cannot schedule pickup before an AWB number is generated.', 400);
  }

  if (order.shipment?.pickupStatus === 'SCHEDULED' || order.shipment?.pickupStatus === 'PICKED_UP') {
    return order.shipment;
  }

  // NimbusPost triggers pickup & manifest generation via POST /shipments/manifest
  const npRes = await nimbusRequest('/shipments/manifest', {
    method: 'POST',
    body: { awbs: [awb] },
  });

  const manifestUrl =
    npRes?.data?.manifest_url ||
    npRes?.data?.url ||
    (typeof npRes?.data === 'string' && npRes.data.startsWith('http') ? npRes.data : null);

  const updated = await prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.update({
      where: { orderId: order.id },
      data: {
        pickupStatus: 'SCHEDULED',
        pickupScheduledAt: new Date(),
        shipmentStatus: 'PICKUP_SCHEDULED',
        ...(manifestUrl ? { manifestUrl } : {}),
        errorMessage: null,
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: {
        shipmentStatus: 'PICKUP_SCHEDULED',
        status: order.status === 'NEW' || order.status === 'CONFIRMED' ? 'PROCESSING' : order.status,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: order.status === 'NEW' || order.status === 'CONFIRMED' ? 'PROCESSING' : order.status,
        eventCode: 'PICKUP_SCHEDULED',
        source: 'NIMBUSPOST',
        eventTimestamp: new Date(),
        notes: `Courier pickup scheduled & manifest generated for AWB ${awb}.`,
      },
    });

    await tx.shipmentTrackingEvent.create({
      data: {
        orderId: order.id,
        shipmentId: shipment.id,
        awbNumber: awb,
        status: 'PICKUP_SCHEDULED',
        courierRemarks: 'Pickup requested via NimbusPost.',
        eventDate: new Date(),
        source: 'NIMBUSPOST',
      },
    });

    return shipment;
  });

  return updated;
}

/**
 * Fetch or generate shipping label URL via NimbusPost (`POST /shipments/label`).
 */
export async function fetchNimbusLabel(orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { shipment: true },
  });
  if (!order) throw new AppError('Order not found.', 404);

  const awb = order.shipment?.awbNumber || order.awbCode;
  if (!awb) throw new AppError('No AWB number found for label generation.', 400);

  if (order.shipment?.labelUrl) {
    return { awbNumber: awb, labelUrl: order.shipment.labelUrl };
  }

  const npRes = await nimbusRequest('/shipments/label', {
    method: 'POST',
    body: { awbs: [awb] },
  });

  const labelUrl =
    npRes?.data?.label_url ||
    npRes?.data?.url ||
    (Array.isArray(npRes?.data) ? npRes.data[0] : null) ||
    (typeof npRes?.data === 'string' ? npRes.data : null);

  if (!labelUrl) {
    throw new AppError('NimbusPost did not return a shipping label URL for this AWB.', 502);
  }

  await prisma.shipment.update({
    where: { orderId: order.id },
    data: { labelUrl: String(labelUrl) },
  });

  return { awbNumber: awb, labelUrl: String(labelUrl) };
}

/**
 * Generate / retrieve manifest URL via NimbusPost (`POST /shipments/manifest`).
 */
export async function generateNimbusManifest(orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { shipment: true },
  });
  if (!order) throw new AppError('Order not found.', 404);

  const awb = order.shipment?.awbNumber || order.awbCode;
  if (!awb) throw new AppError('No AWB number found for manifest generation.', 400);

  if (order.shipment?.manifestUrl) {
    return { awbNumber: awb, manifestUrl: order.shipment.manifestUrl };
  }

  const npRes = await nimbusRequest('/shipments/manifest', {
    method: 'POST',
    body: { awbs: [awb] },
  });

  const manifestUrl =
    npRes?.data?.manifest_url ||
    npRes?.data?.url ||
    (typeof npRes?.data === 'string' ? npRes.data : null);

  if (manifestUrl && order.shipment) {
    await prisma.shipment.update({
      where: { orderId: order.id },
      data: {
        manifestUrl: String(manifestUrl),
        pickupStatus: order.shipment.pickupStatus === 'NOT_SCHEDULED' ? 'SCHEDULED' : order.shipment.pickupStatus,
      },
    });
  }

  return {
    awbNumber: awb,
    manifestUrl: manifestUrl ? String(manifestUrl) : null,
    raw: npRes?.data || null,
  };
}

/**
 * Cancel an active NimbusPost shipment before dispatch (`POST /shipments/cancel`).
 */
export async function cancelNimbusShipment(orderId, reason = 'Cancelled by admin') {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { shipment: true },
  });
  if (!order) throw new AppError('Order not found.', 404);

  const awb = order.shipment?.awbNumber || order.awbCode;
  if (!awb) throw new AppError('No AWB number found to cancel.', 400);

  if (order.shipment?.shipmentStatus === 'CANCELLED') {
    return order.shipment;
  }

  await nimbusRequest('/shipments/cancel', {
    method: 'POST',
    body: { awb },
  });

  return prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.update({
      where: { orderId: order.id },
      data: {
        shipmentStatus: 'CANCELLED',
        pickupStatus: 'CANCELLED',
        errorMessage: null,
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: { shipmentStatus: 'CANCELLED' },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: order.status,
        eventCode: 'SHIPMENT_CANCELLED',
        source: 'NIMBUSPOST',
        eventTimestamp: new Date(),
        notes: `NimbusPost shipment ${awb} cancelled (${reason}).`,
      },
    });

    await tx.shipmentTrackingEvent.create({
      data: {
        orderId: order.id,
        shipmentId: shipment.id,
        awbNumber: awb,
        status: 'CANCELLED',
        courierRemarks: `Shipment cancelled: ${reason}`,
        eventDate: new Date(),
        source: 'NIMBUSPOST',
      },
    });

    return shipment;
  });
}

/**
 * Fetch live tracking checkpoints from NimbusPost (`GET /shipments/track/:awb`)
 * and store deduplicated events in `shipment_tracking_events` + `OrderStatusHistory`.
 */
export async function syncNimbusOrderTracking(orderOrId) {
  const order =
    typeof orderOrId === 'string'
      ? await prisma.order.findUnique({ where: { id: orderOrId }, include: { shipment: true } })
      : orderOrId?.shipment
      ? orderOrId
      : await prisma.order.findUnique({ where: { id: orderOrId.id }, include: { shipment: true } });

  if (!order) throw new AppError('Order not found.', 404);

  if (!isNimbusPostConfigured()) {
    return {
      synced: false,
      configured: false,
      liveTrackingAvailable: false,
      message: 'Showing stored tracking updates. NimbusPost API credentials are not configured.',
    };
  }

  const awb = order.shipment?.awbNumber || order.awbCode || order.trackingNumber;
  if (!awb) {
    return {
      synced: false,
      configured: true,
      liveTrackingAvailable: false,
      message: 'AWB has not been assigned to this order yet.',
    };
  }

  // Legacy/seeded local AWBs without a NimbusPost shipment ID are not registered on NimbusPost
  const hasNimbusRecord = Boolean(order.shipment?.nimbuspostShipmentId || order.shipmentId);
  const isLegacyLocalAwb = /^(MCBD|MCDL|BD-)/i.test(String(awb).trim());
  if (!hasNimbusRecord && isLegacyLocalAwb) {
    return {
      synced: false,
      configured: true,
      liveTrackingAvailable: false,
      message: 'Showing stored order tracking history.',
    };
  }

  try {
    const npRes = await nimbusRequest(`/shipments/track/${encodeURIComponent(awb)}`, {
      method: 'GET',
    });

    const trackInfo = npRes?.data || {};
    const checkpoints = Array.isArray(trackInfo?.history)
      ? trackInfo.history
      : Array.isArray(trackInfo?.scans)
      ? trackInfo.scans
      : [];

    const existingEvents = await prisma.shipmentTrackingEvent.findMany({
      where: { orderId: order.id },
    });

    const isDup = (cand) =>
      existingEvents.some((ev) => {
        const diff = Math.abs(new Date(ev.eventDate).getTime() - new Date(cand.eventDate).getTime());
        return (
          String(ev.status).toUpperCase() === String(cand.status).toUpperCase() &&
          String(ev.courierRemarks || '').trim() === String(cand.courierRemarks || '').trim() &&
          diff < 60000
        );
      });

    let insertedCount = 0;
    const latestRawStatus = trackInfo?.status || checkpoints[0]?.status || order.shipmentStatus;
    const mappedLatest = normalizeNimbusStatus(latestRawStatus);

    await prisma.$transaction(async (tx) => {
      for (const cp of [...checkpoints].reverse()) {
        const cpDate = cp?.event_time || cp?.date ? new Date(cp.event_time || cp.date) : new Date();
        const eventDate = Number.isNaN(cpDate.getTime()) ? new Date() : cpDate;
        const cpStatus = String(cp?.status || cp?.status_code || 'IN_TRANSIT').toUpperCase();
        const cpRemarks = String(cp?.message || cp?.activity || cp?.remarks || cpStatus);
        const cpLocation = cp?.location || order.city || null;

        const candidate = {
          orderId: order.id,
          shipmentId: order.shipment?.id || null,
          awbNumber: awb,
          status: cpStatus,
          courierRemarks: cpRemarks,
          location: cpLocation,
          eventDate,
          source: 'NIMBUSPOST',
        };

        if (!isDup(candidate)) {
          await tx.shipmentTrackingEvent.create({ data: candidate });
          existingEvents.push(candidate);

          const mappedCp = normalizeNimbusStatus(cpStatus);
          await tx.orderStatusHistory.create({
            data: {
              orderId: order.id,
              status: mappedCp.orderStatus,
              eventCode: mappedCp.shipmentStatus,
              location: cpLocation,
              notes: cpRemarks,
              source: 'NIMBUSPOST',
              eventTimestamp: eventDate,
            },
          });
          insertedCount += 1;
        }
      }

      const orderUpdates = {
        shipmentStatus: mappedLatest.shipmentStatus,
        ...(order.status !== 'CANCELLED' ? { status: mappedLatest.orderStatus } : {}),
      };
      if (mappedLatest.shipmentStatus === 'PICKED_UP' && !order.pickedUpAt) {
        orderUpdates.pickedUpAt = new Date();
      }
      if (mappedLatest.orderStatus === 'DELIVERED' && !order.deliveredAt) {
        orderUpdates.deliveredAt = new Date();
      }
      if (trackInfo?.edd) {
        const parsedEdd = new Date(trackInfo.edd);
        if (!Number.isNaN(parsedEdd.getTime())) orderUpdates.estimatedDelivery = parsedEdd;
      }

      await tx.order.update({ where: { id: order.id }, data: orderUpdates });

      if (order.shipment) {
        await tx.shipment.update({
          where: { id: order.shipment.id },
          data: {
            shipmentStatus: mappedLatest.shipmentStatus,
            pickupStatus: mappedLatest.pickupStatus || order.shipment.pickupStatus,
            ...(mappedLatest.isRto ? { isRto: true } : {}),
            ...(mappedLatest.isNdr ? { ndrStatus: 'ACTION_REQUIRED' } : {}),
          },
        });
      }
    });

    return {
      synced: true,
      configured: true,
      liveTrackingAvailable: true,
      insertedCount,
      message:
        insertedCount > 0
          ? 'Live NimbusPost tracking updated.'
          : 'Tracking is up to date with NimbusPost.',
    };
  } catch (err) {
    const msg = String(err?.message || '');
    if (/record not found|no record|awb not found/i.test(msg)) {
      return {
        synced: false,
        configured: true,
        liveTrackingAvailable: false,
        notFoundInCourier: true,
        message: 'Shipment is awaiting live courier scan updates. Showing stored order updates.',
      };
    }
    console.warn('[NimbusPost] Tracking sync failed gracefully:', msg);
    return {
      synced: false,
      configured: true,
      liveTrackingAvailable: false,
      message: 'Live NimbusPost tracking temporarily unavailable. Showing stored updates.',
    };
  }
}

/**
 * Fetch NDR list from NimbusPost (`GET /ndrs`) and sync with local shipments.
 */
export async function listNimbusNdrs() {
  if (!isNimbusPostConfigured()) {
    const localNdrs = await prisma.shipment.findMany({
      where: {
        OR: [{ ndrStatus: { not: null } }, { shipmentStatus: 'NDR' }, { isRto: true }],
      },
      include: { order: true },
      orderBy: { updatedAt: 'desc' },
    });
    return { source: 'local', items: localNdrs };
  }

  const npRes = await nimbusRequest('/ndrs', { method: 'GET' });
  const list = Array.isArray(npRes?.data) ? npRes.data : [];
  return { source: 'nimbuspost', items: list };
}

/**
 * Submit an NDR action (`re-attempt` or `return`) via NimbusPost (`POST /ndrs/action`).
 */
export async function submitNimbusNdrAction(orderId, { action, comments = '', deferredDate = '', phone = '', address = '' }) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { shipment: true },
  });
  if (!order) throw new AppError('Order not found.', 404);

  const awb = order.shipment?.awbNumber || order.awbCode;
  if (!awb) throw new AppError('Order has no AWB for NDR action.', 400);

  const npAction = action === 'rto' || action === 'return' ? 'return' : 're-attempt';

  const body = [
    {
      awb,
      action: npAction,
      action_data: {
        ...(deferredDate ? { deferred_date: deferredDate } : {}),
        ...(comments ? { comments } : {}),
        ...(phone ? { phone } : {}),
        ...(address ? { address } : {}),
      },
    },
  ];

  const npRes = await nimbusRequest('/ndrs/action', {
    method: 'POST',
    body,
  });

  const nextShipmentStatus = npAction === 'return' ? 'RTO_INITIATED' : 'NDR_REATTEMPT_REQUESTED';

  await prisma.$transaction(async (tx) => {
    if (order.shipment) {
      await tx.shipment.update({
        where: { id: order.shipment.id },
        data: {
          ndrStatus: npAction === 'return' ? 'RTO_REQUESTED' : 'REATTEMPT_REQUESTED',
          isRto: npAction === 'return' ? true : order.shipment.isRto,
          shipmentStatus: nextShipmentStatus,
        },
      });
    }
    await tx.order.update({
      where: { id: order.id },
      data: { shipmentStatus: nextShipmentStatus },
    });
    await tx.shipmentTrackingEvent.create({
      data: {
        orderId: order.id,
        shipmentId: order.shipment?.id || null,
        awbNumber: awb,
        status: nextShipmentStatus,
        courierRemarks: `Admin submitted NDR action: ${npAction}${comments ? ` (${comments})` : ''}`,
        eventDate: new Date(),
        source: 'ADMIN',
      },
    });
  });

  return { awbNumber: awb, action: npAction, response: npRes?.data || null };
}
