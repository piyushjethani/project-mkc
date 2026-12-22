export const resolveMediaUrl = (url) => {
  if (!url) return null;
  if (url.startsWith('/uploads')) {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
    return `${apiBase.replace(/\/api\/?$/, '')}${url}`;
  }
  return url;
};

export const ORDER_STATUS_META = {
  NEW: {
    label: 'Pending',
    dotClass: 'bg-orange-500',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
  },
  CONFIRMED: {
    label: 'Confirmed',
    dotClass: 'bg-blue-600',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  },
  PROCESSING: {
    label: 'Processing',
    dotClass: 'bg-purple-600',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
  },
  DISPATCHED: {
    label: 'Shipped',
    dotClass: 'bg-indigo-600',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  },
  DELIVERED: {
    label: 'Delivered',
    dotClass: 'bg-emerald-600',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  CANCELLED: {
    label: 'Cancelled',
    dotClass: 'bg-red-600',
    badgeClass: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  },
};

export const getOrderDisplayStatus = (order) => {
  const ship = String(order?.shipmentStatus || '').toUpperCase();
  if (order?.isRto || ship.includes('RTO_DELIVERED') || ship.includes('RETURN')) {
    return {
      label: 'Returned',
      dotClass: 'bg-teal-600',
      badgeClass: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
    };
  }
  if (
    order?.paymentStatus === 'REFUNDED' ||
    order?.cancellation?.refundStatus === 'COMPLETED' ||
    order?.cancellation?.refundStatus === 'INITIATED' ||
    order?.creditNote
  ) {
    return {
      label: 'Refunded',
      dotClass: 'bg-purple-600',
      badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
    };
  }
  if (order?.status === 'CANCELLED') {
    return ORDER_STATUS_META.CANCELLED;
  }
  if (ship.includes('FAILED') || ship.includes('UNDELIVERED') || ship.includes('RTO')) {
    return {
      label: 'Delivery Issue',
      dotClass: 'bg-red-600',
      badgeClass: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
    };
  }
  if (ship.includes('OUT_FOR_DELIVERY') || ship.includes('OUT FOR DELIVERY') || ship === 'OFD') {
    return {
      label: 'Out for Delivery',
      dotClass: 'bg-orange-500',
      badgeClass: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
    };
  }
  if (ship.includes('IN_TRANSIT') || ship.includes('AWB_ASSIGNED') || ship.includes('PACKED') || ship.includes('MANIFESTED')) {
    return {
      label: 'Shipped',
      dotClass: 'bg-indigo-600',
      badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    };
  }
  return ORDER_STATUS_META[order?.status] || ORDER_STATUS_META.NEW;
};

export const formatDateIN = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const formatDateTimeIN = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export const CANCEL_REASONS = [
  'Ordered by mistake',
  'Wrong size/color',
  'Found a better price',
  'Delivery taking too long',
  'Want to change address',
  'Other',
];
