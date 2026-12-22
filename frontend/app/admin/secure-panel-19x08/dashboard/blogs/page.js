'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  ExternalLink,
  BookOpen,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  FolderPlus,
  Sparkles,
  CheckCircle2,
  Clock,
  FileText,
  X,
} from 'lucide-react';
import {
  getAdminBlogs,
  getAdminBlogById,
  updateAdminBlogStatus,
  deleteAdminBlog,
  getAdminBlogCategories,
  createAdminBlogCategory,
  deleteAdminBlogCategory,
} from '@/services/blog.service';
import BlogPreviewModal from '@/components/blog/BlogPreviewModal';
import { toast } from 'sonner';

const STATUS_BADGES = {
  published: {
    label: 'Published',
    classes: 'bg-[var(--success-bg)] text-[var(--success-text)] border-[var(--success)]/30',
    icon: CheckCircle2,
  },
  draft: {
    label: 'Draft',
    classes: 'bg-[var(--surface-raised)] text-[var(--text-secondary)] border-[var(--border)]',
    icon: FileText,
  },
  scheduled: {
    label: 'Scheduled',
    classes: 'bg-[var(--warning-bg)] text-[var(--warning-text)] border-[var(--warning)]/30',
    icon: Clock,
  },
};

const MEDIA_LABELS = {
  image: { label: 'Image Only', icon: ImageIcon },
  video: { label: 'Video Only', icon: Film },
  both: { label: 'Image + Video', icon: Layers },
};

export default function AdminBlogsPage() {
  const [blogs, setBlogs] = useState([]);
  const [counts, setCounts] = useState({ all: 0, published: 0, draft: 0, scheduled: 0 });
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [categories, setCategories] = useState([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Preview Modal
  const [previewBlog, setPreviewBlog] = useState(null);
  const [previewLoadingId, setPreviewLoadingId] = useState(null);

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Category Manager Modal
  const [catDrawerOpen, setCatDrawerOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  const loadCategories = useCallback(async () => {
    try {
      const cats = await getAdminBlogCategories();
      setCategories(cats || []);
    } catch {
      // handled silently
    }
  }, []);

  const loadBlogs = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getAdminBlogs({
        page,
        limit: 15,
        search: search.trim(),
        status: statusFilter,
        categoryId: categoryFilter,
      });
      setBlogs(data.blogs || []);
      setCounts(data.counts || { all: 0, published: 0, draft: 0, scheduled: 0 });
      setMeta(data.meta || { total: 0, page: 1, limit: 15, totalPages: 1 });
    } catch (err) {
      toast.error(err?.message || 'Failed to load blogs');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, categoryFilter]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadBlogs();
    }, 220);
    return () => clearTimeout(timer);
  }, [loadBlogs]);

  const handlePreview = async (id) => {
    try {
      setPreviewLoadingId(id);
      const fullBlog = await getAdminBlogById(id);
      setPreviewBlog(fullBlog);
    } catch (err) {
      toast.error(err?.message || 'Could not load blog preview');
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const handleQuickStatusToggle = async (blog) => {
    const nextStatus = blog.status === 'published' ? 'draft' : 'published';
    try {
      await updateAdminBlogStatus(blog.id, {
        status: nextStatus,
        publishedAt: nextStatus === 'published' ? new Date().toISOString() : null,
      });
      toast.success(
        nextStatus === 'published' ? `"${blog.title}" is now published` : `"${blog.title}" moved to draft`
      );
      loadBlogs();
    } catch (err) {
      toast.error(err?.message || 'Failed to update status');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await deleteAdminBlog(deleteTarget.id);
      toast.success('Blog & Cloudinary assets deleted');
      setDeleteTarget(null);
      loadBlogs();
    } catch (err) {
      toast.error(err?.message || 'Failed to delete blog');
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      setSavingCat(true);
      await createAdminBlogCategory({
        name: newCatName.trim(),
        description: newCatDesc.trim() || undefined,
      });
      toast.success('Category added');
      setNewCatName('');
      setNewCatDesc('');
      loadCategories();
    } catch (err) {
      toast.error(err?.message || 'Could not create category');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (id) => {
    try {
      await deleteAdminBlogCategory(id);
      toast.success('Category removed');
      loadCategories();
    } catch (err) {
      toast.error(err?.message || 'Could not remove category');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-[var(--serif)] text-2xl sm:text-3xl font-semibold text-[var(--text-heading)] flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-[var(--gold-text)]" />
            Blog Management
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
            Publish couture fashion guides, bridal trends, and lookbooks powered by Cloudinary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCatDrawerOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider border border-[var(--border)] bg-[var(--surface)] text-[var(--text-heading)] hover:border-[var(--gold)] transition-colors"
          >
            <FolderPlus className="w-4 h-4 text-[var(--gold-text)]" />
            Categories ({categories.length})
          </button>

          <Link
            href="/blogs"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-heading)] transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View Public Blog
          </Link>

          <Link
            href="/admin/secure-panel-19x08/dashboard/blogs/new"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white shadow-md transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Blog
          </Link>
        </div>
      </div>

      {/* Category Manager Panel */}
      {catDrawerOpen && (
        <section className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-[var(--serif)] text-lg font-semibold text-[var(--text-heading)]">
              Manage Blog Categories
            </h2>
            <button
              type="button"
              onClick={() => setCatDrawerOpen(false)}
              className="text-[var(--text-muted)] hover:text-[var(--text-heading)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleCreateCategory} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New Category Name (e.g. Festive Wear)"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3.5 py-2 rounded-xl text-sm"
            />
            <input
              type="text"
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Short description (optional)"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3.5 py-2 rounded-xl text-sm"
            />
            <button
              type="submit"
              disabled={savingCat}
              className="px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-50"
            >
              {savingCat ? 'Adding...' : 'Add Category'}
            </button>
          </form>

          <div className="flex flex-wrap gap-2 pt-1">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] text-xs text-[var(--text-heading)]"
              >
                <span className="font-medium">{cat.name}</span>
                <span className="text-[var(--text-muted)]">({cat._count?.blogs || 0})</span>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat.id)}
                  className="text-[var(--danger-text)] hover:opacity-75"
                  title="Delete category"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Status Filter Tabs + Search & Category Filter */}
      <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: '', label: 'All Articles', count: counts.all },
            { key: 'published', label: 'Published', count: counts.published },
            { key: 'draft', label: 'Drafts', count: counts.draft },
            { key: 'scheduled', label: 'Scheduled', count: counts.scheduled },
          ].map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key || 'all'}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-heading)] border border-[var(--border)]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--surface)] text-[var(--text-muted)]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search blog articles by title or summary..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-2.5 rounded-xl text-sm"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3.5 py-2.5 rounded-xl text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Blog Articles Table */}
      <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
            <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
            <p className="text-xs uppercase tracking-widest">Loading Blog Articles...</p>
          </div>
        ) : blogs.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <BookOpen className="w-10 h-10 mx-auto text-[var(--gold-text)] opacity-60" />
            <h3 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
              No Blog Articles Found
            </h3>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              Start crafting fashion inspiration, styling guides, and lookbooks for Muskan Collection visitors.
            </p>
            <Link
              href="/admin/secure-panel-19x08/dashboard/blogs/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[var(--accent)] text-white"
            >
              <Plus className="w-4 h-4" />
              Write First Blog
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3.5 px-4 font-semibold">Article</th>
                  <th className="py-3.5 px-4 font-semibold">Category</th>
                  <th className="py-3.5 px-4 font-semibold">Media Mode</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold">Date</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-sm">
                {blogs.map((blog) => {
                  const statusMeta = STATUS_BADGES[blog.status] || STATUS_BADGES.draft;
                  const StatusIcon = statusMeta.icon;
                  const mediaMeta = MEDIA_LABELS[blog.mediaType] || MEDIA_LABELS.image;
                  const MediaIcon = mediaMeta.icon;
                  const thumb = blog.heroBannerUrl || blog.featuredMediaUrl;
                  const isVideoThumb =
                    !blog.heroBannerUrl &&
                    (blog.mediaType === 'video' || /\.(mp4|webm)(\?|$)/i.test(thumb || ''));

                  return (
                    <tr key={blog.id} className="hover:bg-[var(--surface-raised)]/50 transition-colors">
                      <td className="py-3.5 px-4 max-w-sm">
                        <div className="flex items-center gap-3">
                          <div className="w-16 h-12 rounded-lg overflow-hidden bg-[var(--surface-raised)] border border-[var(--border)] shrink-0">
                            {thumb ? (
                              isVideoThumb ? (
                                <video src={thumb} className="w-full h-full object-cover bg-black" muted />
                              ) : (
                                <img src={thumb} alt={blog.title} className="w-full h-full object-cover" />
                              )
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--text-muted)]">
                                <BookOpen className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Link
                                href={`/admin/secure-panel-19x08/dashboard/blogs/${blog.id}/edit`}
                                className="font-semibold text-[var(--text-heading)] hover:text-[var(--gold-text)] truncate block"
                              >
                                {blog.title}
                              </Link>
                              {blog.isFeatured && (
                                <Sparkles className="w-3.5 h-3.5 text-[var(--gold-text)] shrink-0" title="Featured" />
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                              /{blog.slug} · By {blog.authorName}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        {blog.category?.name || 'Uncategorized'}
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-secondary)]">
                          <MediaIcon className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                          {mediaMeta.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${statusMeta.classes}`}
                        >
                          <StatusIcon className="w-3 h-3" />
                          {statusMeta.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {blog.publishedAt
                          ? new Date(blog.publishedAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : new Date(blog.updatedAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePreview(blog.id)}
                            disabled={previewLoadingId === blog.id}
                            className="p-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-heading)] hover:border-[var(--gold)] transition-colors"
                            title="Preview Blog"
                          >
                            {previewLoadingId === blog.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleQuickStatusToggle(blog)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--text-heading)] hover:border-[var(--gold)] transition-colors"
                          >
                            {blog.status === 'published' ? 'Unpublish' : 'Publish'}
                          </button>

                          {blog.status === 'published' && (
                            <Link
                              href={`/blogs/${blog.slug}`}
                              target="_blank"
                              className="p-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--gold-text)]"
                              title="Open Live Article"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          )}

                          <Link
                            href={`/admin/secure-panel-19x08/dashboard/blogs/${blog.id}/edit`}
                            className="p-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-heading)] hover:border-[var(--gold)] transition-colors"
                            title="Edit Blog"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget(blog)}
                            className="p-2 rounded-lg bg-[var(--danger-bg)] text-[var(--danger-text)] hover:opacity-80 transition-opacity"
                            title="Delete Blog"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--text-muted)]">
            <span>
              Page {meta.page} of {meta.totalPages} ({meta.total} articles)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4 shadow-2xl">
            <h3 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
              Delete Blog Article?
            </h3>
            <p className="text-sm text-[var(--text-secondary)]">
              This will permanently remove <strong>{deleteTarget.title}</strong> and clean up its
              Cloudinary images/videos.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border)] text-[var(--text-heading)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--danger)] text-white disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete Forever
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      <BlogPreviewModal
        isOpen={Boolean(previewBlog)}
        onClose={() => setPreviewBlog(null)}
        categoryName={previewBlog?.category?.name}
        blog={previewBlog}
      />
    </div>
  );
}
