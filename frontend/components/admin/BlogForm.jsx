'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Eye,
  Save,
  Send,
  CalendarClock,
  Upload,
  Image as ImageIcon,
  Film,
  Layers,
  Trash2,
  ArrowUp,
  ArrowDown,
  Plus,
  Loader2,
  Sparkles,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import BlogRichTextEditor from './BlogRichTextEditor';
import BlogPreviewModal from '@/components/blog/BlogPreviewModal';
import {
  slugifyBlogTitle,
  uploadBlogMedia,
  createAdminBlog,
  updateAdminBlog,
  getAdminBlogCategories,
  createAdminBlogCategory,
} from '@/services/blog.service';
import { toast } from 'sonner';

function formatDatetimeLocal(isoValue) {
  if (!isoValue) return '';
  const d = new Date(isoValue);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export default function BlogForm({ initialBlog = null, isEdit = false }) {
  const router = useRouter();
  const editorRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [creatingCat, setCreatingCat] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Form Fields
  const [title, setTitle] = useState(initialBlog?.title || '');
  const [slug, setSlug] = useState(initialBlog?.slug || '');
  const [slugEditedManually, setSlugEditedManually] = useState(Boolean(initialBlog?.slug));
  const [shortDescription, setShortDescription] = useState(initialBlog?.shortDescription || '');
  const [content, setContent] = useState(initialBlog?.content || '<p></p>');
  const [authorName, setAuthorName] = useState(initialBlog?.authorName || 'Muskan Collection Editorial');
  const [categoryId, setCategoryId] = useState(initialBlog?.categoryId || '');
  const [tagsInput, setTagsInput] = useState(
    Array.isArray(initialBlog?.tags)
      ? initialBlog.tags.map((t) => t.name || t).join(', ')
      : ''
  );
  const [heroBannerUrl, setHeroBannerUrl] = useState(initialBlog?.heroBannerUrl || '');
  const [heroBannerPublicId, setHeroBannerPublicId] = useState(initialBlog?.heroBannerPublicId || '');
  const [mediaType, setMediaType] = useState(initialBlog?.mediaType || 'image');
  const [featuredMediaUrl, setFeaturedMediaUrl] = useState(initialBlog?.featuredMediaUrl || '');
  const [mediaItems, setMediaItems] = useState(initialBlog?.mediaItems || []);

  // SEO
  const [metaTitle, setMetaTitle] = useState(initialBlog?.metaTitle || '');
  const [metaDescription, setMetaDescription] = useState(initialBlog?.metaDescription || '');

  // Publishing
  const [status, setStatus] = useState(initialBlog?.status || 'draft');
  const [publishedAt, setPublishedAt] = useState(
    initialBlog?.status === 'scheduled' ? formatDatetimeLocal(initialBlog?.publishedAt) : ''
  );
  const [isFeatured, setIsFeatured] = useState(Boolean(initialBlog?.isFeatured));

  // UI states
  const [heroUploadProgress, setHeroUploadProgress] = useState(0);
  const [heroUploading, setHeroUploading] = useState(false);
  const [batchUploadProgress, setBatchUploadProgress] = useState(0);
  const [batchUploading, setBatchUploading] = useState(false);
  const [thumbUploadingIdx, setThumbUploadingIdx] = useState(null);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    getAdminBlogCategories()
      .then((cats) => {
        setCategories(cats || []);
        if (!categoryId && cats?.length > 0 && !initialBlog?.categoryId) {
          setCategoryId(cats[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const handleTitleChange = (val) => {
    setTitle(val);
    if (!slugEditedManually) {
      setSlug(slugifyBlogTitle(val));
    }
  };

  const handleHeroUpload = async (file) => {
    if (!file) return;
    try {
      setHeroUploading(true);
      setHeroUploadProgress(5);
      const uploaded = await uploadBlogMedia(file, {
        folder: 'muskancollection/blogs',
        onProgress: setHeroUploadProgress,
      });
      if (uploaded.mediaType !== 'image') {
        toast.error('Hero banner must be an image (JPG, PNG, or WebP).');
        return;
      }
      setHeroBannerUrl(uploaded.url);
      setHeroBannerPublicId(uploaded.publicId || '');
      toast.success('Hero banner uploaded');
    } catch (err) {
      toast.error(err?.message || 'Hero banner upload failed');
    } finally {
      setHeroUploading(false);
    }
  };

  const handleUploadAttachments = async (filesList, forcedType = null) => {
    const files = Array.from(filesList || []);
    if (files.length === 0) return;

    setBatchUploading(true);
    setBatchUploadProgress(0);

    try {
      const added = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const uploaded = await uploadBlogMedia(file, {
          folder: 'muskancollection/blogs',
          onProgress: (p) => {
            const overall = Math.round(((i + p / 100) / files.length) * 100);
            setBatchUploadProgress(overall);
          },
        });

        if (forcedType && uploaded.mediaType !== forcedType) {
          toast.error(`Skipped "${file.name}" — expected ${forcedType} file.`);
          continue;
        }
        if (mediaType === 'image' && uploaded.mediaType === 'video') {
          toast.error(`Skipped "${file.name}" — Media Option is set to Image Only.`);
          continue;
        }
        if (mediaType === 'video' && uploaded.mediaType === 'image') {
          toast.error(`Skipped "${file.name}" — Media Option is set to Video Only.`);
          continue;
        }

        added.push({
          mediaType: uploaded.mediaType,
          cloudinaryUrl: uploaded.url,
          cloudinaryPublicId: uploaded.publicId || '',
          thumbnailUrl: '',
          caption: '',
          altText: title || file.name.replace(/\.[^/.]+$/, ''),
          displayOrder: mediaItems.length + added.length,
        });
      }

      if (added.length > 0) {
        setMediaItems((prev) => [...prev, ...added]);
        if (!featuredMediaUrl) {
          setFeaturedMediaUrl(added[0].cloudinaryUrl);
        }
        toast.success(`${added.length} media file(s) uploaded to Cloudinary`);
      }
    } catch (err) {
      toast.error(err?.message || 'Media upload failed');
    } finally {
      setBatchUploading(false);
      setBatchUploadProgress(0);
    }
  };

  const handleVideoThumbUpload = async (idx, file) => {
    if (!file) return;
    try {
      setThumbUploadingIdx(idx);
      const uploaded = await uploadBlogMedia(file, { folder: 'muskancollection/blogs' });
      if (uploaded.mediaType !== 'image') {
        toast.error('Video thumbnail must be an image file.');
        return;
      }
      setMediaItems((prev) =>
        prev.map((item, i) => (i === idx ? { ...item, thumbnailUrl: uploaded.url } : item))
      );
      toast.success('Video cover thumbnail updated');
    } catch (err) {
      toast.error(err?.message || 'Thumbnail upload failed');
    } finally {
      setThumbUploadingIdx(null);
    }
  };

  const moveMediaItem = (idx, direction) => {
    setMediaItems((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy.map((m, order) => ({ ...m, displayOrder: order }));
    });
  };

  const removeMediaItem = (idx) => {
    setMediaItems((prev) => {
      const removed = prev[idx];
      const next = prev.filter((_, i) => i !== idx).map((m, i) => ({ ...m, displayOrder: i }));
      if (removed?.cloudinaryUrl === featuredMediaUrl) {
        setFeaturedMediaUrl(next[0]?.cloudinaryUrl || '');
      }
      return next;
    });
  };

  const handleQuickCreateCategory = async () => {
    const clean = newCategoryName.trim();
    if (!clean) return;
    try {
      setCreatingCat(true);
      const cat = await createAdminBlogCategory({ name: clean });
      setCategories((prev) => [...prev, cat]);
      setCategoryId(cat.id);
      setNewCategoryName('');
      toast.success(`Category "${cat.name}" created`);
    } catch (err) {
      toast.error(err?.message || 'Failed to add category');
    } finally {
      setCreatingCat(false);
    }
  };

  const buildPayload = (overrideStatus = null) => {
    const finalStatus = overrideStatus || status;
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      title: title.trim(),
      slug: (slug || slugifyBlogTitle(title)).trim(),
      shortDescription: shortDescription.trim(),
      content,
      authorName: authorName.trim(),
      categoryId: categoryId || null,
      mediaType,
      heroBannerUrl: heroBannerUrl || null,
      heroBannerPublicId: heroBannerPublicId || null,
      featuredMediaUrl: featuredMediaUrl || heroBannerUrl || mediaItems[0]?.cloudinaryUrl || null,
      metaTitle: (metaTitle || title).trim() || null,
      metaDescription: (metaDescription || shortDescription).trim() || null,
      status: finalStatus,
      isFeatured,
      tags,
      mediaItems: mediaItems.map((m, idx) => ({
        mediaType: m.mediaType,
        cloudinaryUrl: m.cloudinaryUrl,
        cloudinaryPublicId: m.cloudinaryPublicId || null,
        thumbnailUrl: m.thumbnailUrl || null,
        caption: m.caption || null,
        altText: m.altText || null,
        displayOrder: idx,
      })),
    };

    if (finalStatus === 'scheduled') {
      if (!publishedAt) {
        throw new Error('Please choose a future publish date & time for a scheduled blog.');
      }
      payload.publishedAt = new Date(publishedAt).toISOString();
    } else if (finalStatus === 'published') {
      payload.publishedAt = initialBlog?.publishedAt || new Date().toISOString();
    } else {
      payload.publishedAt = null;
    }

    return payload;
  };

  const handleSubmit = async (e, overrideStatus = null) => {
    if (e) e.preventDefault();
    if (!title.trim()) {
      toast.error('Blog title is required.');
      return;
    }
    if (!shortDescription.trim()) {
      toast.error('Short description is required.');
      return;
    }
    const stripped = content.replace(/<[^>]*>/g, '').trim();
    const hasEmbeddedMedia = /<(img|video)\b/i.test(content);
    if (!stripped && !hasEmbeddedMedia) {
      toast.error('Please write article content or embed media.');
      return;
    }

    let payload;
    try {
      payload = buildPayload(overrideStatus);
    } catch (err) {
      toast.error(err.message);
      return;
    }

    try {
      setSaving(true);
      if (isEdit && initialBlog?.id) {
        await updateAdminBlog(initialBlog.id, payload);
        toast.success('Blog article updated');
      } else {
        await createAdminBlog(payload);
        toast.success(
          payload.status === 'published'
            ? 'Blog published live!'
            : payload.status === 'scheduled'
              ? 'Blog scheduled!'
              : 'Blog saved as draft'
        );
      }
      router.push('/admin/secure-panel-19x08/dashboard/blogs');
      router.refresh();
    } catch (err) {
      toast.error(err?.message || 'Failed to save blog');
    } finally {
      setSaving(false);
    }
  };

  const selectedCategoryName =
    categories.find((c) => c.id === categoryId)?.name || 'Muskan Collection Journal';

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm text-[var(--text-heading)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--gold)] transition-colors';

  const mediaOptions = [
    {
      id: 'image',
      label: 'Image Only',
      desc: 'Single or multiple JPG / PNG / WebP lookbook photos.',
      icon: ImageIcon,
    },
    {
      id: 'video',
      label: 'Video Only',
      desc: 'MP4 / WebM runway or styling clips with cover thumbnail.',
      icon: Film,
    },
    {
      id: 'both',
      label: 'Both Image & Video',
      desc: 'Mix photos & video clips seamlessly between paragraphs.',
      icon: Layers,
    },
  ];

  const featuredGalleryMedia = mediaItems.find((m) => m.cloudinaryUrl === featuredMediaUrl);

  return (
    <form onSubmit={(e) => handleSubmit(e, null)} className="space-y-8 pb-16">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/secure-panel-19x08/dashboard/blogs"
            className="p-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-heading)] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-[var(--serif)] text-2xl sm:text-3xl font-semibold text-[var(--text-heading)]">
              {isEdit ? 'Edit Blog Article' : 'Create New Blog Article'}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Craft editorial fashion stories, style guides, and lookbooks with Cloudinary media.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider border border-[var(--border)] bg-[var(--surface)] text-[var(--text-heading)] hover:border-[var(--gold)] transition-colors"
          >
            <Eye className="w-4 h-4 text-[var(--gold-text)]" />
            Preview Blog
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(null, 'draft')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-heading)] hover:bg-[var(--surface-hover)] transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            Save Draft
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white shadow-md transition-colors disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {status === 'scheduled'
              ? 'Schedule Blog'
              : status === 'draft'
                ? 'Save Changes'
                : 'Publish Live'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Main Content Column (8 cols) */}
        <div className="xl:col-span-8 space-y-6">
          {/* Hero Banner */}
          <section className="p-5 sm:p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
                  Hero Banner
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Recommended widescreen editorial cover (JPG, PNG, or WebP, max 10MB).
                </p>
              </div>
              {heroBannerUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setHeroBannerUrl('');
                    setHeroBannerPublicId('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-[var(--danger-text)] bg-[var(--danger-bg)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>

            {heroBannerUrl ? (
              <div className="relative rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-raised)]">
                <img
                  src={heroBannerUrl}
                  alt={title || 'Hero banner preview'}
                  className="w-full h-56 sm:h-72 object-cover"
                />
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center py-10 px-4 rounded-xl border-2 border-dashed border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--gold)] cursor-pointer transition-colors text-center">
                {heroUploading ? (
                  <>
                    <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)] mb-2" />
                    <p className="text-sm font-medium text-[var(--text-heading)]">
                      Uploading Hero Banner... {heroUploadProgress}%
                    </p>
                  </>
                ) : (
                  <>
                    <Upload className="w-7 h-7 text-[var(--gold-text)] mb-2" />
                    <p className="text-sm font-medium text-[var(--text-heading)]">
                      Click to Upload Hero Banner Image
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Supports JPG, JPEG, PNG, WebP via Cloudinary
                    </p>
                  </>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={heroUploading}
                  onChange={(e) => handleHeroUpload(e.target.files?.[0])}
                />
              </label>
            )}
          </section>

          {/* Basic Information */}
          <section className="p-5 sm:p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4">
            <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
              Basic Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                  Blog Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g. Top 7 Bridal Lehenga Silhouettes for Royal Winter Weddings"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Blog Slug (URL) *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setSlugEditedManually(false);
                      setSlug(slugifyBlogTitle(title));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--gold-text)] hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Auto-generate from Title
                  </button>
                </div>
                <div className="flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] overflow-hidden">
                  <span className="px-3 text-xs text-[var(--text-muted)] border-r border-[var(--border)]">
                    /blogs/
                  </span>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => {
                      setSlugEditedManually(true);
                      setSlug(slugifyBlogTitle(e.target.value));
                    }}
                    placeholder="bridal-lehenga-silhouettes"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] rounded-xl w-full px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                  Short Description *
                </label>
                <textarea
                  rows={3}
                  required
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="A concise editorial summary displayed on blog cards and featured spotlights..."
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* Media Upload Option Selector + Cloudinary Gallery Manager */}
          <section className="p-5 sm:p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-5">
            <div>
              <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
                Blog Media Options &amp; Cloudinary Assets
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Choose Image Only, Video Only, or Both Image &amp; Video. Upload files and insert them anywhere inside the article.
              </p>
            </div>

            {/* 3 Media Options */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {mediaOptions.map((opt) => {
                const Icon = opt.icon;
                const active = mediaType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMediaType(opt.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-[var(--gold)] bg-[var(--gold)]/10 ring-1 ring-[var(--gold)]'
                        : 'border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--gold)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <Icon className={`w-4 h-4 ${active ? 'text-[var(--gold-text)]' : 'text-[var(--text-secondary)]'}`} />
                      {active && <CheckCircle2 className="w-4 h-4 text-[var(--gold-text)]" />}
                    </div>
                    <div className="text-sm font-semibold text-[var(--text-heading)]">{opt.label}</div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">{opt.desc}</p>
                  </button>
                );
              })}
            </div>

            {/* Upload Trigger Zone */}
            <div className="flex flex-wrap items-center gap-3">
              {(mediaType === 'image' || mediaType === 'both') && (
                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] hover:border-[var(--gold)] text-xs font-medium text-[var(--text-heading)] cursor-pointer transition-colors">
                  <ImageIcon className="w-4 h-4 text-[var(--gold-text)]" />
                  Upload Images (JPG/PNG/WebP)
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={batchUploading}
                    onChange={(e) => handleUploadAttachments(e.target.files, 'image')}
                  />
                </label>
              )}

              {(mediaType === 'video' || mediaType === 'both') && (
                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] hover:border-[var(--gold)] text-xs font-medium text-[var(--text-heading)] cursor-pointer transition-colors">
                  <Film className="w-4 h-4 text-[var(--accent)]" />
                  Upload Videos (MP4/WebM)
                  <input
                    type="file"
                    multiple
                    accept="video/mp4,video/webm"
                    className="hidden"
                    disabled={batchUploading}
                    onChange={(e) => handleUploadAttachments(e.target.files, 'video')}
                  />
                </label>
              )}

              {batchUploading && (
                <div className="flex items-center gap-2 text-xs text-[var(--gold-text)] font-medium">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Uploading to Cloudinary... {batchUploadProgress}%
                </div>
              )}
            </div>

            {/* Uploaded Media List */}
            {mediaItems.length > 0 && (
              <div className="space-y-3 pt-2">
                {mediaItems.map((item, idx) => {
                  const isCover = featuredMediaUrl === item.cloudinaryUrl;
                  return (
                    <div
                      key={item.cloudinaryUrl + idx}
                      className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] flex flex-col sm:flex-row gap-4"
                    >
                      <div className="w-full sm:w-36 h-28 rounded-lg overflow-hidden bg-black/10 shrink-0 relative border border-[var(--border)]">
                        {item.mediaType === 'video' ? (
                          <video
                            src={item.cloudinaryUrl}
                            poster={item.thumbnailUrl || undefined}
                            controls
                            className="w-full h-full object-cover bg-black"
                          />
                        ) : (
                          <img
                            src={item.cloudinaryUrl}
                            alt={item.altText || 'Uploaded blog media'}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] uppercase font-semibold text-white">
                          {item.mediaType}
                        </span>
                      </div>

                      <div className="flex-1 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={item.caption || ''}
                            onChange={(e) =>
                              setMediaItems((prev) =>
                                prev.map((m, i) => (i === idx ? { ...m, caption: e.target.value } : m))
                              )
                            }
                            placeholder="Caption (shown below media)"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-1.5 text-xs rounded-lg"
                          />
                          {item.mediaType === 'image' ? (
                            <input
                              type="text"
                              value={item.altText || ''}
                              onChange={(e) =>
                                setMediaItems((prev) =>
                                  prev.map((m, i) => (i === idx ? { ...m, altText: e.target.value } : m))
                                )
                              }
                              placeholder="SEO Image Alt Text"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-1.5 text-xs rounded-lg"
                            />
                          ) : (
                            <label className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs cursor-pointer hover:border-[var(--gold)]">
                              {thumbUploadingIdx === idx ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                              )}
                              {item.thumbnailUrl ? 'Change Thumbnail' : 'Upload Video Thumbnail'}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                onChange={(e) => handleVideoThumbUpload(idx, e.target.files?.[0])}
                              />
                            </label>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => editorRef.current?.insertMediaItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--accent)] text-white hover:opacity-90"
                          >
                            <Plus className="w-3 h-3" />
                            Insert in Article
                          </button>

                          <button
                            type="button"
                            onClick={() => setFeaturedMediaUrl(item.cloudinaryUrl)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                              isCover
                                ? 'bg-[var(--gold)]/20 border-[var(--gold)] text-[var(--gold-text)]'
                                : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {isCover ? '★ Card Cover Media' : 'Set as Card Cover'}
                          </button>

                          <button
                            type="button"
                            onClick={() => moveMediaItem(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] disabled:opacity-40"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveMediaItem(idx, 1)}
                            disabled={idx === mediaItems.length - 1}
                            className="p-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] disabled:opacity-40"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeMediaItem(idx)}
                            className="ml-auto p-1.5 rounded-lg text-[var(--danger-text)] bg-[var(--danger-bg)] hover:opacity-80"
                            title="Remove asset"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Rich Text Article Editor */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
                  Full Blog Content *
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Compose rich editorial copy and place images/videos between paragraphs.
                </p>
              </div>
            </div>

            <BlogRichTextEditor
              ref={editorRef}
              value={content}
              onChange={setContent}
              mediaOption={mediaType}
              onMediaAssetAdded={(asset) => {
                setMediaItems((prev) => {
                  const next = [
                    ...prev,
                    {
                      ...asset,
                      displayOrder: prev.length,
                    },
                  ];
                  return next;
                });
                if (!featuredMediaUrl) {
                  setFeaturedMediaUrl(asset.cloudinaryUrl);
                }
              }}
            />
          </section>
        </div>

        {/* Right Sidebar Column (4 cols) */}
        <div className="xl:col-span-4 space-y-6">
          {/* Publishing Card */}
          <section className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4">
            <h3 className="font-[var(--serif)] text-lg font-semibold text-[var(--text-heading)] flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[var(--gold-text)]" />
              Publishing &amp; Visibility
            </h3>

            <div className="space-y-2">
              {[
                { id: 'draft', label: 'Save as Draft', desc: 'Visible only inside Admin Dashboard.' },
                { id: 'published', label: 'Publish Immediately', desc: 'Live on /blogs & XML sitemap.' },
                { id: 'scheduled', label: 'Schedule Publishing', desc: 'Auto-publishes at chosen date & time.' },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    status === opt.id
                      ? 'border-[var(--gold)] bg-[var(--gold)]/10'
                      : 'border-[var(--border)] bg-[var(--surface-raised)]'
                  }`}
                >
                  <input
                    type="radio"
                    name="blogStatus"
                    value={opt.id}
                    checked={status === opt.id}
                    onChange={() => setStatus(opt.id)}
                    className="mt-0.5 accent-[var(--accent)]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-heading)]">{opt.label}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            {status === 'scheduled' && (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                  Publish Date &amp; Time *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={publishedAt}
                  onChange={(e) => setPublishedAt(e.target.value)}
                  className={inputClass}
                />
              </div>
            )}

            <label className="flex items-center justify-between p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-[var(--text-heading)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                  Feature Spotlight Blog
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Pin this article to the top hero card on /blogs
                </div>
              </div>
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
          </section>

          {/* Organization: Author, Category & Tags */}
          <section className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4">
            <h3 className="font-[var(--serif)] text-lg font-semibold text-[var(--text-heading)]">
              Editorial Details
            </h3>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Author Name *
              </label>
              <input
                type="text"
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="e.g. Muskan Sethiya"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Blog Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={inputClass}
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2 mt-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Quick add new category..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] flex-1 px-3 py-1.5 rounded-lg text-xs"
                />
                <button
                  type="button"
                  disabled={creatingCat || !newCategoryName.trim()}
                  onClick={handleQuickCreateCategory}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--surface-raised)] border border-[var(--border)] hover:border-[var(--gold)] disabled:opacity-50"
                >
                  {creatingCat ? '...' : 'Add'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Tags / Keywords (Comma-Separated)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Bridal Couture, Saree Draping, Winter Wedding"
                className={inputClass}
              />
              {tagsInput && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {tagsInput
                    .split(',')
                    .map((t) => t.trim())
                    .filter(Boolean)
                    .map((tag, i) => (
                      <span
                        key={tag + i}
                        className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-secondary)]"
                      >
                        #{tag}
                      </span>
                    ))}
                </div>
              )}
            </div>
          </section>

          {/* SEO Settings */}
          <section className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4">
            <h3 className="font-[var(--serif)] text-lg font-semibold text-[var(--text-heading)]">
              SEO &amp; Search Engine Preview
            </h3>

            <div>
              <div className="flex justify-between mb-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Meta Title
                </label>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {(metaTitle || title).length}/160
                </span>
              </div>
              <input
                type="text"
                maxLength={160}
                value={metaTitle}
                onChange={(e) => setMetaTitle(e.target.value)}
                placeholder={title || 'SEO Title for Google & OpenGraph'}
                className={inputClass}
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Meta Description
                </label>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {(metaDescription || shortDescription).length}/320
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={320}
                value={metaDescription}
                onChange={(e) => setMetaDescription(e.target.value)}
                placeholder={shortDescription || 'SEO Description for Google search snippets...'}
                className={inputClass}
              />
            </div>
          </section>
        </div>
      </div>

      {/* Live Preview Modal */}
      <BlogPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        categoryName={selectedCategoryName}
        blog={{
          title,
          slug,
          shortDescription,
          content,
          authorName,
          mediaType,
          heroBannerUrl,
          featuredMediaUrl,
          featuredMediaType: featuredGalleryMedia?.mediaType,
          mediaItems,
          status,
          publishedAt: status === 'scheduled' ? publishedAt : new Date().toISOString(),
          tagsInput,
        }}
      />
    </form>
  );
}
