import prisma from '../config/prisma.js';

const SHIPROCKET_BASE = 'https://apiv2.shiprocket.in/v1/external';
let cachedShiprocketToken = null;
let cachedTokenExpiry = 0;

// Major Indian Metro 3-digit PIN prefix map for City/State auto-fill
const METRO_3_PREFIX = {
  '110': { city: 'New Delhi', state: 'Delhi NCR', zone: 'METRO' },
  '122': { city: 'Gurugram', state: 'Haryana', zone: 'METRO' },
  '201': { city: 'Noida', state: 'Uttar Pradesh', zone: 'METRO' },
  '302': { city: 'Jaipur', state: 'Rajasthan', zone: 'METRO' },
  '380': { city: 'Ahmedabad', state: 'Gujarat', zone: 'METRO' },
  '395': { city: 'Surat', state: 'Gujarat', zone: 'METRO' },
  '400': { city: 'Mumbai', state: 'Maharashtra', zone: 'LOCAL' },
  '401': { city: 'Thane / MMR', state: 'Maharashtra', zone: 'LOCAL' },
  '411': { city: 'Pune', state: 'Maharashtra', zone: 'METRO' },
  '440': { city: 'Nagpur', state: 'Maharashtra', zone: 'REST_OF_INDIA' },
  '452': { city: 'Indore', state: 'Madhya Pradesh', zone: 'REST_OF_INDIA' },
  '462': { city: 'Bhopal', state: 'Madhya Pradesh', zone: 'REST_OF_INDIA' },
  '500': { city: 'Hyderabad', state: 'Telangana', zone: 'METRO' },
  '560': { city: 'Bengaluru', state: 'Karnataka', zone: 'METRO' },
  '600': { city: 'Chennai', state: 'Tamil Nadu', zone: 'METRO' },
  '641': { city: 'Coimbatore', state: 'Tamil Nadu', zone: 'REST_OF_INDIA' },
  '682': { city: 'Kochi', state: 'Kerala', zone: 'REST_OF_INDIA' },
  '700': { city: 'Kolkata', state: 'West Bengal', zone: 'METRO' },
  '751': { city: 'Bhubaneswar', state: 'Odisha', zone: 'REST_OF_INDIA' },
  '781': { city: 'Guwahati', state: 'Assam', zone: 'SPECIAL_ZONE' },
  '800': { city: 'Patna', state: 'Bihar', zone: 'REST_OF_INDIA' },
  '226': { city: 'Lucknow', state: 'Uttar Pradesh', zone: 'METRO' },
  '160': { city: 'Chandigarh', state: 'Punjab', zone: 'METRO' },
};

// 2-digit Indian Postal Circle Map
const STATE_2_PREFIX = [
  { min: 11, max: 11, state: 'Delhi NCR', zone: 'METRO' },
  { min: 12, max: 13, state: 'Haryana', zone: 'REST_OF_INDIA' },
  { min: 14, max: 16, state: 'Punjab', zone: 'REST_OF_INDIA' },
  { min: 17, max: 17, state: 'Himachal Pradesh', zone: 'SPECIAL_ZONE' },
  { min: 18, max: 19, state: 'Jammu & Kashmir', zone: 'SPECIAL_ZONE' },
  { min: 20, max: 28, state: 'Uttar Pradesh', zone: 'REST_OF_INDIA' },
  { min: 30, max: 34, state: 'Rajasthan', zone: 'REST_OF_INDIA' },
  { min: 36, max: 39, state: 'Gujarat', zone: 'REST_OF_INDIA' },
  { min: 40, max: 44, state: 'Maharashtra', zone: 'REST_OF_INDIA' },
  { min: 45, max: 48, state: 'Madhya Pradesh', zone: 'REST_OF_INDIA' },
  { min: 49, max: 49, state: 'Chhattisgarh', zone: 'REST_OF_INDIA' },
  { min: 50, max: 50, state: 'Telangana', zone: 'REST_OF_INDIA' },
  { min: 51, max: 53, state: 'Andhra Pradesh', zone: 'REST_OF_INDIA' },
  { min: 56, max: 59, state: 'Karnataka', zone: 'REST_OF_INDIA' },
  { min: 60, max: 64, state: 'Tamil Nadu', zone: 'REST_OF_INDIA' },
  { min: 67, max: 69, state: 'Kerala', zone: 'REST_OF_INDIA' },
  { min: 70, max: 74, state: 'West Bengal', zone: 'REST_OF_INDIA' },
  { min: 75, max: 77, state: 'Odisha', zone: 'REST_OF_INDIA' },
  { min: 78, max: 78, state: 'Assam', zone: 'SPECIAL_ZONE' },
  { min: 79, max: 79, state: 'North East', zone: 'SPECIAL_ZONE' },
  { min: 80, max: 85, state: 'Bihar', zone: 'REST_OF_INDIA' },
];

/**
 * Resolve Indian PIN code to regional zone, city/state suggestions, and SLA
 */
export function resolveIndianPinZone(pincode) {
  const pin = String(pincode || '').trim();
  const prefix3 = pin.slice(0, 3);
  const prefix2 = parseInt(pin.slice(0, 2), 10);

  let city = null;
  let state = null;
  let zone = 'REST_OF_INDIA';

  if (METRO_3_PREFIX[prefix3]) {
    city = METRO_3_PREFIX[prefix3].city;
    state = METRO_3_PREFIX[prefix3].state;
    zone = METRO_3_PREFIX[prefix3].zone;
  } else {
    const matched = STATE_2_PREFIX.find((r) => prefix2 >= r.min && prefix2 <= r.max);
    if (matched) {
      state = matched.state;
      zone = matched.zone;
    }
  }

  // Remote islands check (Andaman & Nicobar 744xxx, Lakshadweep 68255x)
  const isIsland = pin.startsWith('744') || pin.startsWith('68255');
  if (isIsland) {
    zone = 'SPECIAL_ZONE';
  }

  let estimatedDays = '3 to 5 Business Days';
  let minDays = 3;
  let maxDays = 5;
  let zoneSurcharge = 0;
  let courierPartner = 'Delhivery Express';
  let courierCode = 'MCDL';

  if (zone === 'LOCAL') {
    estimatedDays = '1 to 2 Business Days';
    minDays = 1;
    maxDays = 2;
    courierPartner = 'BlueDart Same-Day Express';
    courierCode = 'MCBD';
  } else if (zone === 'METRO') {
    estimatedDays = '2 to 4 Business Days';
    minDays = 2;
    maxDays = 4;
    courierPartner = 'BlueDart Air';
    courierCode = 'MCBD';
  } else if (zone === 'SPECIAL_ZONE') {
    estimatedDays = '5 to 7 Business Days';
    minDays = 5;
    maxDays = 7;
    zoneSurcharge = 100;
    courierPartner = 'Delhivery Air & Surface';
    courierCode = 'MCDL';
  }

  const estimatedDeliveryDate = new Date();
  estimatedDeliveryDate.setDate(estimatedDeliveryDate.getDate() + maxDays);

  return {
    pincode: pin,
    city,
    state,
    zone,
    estimatedDays,
    minDays,
    maxDays,
    estimatedDelivery: estimatedDeliveryDate,
    zoneSurcharge,
    courierPartner,
    courierCode,
    codAvailable: !isIsland,
    availableCouriers: [
      {
        name: courierPartner,
        estimatedDays,
        recommended: true,
      },
      {
        name: 'DTDC Priority Insured',
        estimatedDays: `${minDays + 1} to ${maxDays + 1} Business Days`,
        recommended: false,
      },
    ],
  };
}

/**
 * Authenticate with Shiprocket API when credentials are configured
 */
async function getShiprocketToken() {
  const email = process.env.SHIPROCKET_EMAIL;
  const password = process.env.SHIPROCKET_PASSWORD;
  if (!email || !password) return null;

  if (cachedShiprocketToken && Date.now() < cachedTokenExpiry) {
    return cachedShiprocketToken;
  }

  try {
    const res = await fetch(`${SHIPROCKET_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.token) {
      cachedShiprocketToken = data.token;
      cachedTokenExpiry = Date.now() + 8 * 24 * 60 * 60 * 1000;
      return cachedShiprocketToken;
    }
    return null;
  } catch (err) {
    console.warn('[Courier] Shiprocket auth failed, falling back to local courier engine:', err.message);
    return null;
  }
}

/**
 * Calculate Pan-India shipping rates & serviceability for a PIN code and order subtotal
 */
export async function checkPincodeServiceability({
  pincode,
  subtotal = 0,
  paymentMethod = 'ONLINE',
  weightKg = 1.2,
}) {
  const pin = String(pincode || '').trim();
  const settings = await prisma.shopSettings.findUnique({
    where: { id: 'default' },
  });

  const blocked = Array.isArray(settings?.blockedPincodes) ? settings.blockedPincodes : [];
  if (blocked.includes(pin)) {
    return {
      serviceable: false,
      pincode: pin,
      codAvailable: false,
      shippingCharge: 0,
      standardShippingCharge: 0,
      freeShippingThreshold: Number(settings?.freeShippingThreshold) || 25000,
      message: 'Currently, delivery is not available to this PIN code.',
    };
  }

  const zoneInfo = resolveIndianPinZone(pin);

  // Check admin extraChargePincodes rules
  const extraPincodes = Array.isArray(settings?.extraChargePincodes)
    ? settings.extraChargePincodes
    : [];
  let extraRuleCharge = 0;
  for (const rule of extraPincodes) {
    if (rule.prefix && pin.startsWith(rule.prefix)) {
      extraRuleCharge = Number(rule.charge) || 0;
      break;
    }
  }

  const baseStandard = Number(settings?.standardShippingCharge) || 250;
  const freeThreshold = Number(settings?.freeShippingThreshold) || 25000;
  const computedSubtotal = Number(subtotal) || 0;

  let courierPartner = zoneInfo.courierPartner;
  let estimatedDays = zoneInfo.estimatedDays;
  let codAvailable = zoneInfo.codAvailable;
  let standardShippingCharge = baseStandard + extraRuleCharge + zoneInfo.zoneSurcharge;

  // Optional live Shiprocket Serviceability check if credentials are configured
  const token = await getShiprocketToken();
  if (token) {
    try {
      const pickupPin = settings?.pincode || '400001';
      const isCod = paymentMethod === 'COD' ? 1 : 0;
      const url = `${SHIPROCKET_BASE}/courier/serviceability/?pickup_postcode=${pickupPin}&delivery_postcode=${pin}&weight=${weightKg}&cod=${isCod}`;
      const srRes = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (srRes.ok) {
        const srData = await srRes.json();
        const couriers = srData?.data?.available_courier_companies || [];
        if (couriers.length > 0) {
          const top = couriers[0];
          courierPartner = top.courier_name || courierPartner;
          if (top.etd) {
            estimatedDays = `Est. by ${top.etd}`;
          } else if (top.estimated_delivery_days) {
            estimatedDays = `${top.estimated_delivery_days} Business Days`;
          }
          codAvailable = Boolean(top.cod);
          if (Number(top.rate) > 0 && extraRuleCharge === 0) {
            standardShippingCharge = Math.round(Number(top.rate));
          }
        }
      }
    } catch (err) {
      console.warn('[Courier] Live Shiprocket serviceability lookup skipped:', err.message);
    }
  }

  const isFreeShipping = computedSubtotal >= freeThreshold;
  const finalShippingCharge = isFreeShipping ? 0 : standardShippingCharge;

  return {
    serviceable: true,
    pincode: pin,
    city: zoneInfo.city,
    state: zoneInfo.state,
    zone: zoneInfo.zone,
    estimatedDays,
    estimatedDelivery: zoneInfo.estimatedDelivery,
    standardShippingCharge,
    shippingCharge: finalShippingCharge,
    isFreeShipping,
    freeShippingThreshold: freeThreshold,
    codAvailable,
    courierPartner,
    availableCouriers: zoneInfo.availableCouriers,
    message: isFreeShipping
      ? `Complimentary Insured Express Delivery via ${courierPartner}`
      : `Pan-India Insured Express Delivery via ${courierPartner} (${estimatedDays})`,
  };
}

/**
 * Automatically book/create a courier shipment after order confirmation
 */
export async function createShipmentForOrder(orderId, { force = false } = {}) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });

  if (!order) {
    throw new Error('Order not found for shipment creation.');
  }

  // Idempotent guard unless forced
  if (order.awbCode && order.trackingNumber && !force) {
    return order;
  }

  const zoneInfo = resolveIndianPinZone(order.pincode);
  let courierName = order.courier || zoneInfo.courierPartner;
  let shipmentId = `SHP-${order.orderNumber.replace('MC-', '')}`;
  let awbCode = `${zoneInfo.courierCode}${Date.now().toString().slice(-8)}`;
  let trackingNumber = awbCode;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  let trackingUrl = `${frontendUrl}/track-order?orderNumber=${encodeURIComponent(
    order.orderNumber
  )}&phone=${encodeURIComponent(order.customerPhone)}`;
  let shipmentStatus = 'PICKUP_SCHEDULED';
  let estimatedDelivery = zoneInfo.estimatedDelivery;

  // Attempt live Shiprocket order creation & AWB assignment if credentials are configured
  const token = await getShiprocketToken();
  if (token) {
    try {
      const nameParts = (order.customerName || 'Customer').trim().split(/\s+/);
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ') || '.';

      const srOrderPayload = {
        order_id: order.orderNumber,
        order_date: new Date(order.createdAt).toISOString().slice(0, 16).replace('T', ' '),
        pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION || 'Primary',
        billing_customer_name: firstName,
        billing_last_name: lastName,
        billing_address: order.shippingAddress,
        billing_city: order.city,
        billing_pincode: order.pincode,
        billing_state: order.state,
        billing_country: 'India',
        billing_email: order.customerEmail || 'concierge@muskancollection.com',
        billing_phone: order.customerPhone,
        shipping_is_billing: true,
        order_items: order.items.map((item) => ({
          name: `${item.productName} (${item.colorName}, ${item.sizeName})`,
          sku: item.productSku,
          units: item.quantity,
          selling_price: Number(item.unitPrice),
        })),
        payment_method: order.paymentMethod === 'COD' ? 'COD' : 'Prepaid',
        sub_total: Number(order.total),
        length: 35,
        breadth: 28,
        height: 10,
        weight: Math.max(0.5, order.items.length * 0.8),
      };

      const createRes = await fetch(`${SHIPROCKET_BASE}/orders/create/adhoc`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(srOrderPayload),
      });

      if (createRes.ok) {
        const srCreated = await createRes.json();
        if (srCreated?.shipment_id) {
          shipmentId = String(srCreated.shipment_id);

          // Request AWB assignment
          const awbRes = await fetch(`${SHIPROCKET_BASE}/courier/assign/awb`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ shipment_id: srCreated.shipment_id }),
          });

          if (awbRes.ok) {
            const awbData = await awbRes.json();
            const assigned = awbData?.response?.data;
            if (assigned?.awb_code) {
              awbCode = assigned.awb_code;
              trackingNumber = assigned.awb_code;
              courierName = assigned.courier_name || courierName;
              trackingUrl = `https://shiprocket.co/tracking/${awbCode}`;
              shipmentStatus = 'AWB_ASSIGNED';

              // Request Pickup
              await fetch(`${SHIPROCKET_BASE}/courier/generate/pickup`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ shipment_id: [srCreated.shipment_id] }),
              }).catch(() => {});
            }
          }
        }
      }
    } catch (err) {
      console.warn('[Courier] Live Shiprocket booking fell back to local shipment engine:', err.message);
    }
  }

  const nextOrderStatus = order.status === 'NEW' ? 'CONFIRMED' : order.status;

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.order.update({
      where: { id: order.id },
      data: {
        courier: courierName,
        trackingNumber,
        trackingUrl,
        shipmentId,
        awbCode,
        shipmentStatus,
        estimatedDelivery,
        status: nextOrderStatus,
      },
      include: { items: true },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: nextOrderStatus,
        location: 'Mumbai Flagship Atelier Hub',
        eventCode: shipmentStatus,
        notes: `Shipment automatically created with ${courierName}. AWB: ${awbCode}. Pickup scheduled for dispatch to ${order.city}, ${order.state} (${order.pincode}).`,
      },
    });

    return saved;
  });

  return updated;
}

/**
 * Normalize incoming courier webhook statuses into OrderStatus + granular shipmentStatus
 */
export function mapCourierStatus(rawStatus) {
  const s = String(rawStatus || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (['DELIVERED', 'DLVD'].includes(s)) {
    return { orderStatus: 'DELIVERED', shipmentStatus: 'DELIVERED' };
  }
  if (['OUT_FOR_DELIVERY', 'OFD'].includes(s)) {
    return { orderStatus: 'DISPATCHED', shipmentStatus: 'OUT_FOR_DELIVERY' };
  }
  if (['IN_TRANSIT', 'DISPATCHED', 'SHIPPED', 'TRANSIT'].includes(s)) {
    return { orderStatus: 'DISPATCHED', shipmentStatus: 'IN_TRANSIT' };
  }
  if (['PICKED_UP', 'PICKEDUP'].includes(s)) {
    return { orderStatus: 'DISPATCHED', shipmentStatus: 'PICKED_UP' };
  }
  if (['PICKUP_SCHEDULED', 'AWB_ASSIGNED', 'MANIFESTED', 'READY_TO_SHIP', 'PROCESSING'].includes(s)) {
    return { orderStatus: 'PROCESSING', shipmentStatus: s };
  }
  if (['CANCELLED', 'CANCELED'].includes(s)) {
    return { orderStatus: 'CANCELLED', shipmentStatus: 'CANCELLED' };
  }
  if (['RTO_INITIATED', 'RTO_IN_TRANSIT', 'RTO_DELIVERED'].includes(s)) {
    return {
      orderStatus: s === 'RTO_DELIVERED' ? 'CANCELLED' : 'DISPATCHED',
      shipmentStatus: s,
    };
  }

  return { orderStatus: 'PROCESSING', shipmentStatus: s || 'IN_TRANSIT' };
}

/**
 * Process incoming courier tracking webhook & update Order + Status History
 */
export async function processCourierWebhook(payload) {
  const awb = payload?.awb || payload?.awbCode || payload?.trackingNumber || payload?.tracking_number;
  const orderRef = payload?.order_id || payload?.orderNumber || payload?.orderId;
  const shipmentRef = payload?.shipment_id || payload?.shipmentId;

  if (!awb && !orderRef && !shipmentRef) {
    return { matched: false, reason: 'Missing AWB, shipment_id, or orderNumber in webhook payload.' };
  }

  const order = await prisma.order.findFirst({
    where: {
      OR: [
        awb ? { awbCode: String(awb) } : undefined,
        awb ? { trackingNumber: String(awb) } : undefined,
        shipmentRef ? { shipmentId: String(shipmentRef) } : undefined,
        orderRef ? { orderNumber: String(orderRef) } : undefined,
      ].filter(Boolean),
    },
    include: { items: true },
  });

  if (!order) {
    return { matched: false, reason: 'No matching order found for webhook payload.' };
  }

  const rawStatus =
    payload?.current_status ||
    payload?.shipmentStatus ||
    payload?.status ||
    payload?.scans?.[0]?.['sr-status-label'] ||
    'IN_TRANSIT';

  const { orderStatus, shipmentStatus } = mapCourierStatus(rawStatus);
  const latestScan = Array.isArray(payload?.scans) && payload.scans.length > 0 ? payload.scans[0] : null;
  const scanLocation = payload?.location || latestScan?.location || `${order.city} Hub`;
  const scanNote =
    payload?.notes ||
    payload?.activity ||
    latestScan?.activity ||
    `Courier update (${order.courier || 'Express Logistics'}): ${shipmentStatus.replace(/_/g, ' ')}`;

  const previousStatus = order.status;

  const updatedOrder = await prisma.$transaction(async (tx) => {
    // Restore stock if courier cancels and order wasn't already cancelled
    if (orderStatus === 'CANCELLED' && previousStatus !== 'CANCELLED') {
      for (const item of order.items) {
        if (item.variantId) {
          await tx.productVariant.update({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
          });
        }
        if (item.productId) {
          await tx.product.update({
            where: { id: item.productId },
            data: { soldCount: { decrement: item.quantity } },
          });
        }
      }
    }

    const updateData = {
      status: orderStatus,
      shipmentStatus,
      courier: payload?.courier_name || payload?.courier || order.courier,
      trackingNumber: awb ? String(awb) : order.trackingNumber,
      awbCode: awb ? String(awb) : order.awbCode,
    };

    if (shipmentStatus === 'PICKED_UP' && !order.pickedUpAt) {
      updateData.pickedUpAt = payload?.timestamp ? new Date(payload.timestamp) : new Date();
    }

    if (orderStatus === 'DELIVERED') {
      updateData.deliveredAt = payload?.timestamp ? new Date(payload.timestamp) : new Date();
      if (order.paymentMethod === 'COD') {
        updateData.paymentStatus = 'PAID';
      }
    }

    if (payload?.etd) {
      const parsedEtd = new Date(payload.etd);
      if (!Number.isNaN(parsedEtd.getTime())) {
        updateData.estimatedDelivery = parsedEtd;
      }
    }

    const saved = await tx.order.update({
      where: { id: order.id },
      data: updateData,
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: orderStatus,
        location: scanLocation,
        eventCode: shipmentStatus,
        notes: scanNote,
      },
    });

    return saved;
  });

  return {
    matched: true,
    orderNumber: updatedOrder.orderNumber,
    status: updatedOrder.status,
    shipmentStatus: updatedOrder.shipmentStatus,
    awbCode: updatedOrder.awbCode,
    location: scanLocation,
  };
}
