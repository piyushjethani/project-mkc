import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';
import {
  cancelNimbusShipment,
  checkNimbusPostServiceability,
  computeOrderPackageMetrics,
  createNimbusShipmentForOrder,
  fetchNimbusLabel,
  generateNimbusManifest,
  getPickupWarehouseConfig,
  isNimbusPostConfigured,
  listNimbusNdrs,
  requestNimbusPickup,
  submitNimbusNdrAction,
  syncNimbusOrderTracking,
} from '../services/nimbuspost.service.js';
import {
  compareDashboardVsApiRate,
  getRecentShippingRateLogs,
} from '../services/shippingCalculator.service.js';

const buildAdminShipmentFilterWhere = (filterKey) => {
  const f = String(filterKey || 'all').toLowerCase();
  if (f === 'pending') {
    return {
      status: { not: 'CANCELLED' },
      OR: [
        { shipment: { is: null } },
        { shipment: { shipmentStatus: { in: ['PENDING', 'PENDING_BOOKING', 'BOOKING_FAILED'] } } },
      ],
    };
  }
  if (f === 'ready') {
    return {
      status: { not: 'CANCELLED' },
      OR: [
        { shipmentStatus: { in: ['BOOKED', 'AWB_ASSIGNED', 'READY_TO_SHIP', 'PICKUP_SCHEDULED', 'MANIFESTED'] } },
        { shipment: { shipmentStatus: { in: ['BOOKED', 'AWB_ASSIGNED', 'READY_TO_SHIP', 'PICKUP_SCHEDULED', 'MANIFESTED'] } } },
      ],
    };
  }
  if (f === 'picked_up') {
    return {
      OR: [
        { shipmentStatus: 'PICKED_UP' },
        { shipment: { shipmentStatus: 'PICKED_UP' } },
      ],
    };
  }
  if (f === 'in_transit') {
    return {
      OR: [
        { shipmentStatus: { in: ['IN_TRANSIT', 'SHIPPED', 'TRANSIT'] } },
        { shipment: { shipmentStatus: { in: ['IN_TRANSIT', 'SHIPPED', 'TRANSIT'] } } },
      ],
    };
  }
  if (f === 'out_for_delivery') {
    return {
      OR: [
        { shipmentStatus: { in: ['OUT_FOR_DELIVERY', 'OFD'] } },
        { shipment: { shipmentStatus: { in: ['OUT_FOR_DELIVERY', 'OFD'] } } },
      ],
    };
  }
  if (f === 'delivered') {
    return { status: 'DELIVERED' };
  }
  if (f === 'cancelled') {
    return { status: 'CANCELLED' };
  }
  if (f === 'rto') {
    return {
      OR: [
        { shipmentStatus: { contains: 'RTO' } },
        { shipment: { isRto: true } },
      ],
    };
  }
  if (f === 'returned') {
    return {
      OR: [
        { shipmentStatus: { contains: 'RETURN' } },
        { shipmentStatus: 'RTO_DELIVERED' },
        { shipment: { shipmentStatus: 'RTO_DELIVERED' } },
      ],
    };
  }
  if (f === 'ndr') {
    return {
      OR: [
        { shipmentStatus: { contains: 'NDR' } },
        { shipment: { ndrStatus: { not: null } } },
      ],
    };
  }
  return null;
};

/**
 * GET /api/admin/shipments
 * Admin: Overview KPIs and paginated shipments directory
 */
export const getAdminShipments = async (req, res, next) => {
  try {
    const { filter = 'all', search = '', page = '1', limit = '15' } = req.query;
    const where = { AND: [] };

    const filterClause = buildAdminShipmentFilterWhere(filter);
    if (filterClause) where.AND.push(filterClause);

    const cleanSearch = String(search || '').trim();
    if (cleanSearch) {
      where.AND.push({
        OR: [
          { orderNumber: { contains: cleanSearch } },
          { awbCode: { contains: cleanSearch } },
          { trackingNumber: { contains: cleanSearch } },
          { customerName: { contains: cleanSearch } },
          { customerPhone: { contains: cleanSearch } },
          { pincode: { contains: cleanSearch } },
        ],
      });
    }

    const finalWhere = where.AND.length > 0 ? where : {};
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));
    const skip = (pageNum - 1) * limitNum;

    const [
      total,
      orders,
      allCount,
      pendingCount,
      readyCount,
      pickedUpCount,
      inTransitCount,
      ofdCount,
      deliveredCount,
      cancelledCount,
      rtoCount,
      returnedCount,
      ndrCount,
      warehouse,
    ] = await Promise.all([
      prisma.order.count({ where: finalWhere }),
      prisma.order.findMany({
        where: finalWhere,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
        include: {
          items: {
            select: {
              id: true,
              productName: true,
              productSku: true,
              colorName: true,
              sizeName: true,
              quantity: true,
              unitPrice: true,
            },
          },
          shipment: true,
          shipmentTrackingEvents: {
            orderBy: { eventDate: 'desc' },
            take: 10,
          },
        },
      }),
      prisma.order.count(),
      prisma.order.count({ where: buildAdminShipmentFilterWhere('pending') }),
      prisma.order.count({ where: buildAdminShipmentFilterWhere('ready') }),
      prisma.order.count({ where: buildAdminShipmentFilterWhere('picked_up') }),
      prisma.order.count({ where: buildAdminShipmentFilterWhere('in_transit') }),
      prisma.order.count({ where: buildAdminShipmentFilterWhere('out_for_delivery') }),
      prisma.order.count({ where: buildAdminShipmentFilterWhere('delivered') }),
      prisma.order.count({ where: buildAdminShipmentFilterWhere('cancelled') }),
      prisma.order.count({ where: buildAdminShipmentFilterWhere('rto') }),
      prisma.order.count({ where: buildAdminShipmentFilterWhere('returned') }),
      prisma.order.count({ where: buildAdminShipmentFilterWhere('ndr') }),
      getPickupWarehouseConfig(),
    ]);

    return sendSuccess(res, {
      data: {
        nimbuspostConfigured: isNimbusPostConfigured(),
        pickupWarehouse: {
          warehouseName: warehouse.warehouseName,
          city: warehouse.city,
          state: warehouse.state,
          pincode: warehouse.pincode,
        },
        overview: {
          total: allCount,
          pending: pendingCount,
          readyToShip: readyCount,
          pickedUp: pickedUpCount,
          inTransit: inTransitCount,
          outForDelivery: ofdCount,
          delivered: deliveredCount,
          cancelled: cancelledCount,
          rto: rtoCount,
          returned: returnedCount,
          ndr: ndrCount,
        },
        shipments: orders.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          customerName: o.customerName,
          customerPhone: o.customerPhone,
          shippingAddress: o.shippingAddress,
          city: o.city,
          state: o.state,
          pincode: o.pincode,
          total: Number(o.total),
          paymentMethod: o.paymentMethod,
          paymentStatus: o.paymentStatus,
          orderStatus: o.status,
          courierName: o.shipment?.courierName || o.courier || null,
          courierId: o.shipment?.courierId || null,
          awbNumber: o.shipment?.awbNumber || o.awbCode || o.trackingNumber || null,
          nimbuspostShipmentId: o.shipment?.nimbuspostShipmentId || o.shipmentId || null,
          shipmentStatus: o.shipment?.shipmentStatus || o.shipmentStatus || 'PENDING',
          pickupStatus: o.shipment?.pickupStatus || 'NOT_SCHEDULED',
          pickupScheduledAt: o.shipment?.pickupScheduledAt || null,
          trackingUrl: o.shipment?.trackingUrl || o.trackingUrl || null,
          labelUrl: o.shipment?.labelUrl || null,
          manifestUrl: o.shipment?.manifestUrl || null,
          ndrStatus: o.shipment?.ndrStatus || null,
          ndrReason: o.shipment?.ndrReason || null,
          ndrAttempts: o.shipment?.ndrAttempts || 0,
          isRto: Boolean(o.shipment?.isRto),
          errorMessage: o.shipment?.errorMessage || null,
          estimatedDelivery: o.estimatedDelivery,
          createdAt: o.createdAt,
          items: o.items,
          trackingEvents: o.shipmentTrackingEvents || [],
        })),
        meta: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.max(1, Math.ceil(total / limitNum)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/shipments/ndr
 */
export const getAdminNdrs = async (req, res, next) => {
  try {
    const result = await listNimbusNdrs();
    return sendSuccess(res, { data: result });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/shipments/:orderId
 */
export const getAdminShipmentDetail = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
      include: {
        items: true,
        shipment: true,
        shipmentTrackingEvents: { orderBy: { eventDate: 'desc' } },
        statusHistory: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    const metrics = await computeOrderPackageMetrics(order);
    return sendSuccess(res, {
      data: {
        order,
        packageMetrics: metrics,
        nimbuspostConfigured: isNimbusPostConfigured(),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/shipments/:orderId/serviceability
 */
export const checkAdminOrderServiceability = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
      include: { items: true },
    });

    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    const metrics = await computeOrderPackageMetrics(order);
    const serviceability = await checkNimbusPostServiceability({
      pincode: order.pincode,
      subtotal: Number(order.total),
      paymentMethod: order.paymentMethod || 'ONLINE',
      ...metrics,
    });

    return sendSuccess(res, {
      message: serviceability.serviceable
        ? 'Couriers retrieved for order.'
        : 'Delivery unavailable for this order PIN code.',
      data: { ...serviceability, packageMetrics: metrics },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/shipments/:orderId/create
 */
export const createAdminShipment = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
    });
    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    const { courierId = null, force = false } = req.body || {};
    const updatedOrder = await createNimbusShipmentForOrder(order.id, {
      courierId: courierId ? String(courierId) : null,
      force: Boolean(force),
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: `NimbusPost shipment booked via ${updatedOrder.courier} (AWB: ${updatedOrder.awbCode || 'Pending'}).`,
      data: updatedOrder,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/shipments/:orderId/pickup
 */
export const requestAdminPickup = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
    });
    if (!order) return sendError(res, { message: 'Order not found.', statusCode: 404 });

    const shipment = await requestNimbusPickup(order.id);
    return sendSuccess(res, {
      message: `Pickup scheduled for AWB ${shipment.awbNumber}.`,
      data: shipment,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/shipments/:orderId/manifest
 */
export const generateAdminManifest = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
    });
    if (!order) return sendError(res, { message: 'Order not found.', statusCode: 404 });

    const result = await generateNimbusManifest(order.id);
    return sendSuccess(res, {
      message: 'Manifest generated successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/shipments/:orderId/label
 */
export const getAdminLabel = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
    });
    if (!order) return sendError(res, { message: 'Order not found.', statusCode: 404 });

    const result = await fetchNimbusLabel(order.id);
    return sendSuccess(res, {
      message: 'Shipping label retrieved.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/shipments/:orderId/track
 */
export const trackAdminShipment = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
    });
    if (!order) return sendError(res, { message: 'Order not found.', statusCode: 404 });

    const result = await syncNimbusOrderTracking(order.id);
    return sendSuccess(res, {
      message: result.message || 'Tracking synced.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/shipments/:orderId/cancel
 */
export const cancelAdminShipment = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
    });
    if (!order) return sendError(res, { message: 'Order not found.', statusCode: 404 });

    const { reason } = req.body || {};
    const shipment = await cancelNimbusShipment(order.id, reason);
    return sendSuccess(res, {
      message: 'Shipment cancelled successfully.',
      data: shipment,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/shipments/:orderId/ndr-action
 */
export const submitAdminNdrAction = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
    });
    if (!order) return sendError(res, { message: 'Order not found.', statusCode: 404 });

    const result = await submitNimbusNdrAction(order.id, req.body);
    return sendSuccess(res, {
      message: `NDR action (${result.action}) submitted for AWB ${result.awbNumber}.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/shipments/test-rate
 * Admin: Live NimbusPost shipping rate tester & Dashboard vs Website API mismatch comparison
 */
export const testAdminShippingRate = async (req, res, next) => {
  try {
    const {
      originPincode,
      destinationPincode,
      weightKg = 1,
      lengthCm = 30,
      breadthCm = 25,
      heightCm = 15,
      paymentMethod = 'PREPAID',
      orderAmount = 1000,
      courierId = null,
      courierName = '',
      dashboardRate = null,
    } = req.body || {};

    if (!destinationPincode || !/^\d{6}$/.test(String(destinationPincode).trim())) {
      return sendError(res, {
        message: 'Please provide a valid 6-digit destination PIN code.',
        statusCode: 400,
      });
    }

    const result = await compareDashboardVsApiRate({
      originPincode,
      destinationPincode: String(destinationPincode).trim(),
      weightKg: Number(weightKg) || 1,
      lengthCm: Number(lengthCm) || 30,
      breadthCm: Number(breadthCm) || 25,
      heightCm: Number(heightCm) || 15,
      paymentMethod,
      orderAmount: Number(orderAmount) || 1000,
      courierId: courierId ? String(courierId) : null,
      courierName,
      dashboardRate,
    });

    return sendSuccess(res, {
      message: result.serviceable
        ? 'Live NimbusPost rate diagnostic completed.'
        : result.message || 'Destination PIN is currently unserviceable.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/shipments/rate-logs
 * Admin: Recent shipping calculation logs, API request/response history, and connection snapshot
 */
export const getAdminShippingRateLogs = async (req, res, next) => {
  try {
    const limit = parseInt(req.query?.limit, 10) || 25;
    const [logData, warehouse] = await Promise.all([
      getRecentShippingRateLogs(limit),
      getPickupWarehouseConfig(),
    ]);

    return sendSuccess(res, {
      data: {
        nimbuspostConfigured: isNimbusPostConfigured(),
        pickupPincode: warehouse.pincode,
        warehouseName: warehouse.warehouseName,
        logs: logData.logs,
        lastSuccessfulApiResponse: logData.lastSuccessfulApiResponse,
      },
    });
  } catch (error) {
    next(error);
  }
};
