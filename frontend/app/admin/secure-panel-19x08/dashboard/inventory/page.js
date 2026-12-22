'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Boxes,
  Search,
  AlertTriangle,
  CheckCircle2,
  Save,
  RefreshCw,
  ExternalLink,
  FilterX,
  Edit3,
  Layers,
} from 'lucide-react';
import { getAdminInventory, updateInventory } from '@/services/admin.service';
import { toast } from 'sonner';

const INPUT_CLS =
  'bg-[var(--adm-input-bg)] text-[var(--adm-text)] placeholder:text-[var(--adm-text-muted)] border border-[var(--adm-border)] focus:border-[var(--adm-gold)] focus:outline-none focus:ring-2 focus:ring-amber-500/20 transition-colors rounded-xl text-xs sm:text-sm';

export default function AdminInventoryPage() {
  const [variants, setVariants] = useState([]);
  const [summary, setSummary] = useState({
    totalVariants: 0,
    filteredVariants: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    totalUnits: 0,
  });
  const [filterOptions, setFilterOptions] = useState({
    products: [],
    colors: [],
    sizes: [],
  });
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [productId, setProductId] = useState('');
  const [colorId, setColorId] = useState('');
  const [sizeId, setSizeId] = useState('');
  const [stockStatus, setStockStatus] = useState('ALL'); // 'ALL' | 'IN' | 'LOW' | 'OUT'

  const [stockEdits, setStockEdits] = useState({});
  const [savingId, setSavingId] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const urlSearch = params.get('search') || '';
    const urlStatus = params.get('stockStatus') || '';
    if (urlSearch) {
      setSearchTerm(urlSearch);
      setDebouncedSearch(urlSearch.trim());
    }
    if (urlStatus && ['ALL', 'IN', 'LOW', 'OUT'].includes(urlStatus.toUpperCase())) {
      setStockStatus(urlStatus.toUpperCase());
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminInventory({
        search: debouncedSearch || undefined,
        productId: productId || undefined,
        colorId: colorId || undefined,
        sizeId: sizeId || undefined,
        stockStatus: stockStatus !== 'ALL' ? stockStatus : undefined,
      });
      const payload = res.data || res;
      setVariants(payload.variants || []);
      if (payload.summary) setSummary(payload.summary);
      if (payload.filters) setFilterOptions(payload.filters);
    } catch (err) {
      console.error(err);
      toast.error(err?.message || 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, productId, colorId, sizeId, stockStatus]);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const handleStockChange = (variantId, val) => {
    setStockEdits((prev) => ({
      ...prev,
      [variantId]: val,
    }));
  };

  const handleSaveStock = async (variantId, currentStock) => {
    const raw = stockEdits[variantId] !== undefined ? stockEdits[variantId] : currentStock;
    const trimmed = String(raw).trim();
    if (!/^\d+$/.test(trimmed)) {
      toast.error('Stock quantity must be a valid non-negative integer');
      return;
    }
    const num = parseInt(trimmed, 10);
    if (!Number.isInteger(num) || num < 0) {
      toast.error('Stock quantity must be 0 or greater');
      return;
    }

    setSavingId(variantId);
    try {
      await updateInventory(variantId, num);
      toast.success('Variant stock updated');
      setStockEdits((prev) => {
        const copy = { ...prev };
        delete copy[variantId];
        return copy;
      });
      fetchInventory();
    } catch (err) {
      console.error(err);
      toast.error(err?.message || 'Failed to update stock');
    } finally {
      setSavingId(null);
    }
  };

  const hasActiveFilters =
    Boolean(searchTerm.trim()) || Boolean(productId) || Boolean(colorId) || Boolean(sizeId) || stockStatus !== 'ALL';

  const clearFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setProductId('');
    setColorId('');
    setSizeId('');
    setStockStatus('ALL');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl lg:text-3xl font-bold text-[#1C1C1C] dark:text-[var(--text-primary)]">
            Inventory &amp; Size-Wise Stock Manager
          </h1>
          <p className="text-sm text-[#6B7280] dark:text-[var(--text-secondary)] mt-1">
            Filter and update independent stock quantities across every product color, size, and SKU.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchInventory}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#111111] dark:text-[var(--text-primary)] bg-white dark:bg-[var(--surface)] border border-[#E5E7EB] dark:border-[var(--line)] rounded-xl hover:bg-[#F9FAFB] dark:hover:bg-[var(--surface-hover)] transition self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[var(--surface)] p-4 rounded-xl border border-[#E5E7EB] dark:border-[var(--line)] shadow-xs">
          <p className="text-xs text-[#6B7280] dark:text-[var(--text-muted)] font-medium flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" /> Tracked Variants
          </p>
          <p className="font-serif text-2xl font-bold text-[#111111] dark:text-[var(--text-primary)] mt-1">
            {summary.totalVariants}
          </p>
        </div>
        <div className="bg-white dark:bg-[var(--surface)] p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/50 shadow-xs">
          <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Total Units
          </p>
          <p className="font-serif text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
            {summary.totalUnits}
          </p>
        </div>
        <div className="bg-white dark:bg-[var(--surface)] p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 shadow-xs">
          <p className="text-xs text-amber-700 dark:text-amber-400 font-medium flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> Low Stock (1-5)
          </p>
          <p className="font-serif text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1">
            {summary.lowStockCount}
          </p>
        </div>
        <div className="bg-white dark:bg-[var(--surface)] p-4 rounded-xl border border-rose-200 dark:border-rose-900/50 shadow-xs">
          <p className="text-xs text-rose-700 dark:text-rose-400 font-medium flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> Out of Stock (0)
          </p>
          <p className="font-serif text-2xl font-bold text-rose-700 dark:text-rose-400 mt-1">
            {summary.outOfStockCount}
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-[var(--surface)] p-4 rounded-xl border border-[#E5E7EB] dark:border-[var(--line)] shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7280]" />
            <input
              type="text"
              placeholder="Search product or SKU..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`${INPUT_CLS} w-full pl-9 pr-3 py-2`}
              aria-label="Search inventory by product or SKU"
            />
          </div>

          {/* Product Filter */}
          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className={`${INPUT_CLS} w-full px-3 py-2`}
            aria-label="Filter by product"
          >
            <option value="">All Products</option>
            {filterOptions.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>

          {/* Color Filter */}
          <select
            value={colorId}
            onChange={(e) => setColorId(e.target.value)}
            className={`${INPUT_CLS} w-full px-3 py-2`}
            aria-label="Filter by color"
          >
            <option value="">All Colors</option>
            {filterOptions.colors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {/* Size Filter */}
          <select
            value={sizeId}
            onChange={(e) => setSizeId(e.target.value)}
            className={`${INPUT_CLS} w-full px-3 py-2`}
            aria-label="Filter by size"
          >
            <option value="">All Sizes</option>
            {filterOptions.sizes.map((s) => (
              <option key={s.id} value={s.id}>
                Size: {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'ALL', label: 'All Variants' },
              { id: 'IN', label: 'In Stock' },
              { id: 'LOW', label: 'Low Stock (1-5)' },
              { id: 'OUT', label: 'Out of Stock' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStockStatus(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${stockStatus === tab.id
                  ? 'bg-[var(--adm-gold)] text-white dark:text-[#151515]'
                  : 'bg-[var(--adm-card-alt)] text-[var(--adm-text-muted)] hover:bg-[var(--adm-hover-bg)] hover:text-[var(--adm-text)]'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-[#6B7280] dark:text-[var(--text-muted)]">
              Showing <strong className="text-[#111111] dark:text-[var(--text-primary)]">{variants.length}</strong> variants
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline"
              >
                <FilterX className="w-3.5 h-3.5" />
                Clear Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white dark:bg-[var(--surface)] rounded-xl border border-[#E5E7EB] dark:border-[var(--line)] shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-[#6B7280] dark:text-[var(--text-muted)]">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#111111] dark:text-[var(--gold)]" />
            Loading variant inventory...
          </div>
        ) : variants.length === 0 ? (
          <div className="p-12 text-center">
            <Boxes className="w-10 h-10 mx-auto text-[#9CA3AF] mb-3" />
            <h3 className="text-base font-semibold text-[#111111] dark:text-[var(--text-primary)]">
              No matching inventory variants found
            </h3>
            <p className="text-xs text-[#6B7280] mt-1">
              Try adjusting your product, color, size, or stock filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[var(--line)] bg-[#F9FAFB] dark:bg-[var(--surface-raised)] text-[11px] font-bold uppercase tracking-wider text-[#4B5563] dark:text-[var(--text-muted)]">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Color</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Variant SKU</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Stock Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6] dark:divide-[var(--line)] text-sm">
                {variants.map((v) => {
                  const thumb = v.product?.images?.[0]?.url;
                  const currentVal = stockEdits[v.id] !== undefined ? stockEdits[v.id] : String(v.stock);
                  const hasChanged =
                    stockEdits[v.id] !== undefined && String(stockEdits[v.id]).trim() !== String(v.stock);

                  return (
                    <tr
                      key={v.id}
                      className="hover:bg-[#F9FAFB] dark:hover:bg-[var(--surface-raised)]/50 transition-colors"
                    >
                      {/* Product */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={v.product?.name || 'Product'}
                              className="w-10 h-12 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-12 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] flex items-center justify-center shrink-0">
                              <Boxes className="w-4 h-4 text-[#9CA3AF]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-[#111111] dark:text-[var(--text-primary)] truncate max-w-[220px]">
                                {v.product?.name || 'Product'}
                              </p>
                              {v.product?.slug && (
                                <Link
                                  href={`/product/${v.product.slug}`}
                                  target="_blank"
                                  className="text-[#6B7280] hover:text-[#111111]"
                                  title="View product on store"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </Link>
                              )}
                              {v.productId && (
                                <Link
                                  href={`/admin/secure-panel-19x08/dashboard/products/${v.productId}/edit`}
                                  className="text-[#6B7280] hover:text-[#111111]"
                                  title="Edit product"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </Link>
                              )}
                            </div>
                            <p className="text-xs text-[#6B7280] font-mono">
                              Base: {v.product?.sku || '—'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Color */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {v.color ? (
                          <div className="inline-flex items-center gap-2">
                            <span
                              className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                              style={{ backgroundColor: v.color.hex || '#CCCCCC' }}
                            />
                            <span className="font-medium text-[#111111] dark:text-[var(--text-primary)]">
                              {v.color.name}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-[#9CA3AF]">—</span>
                        )}
                      </td>

                      {/* Size */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#F3F4F6] dark:bg-[var(--surface-raised)] border border-[#E5E7EB] dark:border-[var(--line)] text-xs font-bold text-[#111111] dark:text-[var(--text-primary)]">
                          {v.size?.name || '—'}
                        </span>
                      </td>

                      {/* Variant SKU */}
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-[#374151] dark:text-[var(--text-secondary)]">
                        {v.sku}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {v.stock <= 0 ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
                            Out of Stock
                          </span>
                        ) : v.stock <= 5 ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                            Low Stock
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                            In Stock
                          </span>
                        )}
                      </td>

                      {/* Stock Edit */}
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={currentVal}
                            onChange={(e) => handleStockChange(v.id, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && hasChanged) {
                                e.preventDefault();
                                handleSaveStock(v.id, v.stock);
                              }
                            }}
                            aria-label={`Stock quantity for ${v.sku}`}
                            className="bg-[var(--adm-input-bg)] text-[var(--adm-text)] border border-[var(--adm-border)] focus:border-[var(--adm-gold)] focus:outline-none w-20 text-center text-xs font-mono font-bold py-1.5 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveStock(v.id, v.stock)}
                            disabled={!hasChanged || savingId === v.id}
                            className={`p-1.5 rounded-lg transition ${
                                hasChanged
                                  ? 'bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white cursor-pointer'
                                  : 'bg-[var(--adm-card-alt)] text-[var(--adm-text-muted)] cursor-not-allowed opacity-50'
                            }`}
                            title="Save stock quantity"
                          >
                            {savingId === v.id ? (
                              <RefreshCw className="w-4 h-4 animate-spin" />
                            ) : (
                              <Save className="w-4 h-4" />
                            )}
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
      </div>
    </div>
  );
}
