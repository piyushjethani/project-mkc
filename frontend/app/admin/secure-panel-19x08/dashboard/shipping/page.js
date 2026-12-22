'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import {
  cancelAdminNimbusShipment,
  checkAdminOrderServiceability,
  createAdminNimbusShipment,
  generateAdminShipmentManifest,
  getAdminShipmentDetail,
  getAdminShipmentLabel,
  getAdminShipments,
  getAdminShippingRateLogs,
  requestAdminShipmentPickup,
  submitAdminNdrAction,
  syncAdminShipmentTracking,
  testAdminShippingRate,
} from '@/services/shipment.service';
import { formatINR, formatINRPrecise } from '@/lib/utils';
import ShippingSettingsCard from '@/components/admin/ShippingSettingsCard';
import { toast } from 'sonner';

const FILTER_TABS = [
  { id: 'all', label: 'All Shipments' },
  { id: 'pending', label: 'Pending' },
  { id: 'ready', label: 'Ready to Ship' },
  { id: 'picked_up', label: 'Picked Up' },
  { id: 'in_transit', label: 'In Transit' },
  { id: 'out_for_delivery', label: 'Out for Delivery' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'ndr', label: 'NDR' },
  { id: 'rto', label: 'RTO' },
  { id: 'returned', label: 'Returned' },
  { id: 'cancelled', label: 'Cancelled' },
];

function AdminShippingManagementContent() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [busyOrderId, setBusyOrderId] = useState(null);
  const [serviceabilityModal, setServiceabilityModal] = useState(null);
  const [selectedCourierId, setSelectedCourierId] = useState('');
  const [detailModal, setDetailModal] = useState(null);
  const [ndrModalOrder, setNdrModalOrder] = useState(null);
  const [ndrAction, setNdrAction] = useState('re-attempt');
  const [ndrComments, setNdrComments] = useState('');
  const [submittingNdr, setSubmittingNdr] = useState(false);

  // Admin View Tabs & NimbusPost Rate Diagnostics / Comparison Tool
  const searchParams = useSearchParams();
  const initialTab = searchParams?.get('tab');
  const [activeTab, setActiveTab] = useState(
    ['shipments', 'settings', 'rate-tester', 'logs'].includes(initialTab)
      ? initialTab
      : 'shipments'
  ); // 'shipments' | 'settings' | 'rate-tester' | 'logs'

  useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam && ['shipments', 'settings', 'rate-tester', 'logs'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);
  const [rateForm, setRateForm] = useState({
    originPincode: '302001',
    destinationPincode: '110001',
    weightKg: '1',
    lengthCm: '35',
    breadthCm: '25',
    heightCm: '5',
    paymentMethod: 'PREPAID',
    orderAmount: '1000',
    courierName: '',
    dashboardRate: '',
  });
  const [testingRate, setTestingRate] = useState(false);
  const [rateTestResult, setRateTestResult] = useState(null);
  const [rateSlabFilter, setRateSlabFilter] = useState('all'); // 'all' | '1kg' | 'surface' | 'air'
  const [rateLogsData, setRateLogsData] = useState(null);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const loadRateLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await getAdminShippingRateLogs(30);
      setRateLogsData(res);
    } catch (err) {
      toast.error(err?.message || 'Could not load shipping calculation logs.');
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  const handleRunRateTest = async (e, overrideCourierId = null) => {
    if (e) e.preventDefault();
    if (!/^\d{6}$/.test(rateForm.destinationPincode.trim())) {
      toast.error('Please enter a valid 6-digit delivery PIN code.');
      return;
    }
    setTestingRate(true);
    try {
      const res = await testAdminShippingRate({
        originPincode: rateForm.originPincode.trim(),
        destinationPincode: rateForm.destinationPincode.trim(),
        weightKg: Number(rateForm.weightKg) || 1,
        lengthCm: Number(rateForm.lengthCm) || 30,
        breadthCm: Number(rateForm.breadthCm) || 25,
        heightCm: Number(rateForm.heightCm) || 15,
        paymentMethod: rateForm.paymentMethod,
        orderAmount: Number(rateForm.orderAmount) || 1000,
        courierName: overrideCourierId ? '' : rateForm.courierName.trim(),
        courierId: overrideCourierId || null,
        dashboardRate: rateForm.dashboardRate !== '' ? Number(rateForm.dashboardRate) : null,
      });
      setRateTestResult(res);
      loadRateLogs();
    } catch (err) {
      toast.error(err?.message || 'Failed to test NimbusPost shipping rate.');
    } finally {
      setTestingRate(false);
    }
  };

  const loadShipments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminShipments({
        filter,
        search: search.trim() || undefined,
        page,
        limit: 12,
      });
      setData(res);
    } catch (err) {
      toast.error(err?.message || 'Failed to load shipments.');
    } finally {
      setLoading(false);
    }
  }, [filter, search, page]);

  useEffect(() => {
    const timer = setTimeout(loadShipments, 200);
    return () => clearTimeout(timer);
  }, [loadShipments]);

  const handleCheckServiceability = async (shipment) => {
    setBusyOrderId(shipment.id);
    try {
      const res = await checkAdminOrderServiceability(shipment.id);
      setServiceabilityModal({ order: shipment, info: res });
      setSelectedCourierId(res?.courierId || res?.availableCouriers?.[0]?.courierId || '');
    } catch (err) {
      toast.error(err?.message || 'Could not check NimbusPost serviceability.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleBookShipment = async (orderId, courierId = null) => {
    setBusyOrderId(orderId);
    try {
      const res = await createAdminNimbusShipment(orderId, { courierId });
      toast.success(res?.message || 'NimbusPost shipment created.');
      setServiceabilityModal(null);
      loadShipments();
    } catch (err) {
      toast.error(err?.message || 'Could not book NimbusPost shipment.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handlePickup = async (shipment) => {
    setBusyOrderId(shipment.id);
    try {
      const res = await requestAdminShipmentPickup(shipment.id);
      toast.success(res?.message || 'Pickup scheduled.');
      loadShipments();
    } catch (err) {
      toast.error(err?.message || 'Could not schedule pickup.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDownloadLabel = async (shipment) => {
    setBusyOrderId(shipment.id);
    try {
      const res = await getAdminShipmentLabel(shipment.id);
      if (res?.labelUrl) {
        window.open(res.labelUrl, '_blank', 'noopener,noreferrer');
        toast.success('Shipping label opened.');
      } else {
        toast.info('Label URL is not available yet.');
      }
      loadShipments();
    } catch (err) {
      toast.error(err?.message || 'Could not retrieve shipping label.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleManifest = async (shipment) => {
    setBusyOrderId(shipment.id);
    try {
      const res = await generateAdminShipmentManifest(shipment.id);
      if (res?.manifestUrl) {
        window.open(res.manifestUrl, '_blank', 'noopener,noreferrer');
      }
      toast.success('Manifest generated successfully.');
      loadShipments();
    } catch (err) {
      toast.error(err?.message || 'Could not generate manifest.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleTrack = async (shipment) => {
    setBusyOrderId(shipment.id);
    try {
      await syncAdminShipmentTracking(shipment.id);
      const detail = await getAdminShipmentDetail(shipment.id);
      setDetailModal(detail);
      loadShipments();
    } catch (err) {
      toast.error(err?.message || 'Could not sync tracking.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancel = async (shipment) => {
    if (!window.confirm(`Cancel NimbusPost shipment for Order #${shipment.orderNumber}?`)) return;
    setBusyOrderId(shipment.id);
    try {
      const res = await cancelAdminNimbusShipment(shipment.id, 'Cancelled by Admin');
      toast.success(res?.message || 'Shipment cancelled.');
      loadShipments();
    } catch (err) {
      toast.error(err?.message || 'Could not cancel shipment.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleNdrSubmit = async (e) => {
    e.preventDefault();
    if (!ndrModalOrder) return;
    setSubmittingNdr(true);
    try {
      const res = await submitAdminNdrAction(ndrModalOrder.id, {
        action: ndrAction,
        comments: ndrComments.trim(),
      });
      toast.success(res?.message || 'NDR action submitted.');
      setNdrModalOrder(null);
      setNdrComments('');
      loadShipments();
    } catch (err) {
      toast.error(err?.message || 'Could not submit NDR action.');
    } finally {
      setSubmittingNdr(false);
    }
  };

  const overview = data?.overview || {};
  const shipments = data?.shipments || [];
  const meta = data?.meta || { page: 1, totalPages: 1, total: 0 };

  const kpiCards = [
    { key: 'all', label: 'Total Shipments', value: overview.total || 0 },
    { key: 'pending', label: 'Pending', value: overview.pending || 0 },
    { key: 'ready', label: 'Ready to Ship', value: overview.readyToShip || 0 },
    { key: 'picked_up', label: 'Picked Up', value: overview.pickedUp || 0 },
    { key: 'in_transit', label: 'In Transit', value: overview.inTransit || 0 },
    { key: 'out_for_delivery', label: 'Out for Delivery', value: overview.outForDelivery || 0 },
    { key: 'delivered', label: 'Delivered', value: overview.delivered || 0 },
    { key: 'ndr', label: 'NDR / Failed', value: overview.ndr || 0 },
    { key: 'rto', label: 'RTO', value: overview.rto || 0 },
    { key: 'returned', label: 'Returned', value: overview.returned || 0 },
    { key: 'cancelled', label: 'Cancelled', value: overview.cancelled || 0 },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] font-semibold text-[var(--gold-text)]">
            NimbusPost Logistics Suite
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--text-heading)]">
            Shipping Management
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Pickup Warehouse: {data?.pickupWarehouse?.warehouseName || 'Primary'} ({data?.pickupWarehouse?.city || 'Bhilwara'} — {data?.pickupWarehouse?.pincode || '302001'})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${
              data?.nimbuspostConfigured
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {data?.nimbuspostConfigured ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>NimbusPost Live Connected</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Add NimbusPost Env Credentials</span>
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--btn)] text-[var(--btnink)] text-xs font-semibold hover:opacity-90 transition"
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Update Delivery Charges</span>
          </button>
          <button
            type="button"
            onClick={loadShipments}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--gold)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Section Switcher Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {[
          { id: 'shipments', label: 'Shipments & Fulfillment' },
          { id: 'settings', label: 'Shipping & Delivery Settings' },
          { id: 'rate-tester', label: 'Rate Tester & Dashboard Comparison' },
          { id: 'logs', label: 'Calculation Logs & API History' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              if (tab.id === 'logs' || tab.id === 'rate-tester') loadRateLogs();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              activeTab === tab.id
                ? 'bg-[var(--btn)] text-[var(--btnink)] border-[var(--btn)]'
                : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--line)] hover:border-[var(--gold)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'settings' && <ShippingSettingsCard />}

      {activeTab === 'rate-tester' && (
        <div className="space-y-6">
          <form
            onSubmit={handleRunRateTest}
            className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
              <div>
                <h2 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                  NimbusPost Rate Tester &amp; Dashboard Mismatch Comparison
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Compare NimbusPost Dashboard rates directly against live API rates using identical weight, dimensions, pincodes, and payment mode.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Pickup Pincode
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={rateForm.originPincode}
                  onChange={(e) => setRateForm((p) => ({ ...p, originPincode: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Delivery Pincode
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={rateForm.destinationPincode}
                  onChange={(e) => setRateForm((p) => ({ ...p, destinationPincode: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Weight (KG)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.05"
                  value={rateForm.weightKg}
                  onChange={(e) => setRateForm((p) => ({ ...p, weightKg: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Payment Mode
                </label>
                <select
                  value={rateForm.paymentMethod}
                  onChange={(e) => setRateForm((p) => ({ ...p, paymentMethod: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                >
                  <option value="PREPAID">PREPAID</option>
                  <option value="COD">COD</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Order Amount (₹)
                </label>
                <input
                  type="number"
                  min="1"
                  value={rateForm.orderAmount}
                  onChange={(e) => setRateForm((p) => ({ ...p, orderAmount: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Length (CM)
                </label>
                <input
                  type="number"
                  min="1"
                  value={rateForm.lengthCm}
                  onChange={(e) => setRateForm((p) => ({ ...p, lengthCm: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Width (CM)
                </label>
                <input
                  type="number"
                  min="1"
                  value={rateForm.breadthCm}
                  onChange={(e) => setRateForm((p) => ({ ...p, breadthCm: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Height (CM)
                </label>
                <input
                  type="number"
                  min="1"
                  value={rateForm.heightCm}
                  onChange={(e) => setRateForm((p) => ({ ...p, heightCm: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Courier Name Filter
                </label>
                <input
                  type="text"
                  placeholder="e.g. Shadowfax"
                  value={rateForm.courierName}
                  onChange={(e) => setRateForm((p) => ({ ...p, courierName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Dashboard Rate (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Optional e.g. 89.20"
                  value={rateForm.dashboardRate}
                  onChange={(e) => setRateForm((p) => ({ ...p, dashboardRate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setRateForm({
                      originPincode: '302001',
                      destinationPincode: '110001',
                      weightKg: '1',
                      lengthCm: '35',
                      breadthCm: '25',
                      heightCm: '5',
                      paymentMethod: 'PREPAID',
                      orderAmount: '1000',
                      courierName: '',
                      dashboardRate: '',
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-[var(--line)] text-[var(--text-secondary)] hover:border-[var(--gold)]"
                >
                  Load 1 KG Parcel (302001 · 35×25×5)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRateForm({
                      originPincode: '302001',
                      destinationPincode: '110001',
                      weightKg: '1',
                      lengthCm: '30',
                      breadthCm: '25',
                      heightCm: '15',
                      paymentMethod: 'PREPAID',
                      orderAmount: '1000',
                      courierName: '',
                      dashboardRate: '',
                    })
                  }
                  className="px-3 py-1.5 rounded-lg border border-[var(--line)] text-[var(--text-secondary)] hover:border-[var(--gold)]"
                >
                  Load Box Test (302001 · 30×25×15)
                </button>
              </div>
              <button
                type="submit"
                disabled={testingRate}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--btn)] text-[var(--btnink)] text-xs font-semibold disabled:opacity-60"
              >
                {testingRate ? <Loader2 className="w-4 h-4 animate-spin" /> : <Truck className="w-4 h-4" />}
                <span>{testingRate ? 'Calculating...' : 'Calculate & Compare Live Rates'}</span>
              </button>
            </div>
          </form>

          {rateTestResult && (
            <div className="space-y-4">
              {/* Comparison & Weight Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-1 text-xs">
                  <span className="text-[var(--text-muted)] uppercase tracking-wider">Dashboard Rate</span>
                  <p className="font-serif text-2xl font-bold text-[var(--text-heading)]">
                    {rateTestResult.comparison?.dashboardRate !== null &&
                    rateTestResult.comparison?.dashboardRate !== undefined
                      ? formatINRPrecise(rateTestResult.comparison.dashboardRate)
                      : 'Not entered'}
                  </p>
                  <span className="text-[var(--text-secondary)] block">
                    Mode: <strong>{rateTestResult.paymentMode}</strong> · Origin:{' '}
                    <strong>{rateTestResult.pickupPincode}</strong> → Dest:{' '}
                    <strong>{rateTestResult.pincode}</strong>
                  </span>
                </div>

                <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-1 text-xs">
                  <span className="text-[var(--text-muted)] uppercase tracking-wider">Website API Rate</span>
                  <p className="font-serif text-2xl font-bold text-[var(--text-heading)]">
                    {formatINRPrecise(rateTestResult.comparison?.websiteApiRate ?? 0)}
                  </p>
                  <span className="text-[var(--text-secondary)] block">
                    Courier: <strong>{rateTestResult.comparison?.courierName}</strong>
                  </span>
                </div>

                <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-1 text-xs">
                  <span className="text-[var(--text-muted)] uppercase tracking-wider">
                    Difference / Chargeable Weight
                  </span>
                  <p className="font-serif text-2xl font-bold text-[var(--text-heading)]">
                    {rateTestResult.comparison?.difference !== null &&
                    rateTestResult.comparison?.difference !== undefined
                      ? `${rateTestResult.comparison.difference >= 0 ? '+' : ''}${formatINRPrecise(
                          rateTestResult.comparison.difference
                        )}`
                      : `${rateTestResult.weightDetails?.chargeableWeightKg || 1} kg`}
                  </p>
                  <span className="text-[var(--text-secondary)] block">
                    Actual: {rateTestResult.weightDetails?.actualWeightKg} kg · Vol:{' '}
                    {rateTestResult.weightDetails?.volumetricWeightKg} kg · Applied:{' '}
                    <strong>{rateTestResult.comparison?.apiChargeableWeightKg} kg</strong>
                  </span>
                </div>
              </div>

              {(rateTestResult.comparison?.diagnosticReasons || []).length > 0 && (
                <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs space-y-1">
                  <p className="font-semibold">Rate Diagnostic Notes:</p>
                  {rateTestResult.comparison.diagnosticReasons.map((r, i) => (
                    <p key={i}>• {r}</p>
                  ))}
                </div>
              )}

              {/* Couriers Breakdown Table */}
              <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--text-heading)]">
                    Live NimbusPost Couriers ({(rateTestResult.availableCouriers || []).length}) — Click a row to compare
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'all', label: 'All Slabs' },
                      { id: '1kg', label: '1 KG / 500g Partners' },
                      { id: 'surface', label: 'Surface' },
                      { id: 'air', label: 'Air' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setRateSlabFilter(f.id)}
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors ${
                          rateSlabFilter === f.id
                            ? 'bg-[var(--btn)] text-[var(--btnink)] border-[var(--btn)]'
                            : 'border-[var(--line)] text-[var(--text-secondary)] hover:border-[var(--gold)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--surface-raised)] border-b border-[var(--line)] text-[var(--text-secondary)] uppercase">
                      <tr>
                        <th className="py-2.5 px-3">Courier Partner</th>
                        <th className="py-2.5 px-3">Mode</th>
                        <th className="py-2.5 px-3">Min Slab / Chargeable</th>
                        <th className="py-2.5 px-3">EDD</th>
                        <th className="py-2.5 px-3">Forward Freight</th>
                        <th className="py-2.5 px-3">COD Fee</th>
                        <th className="py-2.5 px-3">RTO Fee</th>
                        <th className="py-2.5 px-3">GST (Incl.)</th>
                        <th className="py-2.5 px-3 text-right">Total Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {(rateTestResult.availableCouriers || [])
                        .filter((c) => {
                          if (rateSlabFilter === '1kg') {
                            return c.isOneKgPartner || (c.minWeightGrams && c.minWeightGrams <= 1000);
                          }
                          if (rateSlabFilter === 'surface') return c.serviceType === 'SURFACE';
                          if (rateSlabFilter === 'air') return c.serviceType === 'AIR';
                          return true;
                        })
                        .map((c) => {
                        const isMatched =
                          rateTestResult.matchedCourier?.courierId === c.courierId;
                        return (
                          <tr
                            key={c.courierId || c.courierName}
                            onClick={() => handleRunRateTest(null, c.courierId)}
                            className={`cursor-pointer hover:bg-[var(--surface-hover)] ${
                              isMatched ? 'bg-[var(--surface-raised)] font-semibold' : ''
                            }`}
                          >
                            <td className="py-2.5 px-3 text-[var(--text-heading)]">{c.courierName}</td>
                            <td className="py-2.5 px-3">{c.serviceType}</td>
                            <td className="py-2.5 px-3">
                              {c.minWeightGrams ? `${c.minWeightGrams / 1000} kg` : '—'} /{' '}
                              {c.chargeableWeightKg} kg
                            </td>
                            <td className="py-2.5 px-3">{c.estimatedDays}</td>
                            <td className="py-2.5 px-3">{formatINRPrecise(c.freightCharges)}</td>
                            <td className="py-2.5 px-3">{formatINRPrecise(c.codCharges)}</td>
                            <td className="py-2.5 px-3">
                              {c.rtoCharges !== null ? formatINRPrecise(c.rtoCharges) : 'N/A via API'}
                            </td>
                            <td className="py-2.5 px-3">{formatINRPrecise(c.gstAmount)}</td>
                            <td className="py-2.5 px-3 text-right text-[var(--text-heading)]">
                              {formatINRPrecise(c.totalCharges)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold text-[var(--text-heading)]">
              Shipping Calculation Logs &amp; Last Successful API Response
            </h2>
            <button
              type="button"
              onClick={loadRateLogs}
              disabled={loadingLogs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--line)] text-xs font-semibold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
              <span>Reload Logs</span>
            </button>
          </div>

          {rateLogsData?.lastSuccessfulApiResponse && (
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-2 text-xs">
              <p className="font-semibold text-[var(--text-heading)]">
                Last Successful NimbusPost API Response ({rateLogsData.lastSuccessfulApiResponse.timestamp})
              </p>
              <pre className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--line)] overflow-x-auto text-[11px]">
                {JSON.stringify(rateLogsData.lastSuccessfulApiResponse, null, 2)}
              </pre>
            </div>
          )}

          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--surface-raised)] border-b border-[var(--line)] uppercase text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-2.5 px-3">Time</th>
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3">Route</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3">Weight (Act / Vol / Chg)</th>
                    <th className="py-2.5 px-3">Courier</th>
                    <th className="py-2.5 px-3">Rate</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {(rateLogsData?.logs || []).map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-3 text-[var(--text-muted)]">
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 font-medium">{log.source}</td>
                      <td className="py-2.5 px-3">
                        {log.pickupPincode} → {log.deliveryPincode}
                      </td>
                      <td className="py-2.5 px-3">{log.paymentMode}</td>
                      <td className="py-2.5 px-3">
                        {log.actualWeightKg} / {log.volumetricWeightKg} / <strong>{log.chargeableWeightKg} kg</strong>
                      </td>
                      <td className="py-2.5 px-3">{log.selectedCourier || '—'}</td>
                      <td className="py-2.5 px-3 font-semibold">
                        {log.estimatedTotal !== null ? formatINRPrecise(log.estimatedTotal) : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            log.apiStatus === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {log.apiStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(!rateLogsData?.logs || rateLogsData.logs.length === 0) && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-[var(--text-muted)]">
                        No shipping rate logs recorded yet. Run a rate test or checkout calculation.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'shipments' && (
        <>

      {/* KPI Overview Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {kpiCards.map((card) => {
          const active = filter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setFilter(card.key);
                setPage(1);
              }}
              className={`text-left p-3.5 rounded-xl border transition-all ${
                active
                  ? 'bg-[var(--btn)] text-[var(--btnink)] border-[var(--btn)] shadow-sm'
                  : 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--gold)]'
              }`}
            >
              <span
                className={`text-[11px] font-medium block ${
                  active ? 'text-[var(--btnink)]/80' : 'text-[var(--text-muted)]'
                }`}
              >
                {card.label}
              </span>
              <span className="font-serif text-xl font-bold mt-1 block">{card.value}</span>
            </button>
          );
        })}
      </div>

      {/* Filters & Search */}
      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setFilter(t.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  filter === t.id
                    ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--surface-raised)] border-[var(--line)] text-[var(--text-secondary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Order ID, AWB, Phone, PIN..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-9 pr-3 py-2 rounded-xl text-xs"
            />
          </div>
        </div>

        {/* Shipments List */}
        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--gold)]" />
          </div>
        ) : shipments.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--text-muted)]">
            No shipments match the selected filter.
          </div>
        ) : (
          <div className="space-y-4">
            {shipments.map((s) => {
              const isBusy = busyOrderId === s.id;
              const canPickup = Boolean(s.awbNumber) && s.pickupStatus === 'NOT_SCHEDULED' && s.shipmentStatus !== 'CANCELLED';
              const canCancel = Boolean(s.awbNumber) && !['CANCELLED', 'DELIVERED', 'RTO_DELIVERED'].includes(s.shipmentStatus);
              const showNdr = Boolean(s.ndrStatus || s.shipmentStatus === 'NDR' || s.isRto);

              return (
                <div
                  key={s.id}
                  className="rounded-xl border border-[var(--line)] bg-[var(--surface-raised)]/40 p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--line)]">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-[var(--text-heading)]">
                          #{s.orderNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--line)] text-[11px] font-medium">
                          {s.paymentMethod === 'COD' ? 'COD' : 'Prepaid'} · {s.paymentStatus}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--btn)] text-[var(--btnink)] text-[11px] font-semibold">
                          {s.shipmentStatus}
                        </span>
                        {s.pickupStatus !== 'NOT_SCHEDULED' && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium">
                            Pickup: {s.pickupStatus}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {s.customerName} (+91 {s.customerPhone}) · {s.shippingAddress}, {s.city}, {s.state} — <strong>{s.pincode}</strong>
                      </p>
                    </div>

                    <div className="text-right text-xs">
                      <p className="font-semibold text-sm text-[var(--text-heading)]">{formatINR(s.total)}</p>
                      <p className="text-[var(--text-muted)]">
                        {s.courierName || 'No courier yet'} · AWB: <strong>{s.awbNumber || 'Pending'}</strong>
                      </p>
                    </div>
                  </div>

                  {/* Products summary */}
                  <div className="flex flex-wrap gap-2 text-xs text-[var(--text-secondary)]">
                    {(s.items || []).map((item) => (
                      <span
                        key={item.id}
                        className="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--line)]"
                      >
                        {item.productName} ({item.sizeName}, {item.colorName}) × {item.quantity}
                      </span>
                    ))}
                  </div>

                  {s.errorMessage && (
                    <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                      Booking Note: {s.errorMessage}
                    </p>
                  )}

                  {s.ndrReason && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                      NDR Alert ({s.ndrAttempts} attempts): {s.ndrReason}
                    </p>
                  )}

                  {/* Admin Functional Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleCheckServiceability(s)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium hover:border-[var(--gold)]"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                      <span>Check Serviceability / Select Courier</span>
                    </button>

                    {!s.awbNumber && s.orderStatus !== 'CANCELLED' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleBookShipment(s.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--btn)] text-[var(--btnink)] text-xs font-semibold"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Package className="w-3.5 h-3.5" />}
                        <span>Create Shipment &amp; AWB</span>
                      </button>
                    )}

                    {canPickup && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePickup(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Request Pickup</span>
                      </button>
                    )}

                    {s.awbNumber && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDownloadLabel(s)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium hover:border-[var(--gold)]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Label</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleManifest(s)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium hover:border-[var(--gold)]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Manifest</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleTrack(s)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium hover:border-[var(--gold)]"
                        >
                          <Truck className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                          <span>Track &amp; History</span>
                        </button>
                      </>
                    )}

                    {showNdr && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setNdrModalOrder(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Manage NDR / Return</span>
                      </button>
                    )}

                    {canCancel && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCancel(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white text-xs font-medium"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel Shipment</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 text-xs">
            <span className="text-[var(--text-muted)]">
              Page {meta.page} of {meta.totalPages} ({meta.total} total)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 rounded-lg border border-[var(--border)] disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg border border-[var(--border)] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
        </>
      )}

      {/* Serviceability & Courier Selection Modal */}
      {serviceabilityModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-3xl min-h-[60vh] max-h-[90vh] flex flex-col rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <h3 className="font-serif text-xl text-[var(--text-heading)]">
                Courier Serviceability — #{serviceabilityModal.order.orderNumber}
              </h3>
              <button type="button" onClick={() => setServiceabilityModal(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-[var(--text-secondary)] space-y-1">
              <p>{serviceabilityModal.info?.message}</p>
              {serviceabilityModal.info?.weightDetails && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Actual: <strong>{serviceabilityModal.info.weightDetails.actualWeightKg} kg</strong> ·
                  Volumetric: <strong>{serviceabilityModal.info.weightDetails.volumetricWeightKg} kg</strong> ·
                  Chargeable: <strong>{serviceabilityModal.info.weightDetails.chargeableWeightKg} kg</strong>
                  {serviceabilityModal.info.weightDetails.dimensions
                    ? ` (${serviceabilityModal.info.weightDetails.dimensions.lengthCm}×${serviceabilityModal.info.weightDetails.dimensions.breadthCm}×${serviceabilityModal.info.weightDetails.dimensions.heightCm} cm)`
                    : ''}
                </p>
              )}
            </div>
            <div className="flex-1 min-h-[320px] max-h-[60vh] overflow-y-auto space-y-2.5 pr-1">
              {(serviceabilityModal.info?.availableCouriers || []).map((c) => (
                <label
                  key={c.courierId || c.courierName}
                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer text-xs ${
                    selectedCourierId === c.courierId
                      ? 'border-[var(--btn)] bg-[var(--surface-raised)]'
                      : 'border-[var(--line)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="courierSelect"
                      checked={selectedCourierId === c.courierId}
                      onChange={() => setSelectedCourierId(c.courierId)}
                    />
                    <div>
                      <p className="font-semibold text-[var(--text-heading)]">{c.courierName}</p>
                      <p className="text-[var(--text-muted)]">
                        Est: {c.estimatedDays} · Freight: {formatINRPrecise(c.freightCharges)}
                        {Number(c.codCharges) > 0 ? ` · COD: ${formatINRPrecise(c.codCharges)}` : ''}
                        {c.minWeightGrams ? ` · Slab: ${c.minWeightGrams / 1000}kg` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="font-semibold">{formatINRPrecise(c.totalCharges)}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setServiceabilityModal(null)}
                className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs"
              >
                Close
              </button>
              {!serviceabilityModal.order.awbNumber && (
                <button
                  type="button"
                  onClick={() =>
                    handleBookShipment(serviceabilityModal.order.id, selectedCourierId || null)
                  }
                  className="px-4 py-2 rounded-xl bg-[var(--btn)] text-[var(--btnink)] text-xs font-semibold"
                >
                  Book With Selected Courier
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tracking History Modal */}
      {detailModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <h3 className="font-serif text-xl text-[var(--text-heading)]">
                Tracking History — #{detailModal.order?.orderNumber}
              </h3>
              <button type="button" onClick={() => setDetailModal(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs space-y-1">
              <p>Courier: <strong>{detailModal.order?.shipment?.courierName || detailModal.order?.courier || '—'}</strong></p>
              <p>AWB: <strong>{detailModal.order?.shipment?.awbNumber || detailModal.order?.awbCode || '—'}</strong></p>
              {detailModal.order?.shipment?.trackingUrl && (
                <a
                  href={detailModal.order.shipment.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--gold-text)] hover:underline"
                >
                  Open External Tracking <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <div className="space-y-3 border-l-2 border-[var(--line)] pl-4">
              {(detailModal.order?.shipmentTrackingEvents || []).map((ev) => (
                <div key={ev.id} className="text-xs">
                  <p className="font-semibold text-[var(--text-heading)]">
                    {ev.status} · {new Date(ev.eventDate).toLocaleString('en-IN')}
                  </p>
                  {ev.courierRemarks && <p className="text-[var(--text-secondary)]">{ev.courierRemarks}</p>}
                  {ev.location && <p className="text-[var(--text-muted)]">{ev.location}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* NDR / Return Action Modal */}
      {ndrModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <h3 className="font-serif text-xl text-[var(--text-heading)]">
                NDR Action — #{ndrModalOrder.orderNumber}
              </h3>
              <button type="button" onClick={() => setNdrModalOrder(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleNdrSubmit} className="space-y-3 text-xs">
              <select
                value={ndrAction}
                onChange={(e) => setNdrAction(e.target.value)}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full p-2.5 rounded-xl"
              >
                <option value="re-attempt">Request Courier Re-Attempt</option>
                <option value="return">Return to Origin (RTO)</option>
              </select>
              <textarea
                rows={3}
                value={ndrComments}
                onChange={(e) => setNdrComments(e.target.value)}
                placeholder="Instructions for delivery executive or RTO reason..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full p-2.5 rounded-xl"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNdrModalOrder(null)}
                  className="px-4 py-2 rounded-xl border border-[var(--line)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingNdr}
                  className="px-4 py-2 rounded-xl bg-[var(--btn)] text-[var(--btnink)] font-semibold"
                >
                  {submittingNdr ? 'Submitting...' : 'Submit NDR Action'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminShippingManagementPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-10 text-center text-xs text-[var(--text-muted)]">
          Loading shipping management...
        </div>
      }
    >
      <AdminShippingManagementContent />
    </Suspense>
  );
}
