'use client';

import { useEffect, useState } from 'react';
import {
  Upload,
  Image as ImageIcon,
  Film,
  Trash2,
  Edit3,
  ArrowUp,
  ArrowDown,
  Loader2,
  X,
  Star,
  FolderOpen,
} from 'lucide-react';
import AboutAdminHeader from '@/components/admin/AboutAdminHeader';
import AboutMediaPickerField from '@/components/admin/AboutMediaPickerField';
import {
  getAdminAboutMedia,
  getAdminAboutSections,
  getAdminMediaLibraryChoices,
  createAdminAboutMedia,
  updateAdminAboutMedia,
  deleteAdminAboutMedia,
  reorderAdminAboutMedia,
  uploadAboutMedia,
} from '@/services/about.service';
import { toast } from 'sonner';

const CATEGORIES = [
  { id: 'gallery', label: 'Brand Gallery' },
  { id: 'behind_the_scenes', label: 'Behind the Scenes' },
  { id: 'craftsmanship', label: 'Craftsmanship' },
  { id: 'founder', label: 'Founder & Atelier' },
  { id: 'journey', label: 'Journey' },
];

export default function AdminAboutGalleryPage() {
  const [media, setMedia] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState('');
  const [filterType, setFilterType] = useState('');

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadCategory, setUploadCategory] = useState('gallery');
  const [uploadSectionId, setUploadSectionId] = useState('');

  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryItems, setLibraryItems] = useState([]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [mediaList, secList] = await Promise.all([
        getAdminAboutMedia({ category: filterCategory, mediaType: filterType }),
        getAdminAboutSections(),
      ]);
      setMedia(mediaList || []);
      setSections(secList || []);
    } catch (err) {
      toast.error(err?.message || 'Failed to load gallery');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filterCategory, filterType]);

  const handleBatchUpload = async (filesList) => {
    const files = Array.from(filesList || []);
    if (files.length === 0) return;

    setUploading(true);
    setUploadProgress(0);
    let created = 0;

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const uploaded = await uploadAboutMedia(file, {
          folder: 'muskancollection/about',
          onProgress: (p) => {
            setUploadProgress(Math.round(((i + p / 100) / files.length) * 100));
          },
        });

        await createAdminAboutMedia({
          sectionId: uploadSectionId ? Number(uploadSectionId) : null,
          category: uploadCategory,
          mediaType: uploaded.mediaType,
          mediaUrl: uploaded.url,
          cloudinaryPublicId: uploaded.publicId || null,
          title: file.name.replace(/\.[^/.]+$/, ''),
          altText: file.name.replace(/\.[^/.]+$/, ''),
        });
        created += 1;
      }

      if (created > 0) {
        toast.success(`${created} media file(s) uploaded to About Us Gallery`);
        loadData();
      }
    } catch (err) {
      toast.error(err?.message || 'Upload error');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setEditForm({
      mediaUrl: item.mediaUrl || '',
      cloudinaryPublicId: item.cloudinaryPublicId || '',
      thumbnailUrl: item.thumbnailUrl || '',
      category: item.category || 'gallery',
      sectionId: item.sectionId ? String(item.sectionId) : '',
      title: item.title || '',
      caption: item.caption || '',
      altText: item.altText || '',
      isFeatured: Boolean(item.isFeatured),
      mediaType: item.mediaType,
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingItem || !editForm) return;
    try {
      setSavingEdit(true);
      await updateAdminAboutMedia(editingItem.id, {
        ...editForm,
        sectionId: editForm.sectionId ? Number(editForm.sectionId) : null,
        thumbnailUrl: editForm.thumbnailUrl.trim() || null,
        cloudinaryPublicId: editForm.cloudinaryPublicId || null,
      });
      toast.success('Gallery item updated');
      setEditingItem(null);
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Update failed');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteAdminAboutMedia(id);
      toast.success('Media deleted cleanly');
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Delete failed');
    }
  };

  const handleMove = async (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= media.length) return;
    const copy = [...media];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setMedia(copy);
    try {
      await reorderAdminAboutMedia(copy.map((m) => m.id));
      toast.success('Gallery order saved');
    } catch {
      loadData();
    }
  };

  const handleImportFromLibrary = async (libItem) => {
    try {
      await createAdminAboutMedia({
        sectionId: uploadSectionId ? Number(uploadSectionId) : null,
        category: uploadCategory,
        mediaType: libItem.type === 'VIDEO' ? 'video' : 'image',
        mediaUrl: libItem.url,
        cloudinaryPublicId: libItem.publicId || null,
        title: 'Boutique Library Media',
      });
      toast.success('Added from media library');
      setLibraryOpen(false);
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Could not add item');
    }
  };

  return (
    <div className="space-y-6">
      <AboutAdminHeader
        title="Image & Video Gallery Manager"
        subtitle="Upload JPG, JPEG, PNG, WebP images and MP4, WebM videos to Cloudinary with captions, alt text, thumbnails, and custom ordering."
      />

      {/* Upload Toolbar */}
      <section className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-[var(--text-secondary)] mb-1">
              Target Category
            </label>
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value)}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-xs"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-[var(--text-secondary)] mb-1">
              Attach to Section (Optional)
            </label>
            <select
              value={uploadSectionId}
              onChange={(e) => setUploadSectionId(e.target.value)}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-xs"
            >
              <option value="">General Gallery</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sectionName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <label className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold cursor-pointer hover:opacity-90">
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Uploading {uploadProgress}%
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Upload Images / Videos
                </>
              )}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                className="hidden"
                disabled={uploading}
                onChange={(e) => handleBatchUpload(e.target.files)}
              />
            </label>

            <button
              type="button"
              onClick={async () => {
                setLibraryOpen(true);
                const lib = await getAdminMediaLibraryChoices();
                setLibraryItems(lib || []);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold"
            >
              <FolderOpen className="w-4 h-4 text-[var(--gold-text)]" />
              Library
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-1.5 rounded-lg text-xs"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-1.5 rounded-lg text-xs"
          >
            <option value="">Images &amp; Videos</option>
            <option value="image">Images Only</option>
            <option value="video">Videos Only</option>
          </select>
        </div>
      </section>

      {/* Media Grid */}
      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {media.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-2xl overflow-hidden bg-[var(--surface)] border border-[var(--border)] flex flex-col justify-between"
            >
              <div>
                <div className="relative aspect-[4/3] bg-black/15">
                  {item.mediaType === 'video' ? (
                    <video
                      src={item.mediaUrl}
                      poster={item.thumbnailUrl || undefined}
                      controls
                      className="w-full h-full object-cover bg-black"
                    />
                  ) : (
                    <img
                      src={item.mediaUrl}
                      alt={item.altText || item.title || ''}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 text-[10px] uppercase font-semibold text-white">
                    {item.mediaType === 'video' ? (
                      <Film className="w-3 h-3 text-[#E6C766]" />
                    ) : (
                      <ImageIcon className="w-3 h-3 text-[#E6C766]" />
                    )}
                    {item.mediaType}
                  </span>
                  {item.isFeatured && (
                    <span className="absolute top-2.5 right-2.5 p-1 rounded-full bg-[#D4AF37] text-black">
                      <Star className="w-3 h-3 fill-current" />
                    </span>
                  )}
                </div>

                <div className="p-4 space-y-1">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--gold-text)] font-semibold">
                    <span>{item.category}</span>
                    {item.section?.sectionName && (
                      <span className="text-[var(--text-muted)] truncate max-w-[140px]">
                        {item.section.sectionName}
                      </span>
                    )}
                  </div>
                  <h3 className="font-[var(--serif)] text-base font-semibold text-[var(--text-heading)] truncate">
                    {item.title || 'Untitled Asset'}
                  </h3>
                  {item.caption && (
                    <p className="text-xs text-[var(--text-muted)] line-clamp-2">{item.caption}</p>
                  )}
                </div>
              </div>

              <div className="px-4 py-3 border-t border-[var(--border)] flex items-center justify-between">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => handleMove(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-lg border border-[var(--border)] disabled:opacity-35"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, 1)}
                    disabled={idx === media.length - 1}
                    className="p-1.5 rounded-lg border border-[var(--border)] disabled:opacity-35"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="p-2 rounded-lg border border-[var(--border)]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="p-2 rounded-lg bg-[var(--danger-bg)] text-[var(--danger-text)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Media Modal */}
      {editingItem && editForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
                Edit Media Item
              </h2>
              <button type="button" onClick={() => setEditingItem(null)}>
                <X className="w-5 h-5 text-[var(--text-muted)]" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <AboutMediaPickerField
                label="Replace Media File or URL"
                value={editForm.mediaUrl}
                onChange={(url) => setEditForm({ ...editForm, mediaUrl: url })}
                onCloudinaryMeta={(m) =>
                  setEditForm((prev) => ({
                    ...prev,
                    mediaUrl: m.url,
                    cloudinaryPublicId: m.publicId || '',
                    mediaType: m.mediaType || prev.mediaType,
                  }))
                }
                acceptType="both"
              />

              {editForm.mediaType === 'video' && (
                <AboutMediaPickerField
                  label="Video Thumbnail Preview Image"
                  value={editForm.thumbnailUrl}
                  onChange={(url) => setEditForm({ ...editForm, thumbnailUrl: url })}
                  acceptType="image"
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Category
                  </label>
                  <select
                    value={editForm.category}
                    onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Linked Section
                  </label>
                  <select
                    value={editForm.sectionId}
                    onChange={(e) => setEditForm({ ...editForm, sectionId: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-xs"
                  >
                    <option value="">General Gallery</option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.sectionName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Caption
                </label>
                <textarea
                  rows={2}
                  value={editForm.caption}
                  onChange={(e) => setEditForm({ ...editForm, caption: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  SEO Image Alt Text
                </label>
                <input
                  type="text"
                  value={editForm.altText}
                  onChange={(e) => setEditForm({ ...editForm, altText: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={editForm.isFeatured}
                  onChange={(e) => setEditForm({ ...editForm, isFeatured: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
                Mark as Featured Media
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl text-xs border border-[var(--border)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Existing Boutique Library Modal */}
      {libraryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-2xl max-h-[80vh] flex flex-col rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
              <h3 className="font-[var(--serif)] text-lg font-semibold">
                Import From Existing Media Library
              </h3>
              <button type="button" onClick={() => setLibraryOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3">
              {libraryItems.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => handleImportFromLibrary(it)}
                  className="group relative aspect-square rounded-xl overflow-hidden border border-[var(--border)] hover:border-[var(--gold)]"
                >
                  {it.type === 'VIDEO' ? (
                    <video src={it.url} className="w-full h-full object-cover bg-black" muted />
                  ) : (
                    <img src={it.url} alt="" className="w-full h-full object-cover" />
                  )}
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-white uppercase">
                    {it.type}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
