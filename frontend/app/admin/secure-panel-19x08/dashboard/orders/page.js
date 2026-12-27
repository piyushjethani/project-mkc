'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ShoppingCart,
  Search,
  Filter,
  Eye,
  MessageCircle,
  Truck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ExternalLink,
  Loader2,
  Calendar,
  X,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Save,
  Package,
  FileText,
  Download,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import {
  getAdminOrders,
  getAdminOrderById,
  updateOrderStatus,
  updateOrderTracking,
  updateOrderNotes,
  simulateAdminCourierWebhook,
} from '@/services/admin.service';
import {
  cancelAdminNimbusShipment,
  checkAdminOrderServiceability,
  createAdminNimbusShipment,
  generateAdminShipmentManifest,
  getAdminShipmentLabel,
  requestAdminShipmentPickup,
  submitAdminNdrAction,
  syncAdminShipmentTracking,
} from '@/services/shipment.service';
import {
  getAdminInvoiceDetail,
  downloadAdminInvoicePdf,
  resendAdminInvoiceEmail,
  generateAdminOrderInvoice,
} from '@/services/invoice.service';
import InvoicePreviewModal from '@/components/invoice/InvoicePreviewModal';
import { formatINR } from '@/lib/utils';
import { toast } from 'sonner';

const STATUS_OPTIONS = ['ALL', 'NEW', 'CONFIRMED', 'PROCESSING', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  // Filter state
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Detail Drawer state
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [orderDetail, setOrderDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Status & Tracking edit state
  const [nextStatus, setNextStatus] = useState('');
  const [statusNotes, setStatusNotes] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [courier, setCourier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [isUpdatingTracking, setIsUpdatingTracking] = useState(false);

  // Admin Delivery Management (NimbusPost Courier Selection & Actions)
  const [deliveryRates, setDeliveryRates] = useState(null);
  const [loadingRates, setLoadingRates] = useState(false);
  const [selectedCourierId, setSelectedCourierId] = useState('');
  const [deliveryBusy, setDeliveryBusy] = useState(false);
  const [ndrAction, setNdrAction] = useState('re-attempt');
  const [ndrComments, setNdrComments] = useState('');
  const [showRawApiPayload, setShowRawApiPayload] = useState(false);

  const [internalNotes, setInternalNotes] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);

  // Invoice preview / actions state
  const [invoiceModalData, setInvoiceModalData] = useState(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [resendingInvoice, setResendingInvoice] = useState(false);
  const [generatingInvoice, setGeneratingInvoice] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminOrders({
        page,
        limit: 10,
        status: status === 'ALL' ? undefined : status,
        search: search.trim() || undefined,
      });

      setOrders(res.data || []);
      setMeta(res.meta || { total: 0, page: 1, limit: 10, totalPages: 1 });
    } catch (err) {
      console.error('Failed to load orders:', err);
      toast.error('Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, [page, status, search]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const openOrderDetail = async (id) => {
    setSelectedOrderId(id);
    setLoadingDetail(true);
    setDeliveryRates(null);
    setSelectedCourierId('');
    setShowRawApiPayload(false);
    try {
      const data = await getAdminOrderById(id);
      setOrderDetail(data);
      setNextStatus(data.status);
      setCourier(data.shipment?.courierName || data.courier || '');
      setTrackingNumber(data.shipment?.awbNumber || data.awbCode || data.trackingNumber || '');
      setTrackingUrl(data.shipment?.trackingUrl || data.trackingUrl || '');
      setInternalNotes(data.internalNotes || '');
    } catch (err) {
      toast.error(err?.message || 'Could not load order details');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleUpdateStatus = async () => {
    if (!selectedOrderId || !nextStatus) return;

    setIsUpdatingStatus(true);
    try {
      await updateOrderStatus(selectedOrderId, nextStatus, statusNotes);
      toast.success(`Order status updated to ${nextStatus}`);
      setStatusNotes('');
      openOrderDetail(selectedOrderId);
      loadOrders();
    } catch (err) {
      toast.error(err.message || 'Failed to update order status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleUpdateTracking = async () => {
    if (!selectedOrderId) return;

    setIsUpdatingTracking(true);
    try {
      await updateOrderTracking(selectedOrderId, {
        courier,
        trackingNumber,
        trackingUrl,
      });
      toast.success('Courier tracking details updated!');
      openOrderDetail(selectedOrderId);
      loadOrders();
    } catch (err) {
      toast.error(err.message || 'Failed to update tracking');
    } finally {
      setIsUpdatingTracking(false);
    }
  };

  const handleViewInvoice = async (invoiceIdOrOrderId) => {
    setLoadingInvoice(true);
    try {
      const data = await getAdminInvoiceDetail(invoiceIdOrOrderId);
      setInvoiceModalData(data);
    } catch (err) {
      toast.error(err?.message || 'Could not load invoice details');
    } finally {
      setLoadingInvoice(false);
    }
  };

  const handleDownloadInvoice = async (invoiceId, invoiceNumber, type = 'invoice') => {
    setDownloadingInvoice(true);
    try {
      await downloadAdminInvoicePdf(invoiceId, invoiceNumber, type);
      toast.success(type === 'credit-note' ? 'Credit Note PDF downloaded' : 'Invoice PDF downloaded');
    } catch (err) {
      toast.error(err?.message || 'Could not download invoice PDF');
    } finally {
      setDownloadingInvoice(false);
    }
  };

  const handleResendInvoice = async (invoiceId) => {
    setResendingInvoice(true);
    try {
      await resendAdminInvoiceEmail(invoiceId);
      toast.success('Invoice email sent to customer');
      if (selectedOrderId) openOrderDetail(selectedOrderId);
      loadOrders();
    } catch (err) {
      toast.error(err?.message || 'Failed to resend invoice email');
    } finally {
      setResendingInvoice(false);
    }
  };

  const handleGenerateInvoice = async (orderId) => {
    setGeneratingInvoice(true);
    try {
      await generateAdminOrderInvoice(orderId);
      toast.success('Invoice generated');
      if (selectedOrderId) openOrderDetail(selectedOrderId);
      loadOrders();
    } catch (err) {
      toast.error(err?.message || 'Could not generate invoice');
    } finally {
      setGeneratingInvoice(false);
    }
  };

  const handleCheckOrderCouriers = async () => {
    if (!selectedOrderId) return;
    setLoadingRates(true);
    try {
      const data = await checkAdminOrderServiceability(selectedOrderId);
      setDeliveryRates(data);
      const firstId = data?.availableCouriers?.[0]?.courierId || data?.courierId || '';
      setSelectedCourierId(firstId ? String(firstId) : '');
      if (data?.serviceable) {
        toast.success(`Loaded ${(data.availableCouriers || []).length || 1} courier option(s) for PIN ${orderDetail?.pincode}`);
      } else {
        toast.warning(data?.message || 'Serviceability returned unavailable');
      }
    } catch (err) {
      toast.error(err?.message || 'Could not fetch NimbusPost courier rates');
    } finally {
      setLoadingRates(false);
    }
  };

  const handleBookNimbusWithCourier = async (courierIdOverride = null) => {
    if (!selectedOrderId) return;
    setDeliveryBusy(true);
    try {
      const res = await createAdminNimbusShipment(selectedOrderId, {
        courierId: courierIdOverride || selectedCourierId || null,
      });
      toast.success(res?.message || 'NimbusPost shipment booked & AWB assigned!');
      openOrderDetail(selectedOrderId);
      loadOrders();
    } catch (err) {
      toast.error(err?.message || 'Could not book NimbusPost shipment');
      openOrderDetail(selectedOrderId);
    } finally {
      setDeliveryBusy(false);
    }
  };

  const handleRequestPickup = async () => {
    if (!selectedOrderId) return;
    setDeliveryBusy(true);
    try {
      const res = await requestAdminShipmentPickup(selectedOrderId);
      toast.success(res?.message || 'Pickup scheduled with courier');
      openOrderDetail(selectedOrderId);
      loadOrders();
    } catch (err) {
      toast.error(err?.message || 'Could not schedule pickup');
    } finally {
      setDeliveryBusy(false);
    }
  };

  const handleDownloadShippingLabel = async () => {
    if (!selectedOrderId) return;
    setDeliveryBusy(true);
    try {
      const res = await getAdminShipmentLabel(selectedOrderId);
      if (res?.labelUrl) {
        window.open(res.labelUrl, '_blank', 'noopener,noreferrer');
        toast.success('Shipping label opened');
      } else {
        toast.info('Shipping label URL is not available yet');
      }
      openOrderDetail(selectedOrderId);
    } catch (err) {
      toast.error(err?.message || 'Could not retrieve shipping label');
    } finally {
      setDeliveryBusy(false);
    }
  };

  const handleGenerateManifest = async () => {
    if (!selectedOrderId) return;
    setDeliveryBusy(true);
    try {
      const res = await generateAdminShipmentManifest(selectedOrderId);
      if (res?.manifestUrl) {
        window.open(res.manifestUrl, '_blank', 'noopener,noreferrer');
      }
      toast.success('Manifest generated');
      openOrderDetail(selectedOrderId);
    } catch (err) {
      toast.error(err?.message || 'Could not generate manifest');
    } finally {
      setDeliveryBusy(false);
    }
  };

  const handleSyncNimbusTracking = async () => {
    if (!selectedOrderId) return;
    setDeliveryBusy(true);
    try {
      const res = await syncAdminShipmentTracking(selectedOrderId);
      toast.success(res?.message || 'Shipment tracking synced');
      openOrderDetail(selectedOrderId);
      loadOrders();
    } catch (err) {
      toast.error(err?.message || 'Could not sync shipment tracking');
    } finally {
      setDeliveryBusy(false);
    }
  };

  const handleCancelNimbusShipment = async () => {
    if (!selectedOrderId || !window.confirm('Cancel active NimbusPost shipment for this order?')) return;
    setDeliveryBusy(true);
    try {
      const res = await cancelAdminNimbusShipment(selectedOrderId, 'Cancelled by Admin from Orders panel');
      toast.success(res?.message || 'Shipment cancelled');
      openOrderDetail(selectedOrderId);
      loadOrders();
    } catch (err) {
      toast.error(err?.message || 'Could not cancel shipment');
    } finally {
      setDeliveryBusy(false);
    }
  };

  const handleSubmitOrderNdr = async (e) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    setDeliveryBusy(true);
    try {
      const res = await submitAdminNdrAction(selectedOrderId, {
        action: ndrAction,
        comments: ndrComments.trim(),
      });
      toast.success(res?.message || 'NDR action submitted');
      setNdrComments('');
      openOrderDetail(selectedOrderId);
      loadOrders();
    } catch (err) {
      toast.error(err?.message || 'Could not submit NDR action');
    } finally {
      setDeliveryBusy(false);
    }
  };

  const handleSimulateWebhook = async (scanStatus) => {
    if (!selectedOrderId) return;
    setIsUpdatingTracking(true);
    try {
      await simulateAdminCourierWebhook(selectedOrderId, { status: scanStatus });
      toast.success(`Webhook scan "${scanStatus.replace(/_/g, ' ')}" applied`);
      openOrderDetail(selectedOrderId);
      loadOrders();
    } catch (err) {
      toast.error(err.message || 'Failed to apply courier scan event');
    } finally {
      setIsUpdatingTracking(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedOrderId) return;

    setIsSavingNotes(true);
    try {
      await updateOrderNotes(selectedOrderId, internalNotes);
      toast.success('Internal staff notes saved');
      openOrderDetail(selectedOrderId);
    } catch (err) {
      toast.error('Failed to save notes');
    } finally {
      setIsSavingNotes(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-burgundy">
            Boutique Orders ({meta.total})
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
            Manage phone confirmations, sizing verifications, and express courier shipments.
          </p>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-rose-light shadow-sm space-y-4">
        {/* Status Filters */}
        <div className="flex overflow-x-auto gap-2 pb-1">
          {STATUS_OPTIONS.map((st) => (
            <button
              key={st}
              onClick={() => {
                setStatus(st);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                status === st
                  ? 'bg-burgundy text-white shadow-xs'
                  : 'bg-blush/30 text-[var(--text-secondary)] hover:bg-blush'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by Order #, Customer Name, or Phone..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-2.5 text-xs rounded-xl"
          />
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-rose-light shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center">
            <Loader2 className="w-8 h-8 text-burgundy animate-spin mx-auto mb-3" />
            <p className="text-xs text-[var(--text-secondary)] font-medium">Fetching boutique orders...</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="py-16 text-center">
            <ShoppingCart className="w-12 h-12 text-[var(--text-muted)] mx-auto mb-3" />
            <h3 className="font-serif text-base font-bold text-burgundy mb-1">No orders found</h3>
            <p className="text-xs text-[var(--text-secondary)]">No orders match the selected criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-blush/30 border-b border-rose-light text-[var(--text-secondary)] uppercase font-semibold tracking-wider">
                <tr>
                  <th className="py-3 px-4">Order #</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-light/40">
                {orders.map((order) => {
                  const cleanPhone = order.customerPhone.replace(/[^0-9]/g, '');
                  const waUrl = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
                    `Hello ${order.customerName}! This is Piyush Jethani from Muskan Collection regarding your order #${order.orderNumber}.`
                  )}`;

                  return (
                    <tr key={order.id} className="hover:bg-blush/20 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-burgundy">
                        #{order.orderNumber}
                      </td>
                      <td className="py-3 px-4">
                        {order.invoice?.invoiceNumber ? (
                          <div className="space-y-0.5">
                            <span className="font-mono text-xs font-semibold text-burgundy block">
                              {order.invoice.invoiceNumber}
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                              {order.invoice.emailStatus}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[var(--text-muted)]">
                        {new Date(order.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-ink">{order.customerName}</div>
                        <div className="text-xs text-[var(--text-muted)]">+91 {order.customerPhone}</div>
                      </td>
                      <td className="py-3 px-4 text-[var(--text-secondary)]">
                        {order.city}, {order.state}
                      </td>
                      <td className="py-3 px-4 font-bold text-burgundy">
                        {formatINR(order.total)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                            order.status === 'DELIVERED'
                              ? 'bg-green-100 text-green-800'
                              : order.status === 'CONFIRMED'
                              ? 'bg-blue-100 text-blue-800'
                              : order.status === 'DISPATCHED'
                              ? 'bg-amber-100 text-amber-800'
                              : order.status === 'CANCELLED'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-blush text-burgundy border border-rose-gold/40'
                          }`}
                        >
                          {order.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {order.invoice?.id && (
                            <button
                              type="button"
                              onClick={() => handleDownloadInvoice(order.invoice.id, order.invoice.invoiceNumber)}
                              disabled={downloadingInvoice}
                              className="p-1.5 rounded-lg text-burgundy hover:bg-blush/50 transition-colors"
                              title={`Download Invoice ${order.invoice.invoiceNumber}`}
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          )}

                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors"
                            title="Chat with Customer on WhatsApp"
                          >
                            <MessageCircle className="w-4 h-4 fill-emerald-600 text-white" />
                          </a>

                          <button
                            onClick={() => openOrderDetail(order.id)}
                            className="px-3 py-1.5 rounded-lg bg-burgundy hover:bg-deep-rose text-white text-xs font-semibold flex items-center gap-1 shadow-xs transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" /> Manage
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between p-4 border-t border-rose-light bg-blush/10 text-xs">
            <span className="text-[var(--text-secondary)]">
              Showing page <strong>{meta.page}</strong> of <strong>{meta.totalPages}</strong> ({meta.total} orders)
            </span>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-rose-light bg-white disabled:opacity-40 text-[var(--text-secondary)] hover:bg-rose-light"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage(Math.min(meta.totalPages, page + 1))}
                disabled={page === meta.totalPages}
                className="p-1.5 rounded-lg border border-rose-light bg-white disabled:opacity-40 text-[var(--text-secondary)] hover:bg-rose-light"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Order Detail & Management Modal */}
      {selectedOrderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-ink/60 backdrop-blur-sm">
          <div className="bg-white h-full w-full max-w-2xl shadow-2xl flex flex-col overflow-hidden animate-slideLeft">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-rose-light bg-blush/20">
              <div>
                <h3 className="font-serif text-lg font-bold text-burgundy">
                  Order #{orderDetail?.orderNumber || '...'}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Placed on {orderDetail?.createdAt ? new Date(orderDetail.createdAt).toLocaleString('en-IN') : ''}
                </p>
              </div>

              <button
                onClick={() => setSelectedOrderId(null)}
                className="p-2 rounded-full hover:bg-rose-light text-[var(--text-secondary)] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            {loadingDetail || !orderDetail ? (
              <div className="flex-1 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-burgundy animate-spin" />
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Header Bar shortcut */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-full bg-blush/30 border border-rose-light font-semibold text-burgundy">
                      Order ID: #{orderDetail.orderNumber}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white border border-rose-light font-medium text-[var(--text-secondary)]">
                      {orderDetail.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Prepaid'} · {orderDetail.paymentStatus}
                    </span>
                  </div>
                  <Link
                    href="/admin/secure-panel-19x08/dashboard/shipping"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-burgundy hover:underline"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Open Full Shipping Console</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                {/* Customer Contact & Delivery Info */}
                <div className="bg-blush/20 p-4 rounded-2xl border border-rose-light space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-serif text-sm font-bold text-burgundy flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-burgundy" /> Customer & Delivery Address
                    </h4>
                    <a
                      href={`https://wa.me/91${orderDetail.customerPhone.replace(/[^0-9]/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Customer
                    </a>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] space-y-0.5">
                    <p className="font-bold text-ink">{orderDetail.customerName} (+91 {orderDetail.customerPhone})</p>
                    <p>{orderDetail.shippingAddress}</p>
                    <p>{orderDetail.city}, {orderDetail.state} - {orderDetail.pincode}</p>
                    {orderDetail.customerEmail && <p className="text-[var(--text-secondary)]">Email: {orderDetail.customerEmail}</p>}
                    {orderDetail.notes && (
                      <p className="text-burgundy font-medium mt-1">Customer Notes: &ldquo;{orderDetail.notes}&rdquo;</p>
                    )}
                  </div>
                </div>

                {/* Items Ordered */}
                <div className="space-y-3">
                  <h4 className="font-serif text-sm font-bold text-burgundy">
                    Ensemble Items ({orderDetail.items.length})
                  </h4>
                  <div className="border border-rose-light rounded-xl divide-y divide-rose-light/40 overflow-hidden">
                    {orderDetail.items.map((item) => (
                      <div key={item.id} className="p-3 flex items-center gap-3">
                        <div className="relative w-12 h-16 rounded-md overflow-hidden bg-blush/30 border border-rose-light flex-shrink-0">
                          <Image
                            src={item.productImage || '/logo/muskan-logo.webp'}
                            alt={item.productName}
                            fill
                            className="object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h5 className="text-xs font-bold text-burgundy truncate">{item.productName}</h5>
                          <p className="text-xs text-[var(--text-muted)] font-mono">SKU: {item.productSku}</p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Size: <strong>{item.sizeName}</strong> {item.colorName ? `· Color: ${item.colorName}` : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-bold text-ink">{formatINR(item.subtotal)}</div>
                          <div className="text-xs text-[var(--text-muted)]">Qty: {item.quantity}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Financial Summary */}
                <div className="bg-white p-4 rounded-xl border border-rose-light space-y-1.5 text-xs">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Subtotal</span>
                    <span>{formatINR(orderDetail.subtotal)}</span>
                  </div>
                  {orderDetail.discountAmount > 0 && (
                    <div className="flex justify-between text-green-700 font-semibold">
                      <span>Discount ({orderDetail.couponCode || 'Coupon'})</span>
                      <span>-{formatINR(orderDetail.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Delivery Charges</span>
                    <span className={Number(orderDetail.deliveryCharge) === 0 ? 'font-semibold text-emerald-700' : 'font-medium text-ink'}>
                      {Number(orderDetail.deliveryCharge) === 0 ? 'FREE (₹0)' : formatINR(orderDetail.deliveryCharge)}
                    </span>
                  </div>
                  {orderDetail.shippingSettingsSnapshot && (
                    <div className="text-[11px] text-[var(--text-muted)] pt-0.5">
                      Rule at order time: {orderDetail.shippingSettingsSnapshot.shippingChargeModeLabel || orderDetail.shippingSettingsSnapshot.shippingChargeMode || 'Standard'} · Default {formatINR(orderDetail.shippingSettingsSnapshot.defaultDeliveryCharge ?? 0)}
                      {orderDetail.shippingSettingsSnapshot.freeDeliveryReason === 'THRESHOLD'
                        ? ` (Free above ${formatINR(orderDetail.shippingSettingsSnapshot.freeShippingThreshold ?? 0)})`
                        : ''}
                    </div>
                  )}
                  {Number(orderDetail.estimatedShippingCharge) > 0 && (
                    <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                      <span>Actual Courier Cost (NimbusPost est.)</span>
                      <span>{formatINR(orderDetail.estimatedShippingCharge)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold text-burgundy pt-2 border-t border-rose-light/50">
                    <span>Total Amount</span>
                    <span>{formatINR(orderDetail.total)}</span>
                  </div>
                </div>

                {/* GST Tax Invoice Actions */}
                <div className="bg-blush/15 p-4 rounded-xl border border-rose-light space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-serif text-xs font-bold text-burgundy uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" /> Invoice
                    </h4>
                    {orderDetail.invoice?.emailStatus && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                          orderDetail.invoice.emailStatus === 'SENT'
                            ? 'bg-emerald-500/15 text-emerald-600'
                            : orderDetail.invoice.emailStatus === 'FAILED'
                            ? 'bg-red-500/15 text-red-500'
                            : 'bg-amber-500/15 text-amber-600'
                        }`}
                      >
                        Email: {orderDetail.invoice.emailStatus}
                      </span>
                    )}
                  </div>

                  {orderDetail.invoice ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold text-burgundy">
                          {orderDetail.invoice.invoiceNumber}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          GST Included: ₹{(Number(orderDetail.invoice.gstTotalPaise || 0) / 100).toFixed(2)}
                        </span>
                      </div>

                      {orderDetail.creditNotes?.length > 0 && (
                        <div className="text-xs px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 font-medium">
                          Credit Note Issued: {orderDetail.creditNotes[0].creditNoteNumber}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleViewInvoice(orderDetail.invoice.id)}
                          disabled={loadingInvoice}
                          className="px-3 py-1.5 rounded-lg border border-burgundy/40 text-xs font-bold text-burgundy hover:bg-burgundy hover:text-white transition-colors inline-flex items-center gap-1.5"
                        >
                          {loadingInvoice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                          View Invoice
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownloadInvoice(orderDetail.invoice.id, orderDetail.invoice.invoiceNumber)}
                          disabled={downloadingInvoice}
                          className="px-3 py-1.5 rounded-lg bg-burgundy hover:bg-deep-rose text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                        >
                          {downloadingInvoice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                          Download Invoice
                        </button>

                        <button
                          type="button"
                          onClick={() => handleResendInvoice(orderDetail.invoice.id)}
                          disabled={resendingInvoice}
                          className="px-3 py-1.5 rounded-lg border border-rose-light text-xs font-bold text-[var(--text-primary)] hover:border-burgundy transition-colors inline-flex items-center gap-1.5"
                        >
                          {resendingInvoice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                          Resend Email
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--text-secondary)]">
                        No invoice generated yet for this order.
                      </span>
                      <button
                        type="button"
                        onClick={() => handleGenerateInvoice(orderDetail.id)}
                        disabled={generatingInvoice}
                        className="px-3 py-1.5 rounded-lg bg-burgundy hover:bg-deep-rose text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        {generatingInvoice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        Generate Invoice
                      </button>
                    </div>
                  )}
                </div>

                {/* Status Transition Control */}
                <div className="p-4 rounded-xl border border-rose-light bg-white space-y-3">
                  <h4 className="font-serif text-sm font-bold text-burgundy">
                    Update Order Status
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-2 text-xs rounded-xl font-bold text-burgundy"
                    >
                      <option value="NEW">NEW (Awaiting Call)</option>
                      <option value="CONFIRMED">CONFIRMED (Measurements Verified)</option>
                      <option value="PROCESSING">PROCESSING (Tailoring & Packing)</option>
                      <option value="DISPATCHED">DISPATCHED (Shipped via Courier)</option>
                      <option value="DELIVERED">DELIVERED (Completed)</option>
                      <option value="CANCELLED">CANCELLED (Restores Inventory)</option>
                    </select>

                    <input
                      type="text"
                      value={statusNotes}
                      onChange={(e) => setStatusNotes(e.target.value)}
                      placeholder="Status transition note (optional)..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-2 text-xs rounded-xl"
                    />
                  </div>

                  <button
                    onClick={handleUpdateStatus}
                    disabled={isUpdatingStatus || nextStatus === orderDetail.status}
                    className="w-full py-2 px-4 rounded-xl bg-burgundy hover:bg-deep-rose disabled:bg-burgundy/40 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                  >
                    {isUpdatingStatus ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    <span>Apply Status Change</span>
                  </button>
                </div>

                {/* Admin Delivery Management (NimbusPost Courier Selection, Booking, Label, Tracking, NDR) */}
                <div className="p-4 rounded-xl border border-rose-light bg-white space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h4 className="font-serif text-sm font-bold text-burgundy flex items-center gap-1.5">
                        <Truck className="w-4 h-4 text-burgundy" /> Delivery Management (Admin Only)
                      </h4>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Compare NimbusPost courier rates, assign courier, book AWB, print label &amp; track
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCheckOrderCouriers}
                      disabled={loadingRates || deliveryBusy}
                      className="px-3 py-1.5 rounded-lg border border-burgundy/40 bg-blush/20 hover:bg-burgundy hover:text-white text-burgundy text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                    >
                      {loadingRates ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                      <span>{deliveryRates ? 'Refresh Couriers' : 'Fetch Courier Rates'}</span>
                    </button>
                  </div>

                  {/* Shipment Summary Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-blush/15 border border-rose-light text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                        Courier Partner
                      </span>
                      <strong className="text-ink">
                        {orderDetail.shipment?.courierName || orderDetail.courier || 'Not assigned'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                        AWB Number
                      </span>
                      <strong className="font-mono text-ink">
                        {orderDetail.shipment?.awbNumber || orderDetail.awbCode || 'Pending'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                        Shipment / Pickup
                      </span>
                      <strong className="text-burgundy">
                        {orderDetail.shipment?.shipmentStatus || orderDetail.shipmentStatus || 'PENDING'}
                        {orderDetail.shipment?.pickupStatus && orderDetail.shipment.pickupStatus !== 'NOT_SCHEDULED'
                          ? ` · ${orderDetail.shipment.pickupStatus}`
                          : ''}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                        Estimated Delivery
                      </span>
                      <span className="text-ink font-medium">
                        {orderDetail.estimatedDelivery
                          ? new Date(orderDetail.estimatedDelivery).toLocaleDateString('en-IN')
                          : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                        Payment / Amount
                      </span>
                      <span className="text-ink font-medium">
                        {orderDetail.paymentMethod} · {formatINR(orderDetail.total)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                        Tracking Portal
                      </span>
                      {(orderDetail.shipment?.trackingUrl || orderDetail.trackingUrl) ? (
                        <a
                          href={orderDetail.shipment?.trackingUrl || orderDetail.trackingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-burgundy font-semibold hover:underline"
                        >
                          <span>Track Link</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </div>
                  </div>

                  {/* Shipment Booking Error & Raw API Response Inspector */}
                  {orderDetail.shipment?.errorMessage && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">Shipment Booking / Sync Note</p>
                        <p>{orderDetail.shipment.errorMessage}</p>
                      </div>
                    </div>
                  )}

                  {orderDetail.shipment?.rawPayload && (
                    <div className="text-xs">
                      <button
                        type="button"
                        onClick={() => setShowRawApiPayload((v) => !v)}
                        className="text-[11px] font-semibold text-burgundy underline underline-offset-4"
                      >
                        {showRawApiPayload ? 'Hide NimbusPost API Response' : 'View NimbusPost API Response'}
                      </button>
                      {showRawApiPayload && (
                        <pre className="mt-2 p-3 rounded-xl bg-stone-900 text-stone-100 text-[11px] overflow-x-auto max-h-40">
                          {JSON.stringify(orderDetail.shipment.rawPayload, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}

                  {/* Courier Partner Selection List (when serviceability checked) */}
                  {deliveryRates && (
                    <div className="p-3 rounded-xl border border-rose-light bg-blush/10 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-burgundy">
                          Available Courier Partners for PIN {orderDetail.pincode}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {deliveryRates.liveRatesAvailable ? 'Live NimbusPost Rates' : 'Configured Fallback'}
                        </span>
                      </div>

                      {Array.isArray(deliveryRates.availableCouriers) && deliveryRates.availableCouriers.length > 0 ? (
                        <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                          {deliveryRates.availableCouriers.map((c) => {
                            const cId = String(c.courierId || c.courierName || '');
                            const isChecked = selectedCourierId === cId;
                            return (
                              <label
                                key={cId}
                                className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                                  isChecked
                                    ? 'border-burgundy bg-white shadow-xs'
                                    : 'border-rose-light bg-white/60 hover:border-burgundy/40'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="radio"
                                    name="adminCourierSelect"
                                    checked={isChecked}
                                    onChange={() => setSelectedCourierId(cId)}
                                    className="accent-burgundy"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-semibold text-ink truncate">
                                      {c.courierName || c.name}
                                    </p>
                                    <p className="text-[11px] text-[var(--text-muted)]">
                                      Est: {c.estimatedDays} · {c.codAvailable ? 'COD + Prepaid' : 'Prepaid only'}
                                    </p>
                                  </div>
                                </div>
                                <span className="font-bold text-burgundy shrink-0">
                                  {formatINR(c.totalCharges || deliveryRates.shippingCharge)}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--text-secondary)]">
                          {deliveryRates.message || 'Default zone partner selected.'}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Primary NimbusPost Action Buttons */}
                  <div className="flex flex-wrap gap-2">
                    {!(orderDetail.shipment?.awbNumber || orderDetail.awbCode) &&
                      orderDetail.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          disabled={deliveryBusy}
                          onClick={() => handleBookNimbusWithCourier()}
                          className="px-3.5 py-2 rounded-xl bg-burgundy hover:bg-deep-rose text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {deliveryBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Package className="w-3.5 h-3.5" />}
                          <span>
                            {selectedCourierId
                              ? 'Book Shipment with Selected Courier'
                              : 'Book Shipment & Generate AWB'}
                          </span>
                        </button>
                      )}

                    {(orderDetail.shipment?.awbNumber || orderDetail.awbCode) && (
                      <>
                        {orderDetail.shipment?.pickupStatus === 'NOT_SCHEDULED' &&
                          orderDetail.shipment?.shipmentStatus !== 'CANCELLED' && (
                            <button
                              type="button"
                              disabled={deliveryBusy}
                              onClick={handleRequestPickup}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Schedule Pickup</span>
                            </button>
                          )}

                        <button
                          type="button"
                          disabled={deliveryBusy}
                          onClick={handleDownloadShippingLabel}
                          className="px-3 py-1.5 rounded-lg border border-rose-light bg-offwhite hover:border-burgundy text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Shipping Label</span>
                        </button>

                        <button
                          type="button"
                          disabled={deliveryBusy}
                          onClick={handleGenerateManifest}
                          className="px-3 py-1.5 rounded-lg border border-rose-light bg-offwhite hover:border-burgundy text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Manifest</span>
                        </button>

                        <button
                          type="button"
                          disabled={deliveryBusy}
                          onClick={handleSyncNimbusTracking}
                          className="px-3 py-1.5 rounded-lg border border-rose-light bg-offwhite hover:border-burgundy text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Sync Tracking</span>
                        </button>

                        {!['CANCELLED', 'DELIVERED', 'RTO_DELIVERED'].includes(
                          orderDetail.shipment?.shipmentStatus || orderDetail.shipmentStatus
                        ) && (
                          <button
                            type="button"
                            disabled={deliveryBusy}
                            onClick={handleCancelNimbusShipment}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel Shipment</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {/* NDR / Failed Delivery Handling */}
                  {(orderDetail.shipment?.ndrStatus ||
                    orderDetail.shipment?.isRto ||
                    String(orderDetail.shipment?.shipmentStatus || '').includes('NDR') ||
                    String(orderDetail.shipment?.shipmentStatus || '').includes('FAILED')) && (
                    <form
                      onSubmit={handleSubmitOrderNdr}
                      className="p-3 rounded-xl border border-amber-200 bg-amber-50/70 space-y-2 text-xs"
                    >
                      <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>
                          Failed Delivery / NDR Resolution
                          {orderDetail.shipment?.ndrReason ? ` — ${orderDetail.shipment.ndrReason}` : ''}
                        </span>
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={ndrAction}
                          onChange={(e) => setNdrAction(e.target.value)}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-2.5 py-1.5 rounded-lg border-amber-200 text-xs"
                        >
                          <option value="re-attempt">Re-attempt Delivery</option>
                          <option value="return">Return to Origin (RTO)</option>
                        </select>
                        <input
                          type="text"
                          value={ndrComments}
                          onChange={(e) => setNdrComments(e.target.value)}
                          placeholder="Instructions for courier..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-2.5 py-1.5 rounded-lg border-amber-200 text-xs"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={deliveryBusy}
                        className="px-3 py-1.5 rounded-lg bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold"
                      >
                        Submit NDR Action
                      </button>
                    </form>
                  )}

                  {/* Courier Tracking Events History */}
                  {Array.isArray(orderDetail.shipmentTrackingEvents) &&
                    orderDetail.shipmentTrackingEvents.length > 0 && (
                      <div className="pt-2 border-t border-rose-light/60 space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                          Courier Tracking History ({orderDetail.shipmentTrackingEvents.length})
                        </p>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                          {orderDetail.shipmentTrackingEvents.map((ev) => (
                            <div
                              key={ev.id}
                              className="p-2 rounded-lg bg-blush/15 border border-rose-light/60 text-xs flex items-start justify-between gap-2"
                            >
                              <div>
                                <span className="font-semibold text-ink">{ev.status}</span>
                                {ev.courierRemarks && (
                                  <p className="text-[var(--text-secondary)] text-[11px]">{ev.courierRemarks}</p>
                                )}
                                {ev.location && (
                                  <p className="text-[var(--text-muted)] text-[11px]">{ev.location}</p>
                                )}
                              </div>
                              <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                                {new Date(ev.eventDate).toLocaleString('en-IN')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Manual Tracking Override */}
                  <div className="pt-3 border-t border-rose-light/60 space-y-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Manual Tracking Override
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={courier}
                        onChange={(e) => setCourier(e.target.value)}
                        placeholder="Courier Partner (e.g. Blue Dart, Delhivery)"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-2 text-xs rounded-xl"
                      />
                      <input
                        type="text"
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="AWB / Tracking Number"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-2 text-xs rounded-xl font-mono"
                      />
                    </div>
                    <input
                      type="text"
                      value={trackingUrl}
                      onChange={(e) => setTrackingUrl(e.target.value)}
                      placeholder="Courier Tracking URL (optional)"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 text-xs rounded-xl"
                    />
                    <button
                      onClick={handleUpdateTracking}
                      disabled={isUpdatingTracking}
                      className="w-full py-2 px-4 rounded-xl border border-burgundy text-burgundy hover:bg-burgundy hover:text-white disabled:opacity-40 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                    >
                      {isUpdatingTracking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                      <span>Save Manual Tracking Details</span>
                    </button>
                  </div>

                  {/* Courier Webhook Scan Actions */}
                  <div className="pt-2 border-t border-rose-light/50">
                    <p className="text-xs uppercase tracking-wider text-[var(--text-secondary)] font-semibold mb-1.5">
                      Courier Webhook Scan Events
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={isUpdatingTracking}
                          onClick={() => handleSimulateWebhook(st)}
                          className="px-2.5 py-1 rounded border border-rose-light bg-offwhite hover:bg-burgundy hover:text-white text-xs font-medium transition-colors"
                        >
                          {st.replace(/_/g, ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Internal Boutique Staff Notes */}
                <div className="p-4 rounded-xl border border-rose-light bg-white space-y-2">
                  <h4 className="font-serif text-sm font-bold text-burgundy">
                    Internal Staff Notes (Private)
                  </h4>
                  <textarea
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Private notes about customer preferences, custom measurements, etc."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 text-xs rounded-xl resize-none"
                  />
                  <button
                    onClick={handleSaveNotes}
                    disabled={isSavingNotes}
                    className="px-4 py-1.5 rounded-lg border border-rose-light bg-blush/30 hover:bg-blush text-burgundy text-xs font-semibold transition-colors flex items-center gap-1"
                  >
                    {isSavingNotes ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                    <span>Save Notes</span>
                  </button>
                </div>

                {/* Status History Timeline */}
                <div className="space-y-2 pt-2 border-t border-rose-light/50">
                  <h4 className="font-serif text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                    Status History Timeline
                  </h4>
                  <div className="space-y-2">
                    {orderDetail.statusHistory?.map((hist) => (
                      <div key={hist.id} className="text-xs p-2.5 rounded-lg bg-blush/10 border border-rose-light/60 flex items-start justify-between">
                        <div>
                          <span className="font-bold text-burgundy">{hist.status}</span>
                          <p className="text-[var(--text-secondary)] text-xs mt-0.5">{hist.notes || 'Status updated.'}</p>
                          {hist.admin && (
                            <p className="text-xs text-[var(--text-muted)]">Updated by: {hist.admin.name}</p>
                          )}
                        </div>
                        <span className="text-xs text-[var(--text-muted)]">
                          {new Date(hist.createdAt).toLocaleString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {invoiceModalData?.invoice && (
        <InvoicePreviewModal
          isOpen={Boolean(invoiceModalData)}
          onClose={() => setInvoiceModalData(null)}
          invoice={invoiceModalData.invoice}
          creditNote={invoiceModalData.creditNote}
          storeSettings={invoiceModalData.storeSettings}
          onDownloadPdf={(type) => {
            if (type === 'credit-note') {
              handleDownloadInvoice(
                invoiceModalData.invoice.id,
                invoiceModalData.creditNote?.creditNoteNumber,
                'credit-note'
              );
            } else {
              handleDownloadInvoice(
                invoiceModalData.invoice.id,
                invoiceModalData.invoice.invoiceNumber,
                'invoice'
              );
            }
          }}
          downloading={downloadingInvoice}
        />
      )}
    </div>
  );
}