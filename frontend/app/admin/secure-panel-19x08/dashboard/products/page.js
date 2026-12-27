'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Package,
  Plus,
  Search,
  ExternalLink,
  Edit,
  Trash2,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { getAdminProducts, deleteAdminProduct, getAdminCategories } from '@/services/admin.service';
import { computeProductPricing } from '@/components/store/product/ProductPriceBlock';
import { formatINR } from '@/lib/utils';
import { toast } from 'sonner';

const CONTROL_CLS =
  'bg-[var(--adm-input-bg)] text-[var(--adm-text)] placeholder:text-[var(--adm-text-muted)] border border-[var(--adm-border)] focus:border-[var(--adm-gold)] focus:outline-none focus:ring-2 focus:ring-amber-500/20 transition-colors rounded-xl text-xs';

export default function AdminProductsPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  // Filters state (syncs initial ?search= from global admin search bar)
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  // Deletion modal state
  const [deletingProduct, setDeletingProduct] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search).get('search');
      if (q) {
        setSearch(q);
        setDebouncedSearch(q);
      }
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadCategories = async () => {
    try {
      const cats = await getAdminCategories();
      setCategories(cats || []);
    } catch (err) {
      console.warn('Could not load categories for filter:', err);
    }
  };

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminProducts({
        page,
        limit: 10,
        search: debouncedSearch || undefined,
        category: category || undefined,
        status: status || undefined,
        sort,
      });

      setProducts(res.data || []);
      setMeta(res.meta || { total: 0, page: 1, limit: 10, totalPages: 1 });
    } catch (err) {
      console.error('Failed to load products:', err);
      toast.error('Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, category, status, sort]);

  useEffect(() => {
    loadCategories();
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setDebouncedSearch(search.trim());
  };

  const handleDelete = async () => {
    if (!deletingProduct) return;

    setIsDeleting(true);
    try {
      await deleteAdminProduct(deletingProduct.id);
      toast.success(`Product "${deletingProduct.name}" archived successfully`);
      setDeletingProduct(null);
      loadProducts();
    } catch (err) {
      console.error('Failed to delete product:', err);
      toast.error(err.message || 'Failed to archive product');
    } finally {
      setIsDeleting(false);
    }
  };

  const getStockBadgeClass = (totalStock) => {
    if (totalStock <= 0) {
      return 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20';
    }
    if (totalStock <= 3) {
      return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25';
    }
    return 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20';
  };

  const getStatusBadgeClass = (prodStatus) => {
    if (prodStatus === 'PUBLISHED') {
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35';
    }
    if (prodStatus === 'DRAFT') {
      return 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/35';
    }
    return 'bg-[var(--adm-card-alt)] text-[var(--adm-text-muted)] border border-[var(--adm-border)]';
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-[28px] font-semibold text-[var(--adm-text)] tracking-tight leading-tight">
            Product Catalog ({meta.total})
          </h1>
          <p className="text-xs sm:text-sm text-[var(--adm-text-muted)] mt-1">
            Manage handwoven heirlooms, inventory stock, variants, and bridal collections.
          </p>
        </div>

        <Link
          href="/admin/secure-panel-19x08/dashboard/products/new"
          className="lg:hidden inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Product</span>
        </Link>
      </div>

      {/* Filter & Search Card */}
      <div className="bg-[var(--adm-card-bg)] p-3.5 sm:p-4 rounded-2xl border border-[var(--adm-border)] shadow-xs transition-colors">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          {/* Search Input */}
          <div className="sm:col-span-2 lg:col-span-5 relative">
            <Search className="w-4 h-4 text-[var(--adm-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name or SKU..."
              aria-label="Search products by name or SKU"
              className={`${CONTROL_CLS} w-full pl-10 pr-4 py-2.5`}
            />
          </div>

          {/* Category Dropdown */}
          <div className="lg:col-span-3">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by category"
              className={`${CONTROL_CLS} w-full px-3.5 py-2.5`}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status Dropdown */}
          <div className="lg:col-span-2">
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
              className={`${CONTROL_CLS} w-full px-3.5 py-2.5`}
            >
              <option value="">All Statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>

          {/* Sort Dropdown */}
          <div className="lg:col-span-2">
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              aria-label="Sort products"
              className={`${CONTROL_CLS} w-full px-3.5 py-2.5`}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="popular">Most Popular</option>
            </select>
          </div>
        </form>
      </div>

      {/* Product Catalog Table Card */}
      <div className="bg-[var(--adm-card-bg)] rounded-2xl border border-[var(--adm-border)] shadow-xs overflow-hidden transition-colors">
        {loading ? (
          <div className="py-20 text-center">
            <Loader2 className="w-8 h-8 text-[var(--adm-gold)] animate-spin mx-auto mb-3" />
            <p className="text-xs text-[var(--adm-text-muted)] font-medium">Fetching catalog items...</p>
          </div>
        ) : products.length === 0 ? (
          <div className="py-16 text-center px-4">
            <Package className="w-12 h-12 text-[var(--adm-text-muted)] mx-auto mb-3" />
            <h3 className="font-serif text-lg font-semibold text-[var(--adm-text)] mb-1">
              No products found
            </h3>
            <p className="text-xs text-[var(--adm-text-muted)] max-w-sm mx-auto mb-5">
              Try adjusting your search criteria or add a new luxury outfit to the catalog.
            </p>
            <Link
              href="/admin/secure-panel-19x08/dashboard/products/new"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Product</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[var(--adm-table-head)] border-b border-[var(--adm-border)] text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--adm-text-muted)]">
                  <tr>
                    <th className="py-3.5 px-5">Ensemble</th>
                    <th className="py-3.5 px-4">SKU</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Base Price</th>
                    <th className="py-3.5 px-4">Stock</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--adm-border)]">
                  {products.map((product) => {
                    const isNewBadge = Boolean(product.isNew || product.isNewArrival);
                    const totalStock = product.totalStock ?? 0;
                    const primaryImg = product.primaryImage || '/logo/muskan-logo.webp';

                    return (
                      <tr
                        key={product.id}
                        className="hover:bg-[var(--adm-hover-bg)] transition-colors"
                      >
                        {/* Ensemble (Image + Name + Badges + Variants) */}
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3.5 min-w-[260px]">
                            <div className="relative w-12 h-14 rounded-xl overflow-hidden bg-[var(--adm-card-alt)] border border-[var(--adm-border)] flex-shrink-0">
                              <Image
                                src={primaryImg}
                                alt={product.name}
                                fill
                                unoptimized={String(primaryImg).startsWith('/uploads')}
                                className="object-cover object-top"
                                sizes="48px"
                              />
                            </div>
                            <div className="min-w-0">
                              <Link
                                href={`/admin/secure-panel-19x08/dashboard/products/${product.id}/edit`}
                                className="font-semibold text-[13.5px] text-[var(--adm-text)] hover:text-[var(--adm-gold-ink)] transition-colors line-clamp-2 leading-snug"
                              >
                                {product.name}
                              </Link>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                {isNewBadge && (
                                  <span className="text-[10px] bg-[#252321] dark:bg-[#F5F1E8] text-white dark:text-[#151515] px-2 py-0.5 rounded font-semibold uppercase tracking-wide">
                                    New
                                  </span>
                                )}
                                {product.isTrending && (
                                  <span className="text-[10px] bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] border border-[var(--adm-gold)] px-2 py-0.5 rounded font-semibold uppercase tracking-wide">
                                    Trending
                                  </span>
                                )}
                                <span className="text-[11px] text-[var(--adm-text-muted)] font-normal">
                                  {product.variantsCount}{' '}
                                  {product.variantsCount === 1 ? 'variant' : 'variants'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* SKU */}
                        <td className="py-3.5 px-4 font-mono text-xs text-[var(--adm-text-muted)] whitespace-nowrap">
                          {product.sku}
                        </td>

                        {/* Category */}
                        <td className="py-3.5 px-4 text-xs font-medium text-[var(--adm-text)] whitespace-nowrap">
                          {product.category?.name || '—'}
                        </td>

                        {/* Base Price */}
                        <td className="py-3.5 px-4 font-semibold text-xs text-[var(--adm-text)] whitespace-nowrap">
                          {(() => {
                            const pricing = computeProductPricing(
                              product.basePrice,
                              product.discountType,
                              product.discountValue
                            );
                            if (!pricing.hasDiscount) {
                              return formatINR(pricing.finalPrice);
                            }
                            return (
                              <div className="flex flex-col gap-0.5">
                                <span>{formatINR(pricing.finalPrice)}</span>
                                <span className="text-[10px] font-normal text-[var(--adm-text-muted)] line-through">
                                  {formatINR(pricing.mrp)}
                                </span>
                              </div>
                            );
                          })()}
                        </td>

                        {/* Stock */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold ${getStockBadgeClass(
                              totalStock
                            )}`}
                          >
                            {totalStock} in stock
                          </span>
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${getStatusBadgeClass(
                              product.status
                            )}`}
                          >
                            {product.status}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Link
                              href={`/product/${product.slug}`}
                              target="_blank"
                              className="p-1.5 rounded-lg text-[var(--adm-text-muted)] hover:text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)] transition-colors"
                              title="View Product"
                              aria-label={`View ${product.name}`}
                            >
                              <ExternalLink className="w-4 h-4" />
                            </Link>

                            <Link
                              href={`/admin/secure-panel-19x08/dashboard/products/${product.id}/edit`}
                              className="p-1.5 rounded-lg text-[var(--adm-text-muted)] hover:text-[var(--adm-gold-ink)] hover:bg-[var(--adm-hover-bg)] transition-colors"
                              title="Edit Product"
                              aria-label={`Edit ${product.name}`}
                            >
                              <Edit className="w-4 h-4" />
                            </Link>

                            <button
                              type="button"
                              onClick={() => setDeletingProduct(product)}
                              className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/10 transition-colors"
                              title="Delete Product"
                              aria-label={`Delete ${product.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (Zero Horizontal Overflow) */}
            <div className="md:hidden divide-y divide-[var(--adm-border)]">
              {products.map((product) => {
                const isNewBadge = Boolean(product.isNew || product.isNewArrival);
                const totalStock = product.totalStock ?? 0;
                const primaryImg = product.primaryImage || '/logo/muskan-logo.webp';

                return (
                  <div key={product.id} className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="relative w-14 h-16 rounded-xl overflow-hidden bg-[var(--adm-card-alt)] border border-[var(--adm-border)] shrink-0">
                        <Image
                          src={primaryImg}
                          alt={product.name}
                          fill
                          unoptimized={String(primaryImg).startsWith('/uploads')}
                          className="object-cover object-top"
                          sizes="56px"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/admin/secure-panel-19x08/dashboard/products/${product.id}/edit`}
                          className="font-semibold text-sm text-[var(--adm-text)] line-clamp-2 leading-snug"
                        >
                          {product.name}
                        </Link>
                        <p className="text-[11px] font-mono text-[var(--adm-text-muted)] mt-0.5">
                          {product.sku} · {product.category?.name || 'Uncategorized'}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {isNewBadge && (
                            <span className="text-[10px] bg-[#252321] dark:bg-[#F5F1E8] text-white dark:text-[#151515] px-1.5 py-0.5 rounded font-semibold uppercase">
                              New
                            </span>
                          )}
                          {product.isTrending && (
                            <span className="text-[10px] bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] px-1.5 py-0.5 rounded font-semibold uppercase">
                              Trending
                            </span>
                          )}
                          <span className="text-[11px] text-[var(--adm-text-muted)]">
                            {product.variantsCount} {product.variantsCount === 1 ? 'variant' : 'variants'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--adm-border)]">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[var(--adm-text)]">
                          {formatINR(product.basePrice)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${getStockBadgeClass(
                            totalStock
                          )}`}
                        >
                          {totalStock} in stock
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${getStatusBadgeClass(
                            product.status
                          )}`}
                        >
                          {product.status}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <Link
                          href={`/product/${product.slug}`}
                          target="_blank"
                          className="p-1.5 rounded-lg text-[var(--adm-text-muted)] hover:text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)]"
                          title="View Product"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                        <Link
                          href={`/admin/secure-panel-19x08/dashboard/products/${product.id}/edit`}
                          className="p-1.5 rounded-lg text-[var(--adm-text-muted)] hover:text-[var(--adm-gold-ink)] hover:bg-[var(--adm-hover-bg)]"
                          title="Edit Product"
                        >
                          <Edit className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeletingProduct(product)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                          title="Delete Product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Pagination Bar */}
        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3.5 border-t border-[var(--adm-border)] bg-[var(--adm-table-head)] text-xs">
            <span className="text-[var(--adm-text-muted)]">
              Showing page <strong className="text-[var(--adm-text)]">{meta.page}</strong> of{' '}
              <strong className="text-[var(--adm-text)]">{meta.totalPages}</strong> ({meta.total}{' '}
              products)
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage(Math.max(1, page - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-card-bg)] disabled:opacity-40 text-[var(--adm-text)] hover:border-[var(--adm-gold)] transition-colors"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPage(Math.min(meta.totalPages, page + 1))}
                disabled={page === meta.totalPages}
                className="p-1.5 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-card-bg)] disabled:opacity-40 text-[var(--adm-text)] hover:border-[var(--adm-gold)] transition-colors"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Archive Product Confirmation Modal */}
      {deletingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-[var(--adm-card-bg)] rounded-2xl p-6 sm:p-8 max-w-md w-full border border-[var(--adm-border)] shadow-2xl text-center">
            <div className="w-14 h-14 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-7 h-7" />
            </div>
            <h3 className="font-serif text-lg font-semibold text-[var(--adm-text)] mb-2">
              Archive Product?
            </h3>
            <p className="text-xs text-[var(--adm-text-muted)] mb-6 leading-relaxed">
              Are you sure you want to archive &ldquo;{deletingProduct.name}&rdquo;? It will be safely
              removed from the storefront and marked as archived.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                className="px-5 py-2.5 rounded-xl border border-[var(--adm-border)] text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)] text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors inline-flex items-center gap-2"
              >
                {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Yes, Archive Product
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
