'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Upload,
  Trash2,
  Copy,
  Check,
  Image as ImageIcon,
  Video as VideoIcon,
  Loader2,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Search,
  RefreshCw,
  Eye,
  X,
  AlertTriangle,
  Play,
  CheckCircle2,
} from 'lucide-react';
import {
  getMediaList,
  getMediaStatus,
  getMediaUsage,
  uploadToCloudinary,
  replaceMediaAsset,
  deleteMediaRecord,
} from '@/services/admin.service';
import { getOptimizedCloudinaryUrl, getCloudinaryVideoThumbnailUrl } from '@/lib/utils';
import { toast } from 'sonner';

const ALLOWED_IMAGE_RE = /\.(jpe?g|jfif|png|webp|avif|gif)$/i;
const ALLOWED_VIDEO_RE = /\.(mp4|mov|webm|m4v)$/i;

function formatBytes(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '—';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function getDisplayName(publicId, url) {
  const src = publicId || url || '';
  const parts = String(src).split('/');
  return parts[parts.length - 1] || src || 'media-asset';
}

export default function AdminMediaPage() {
  const [mediaItems, setMediaItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 24, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [filterType, setFilterType] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [copiedId, setCopiedId] = useState(null);
  const [cloudStatus, setCloudStatus] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);
  const [replacingId, setReplacingId] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { item, usage }

  const uploadInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const replaceTargetRef = useRef(null);
  const dragCounterRef = useRef(0);

  const loadStatus = useCallback(async () => {
    try {
      const status = await getMediaStatus();
      setCloudStatus(status);
    } catch {
      setCloudStatus(null);
    }
  }, []);

  const loadMedia = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getMediaList({
        page,
        limit: 24,
        type: filterType || undefined,
        search: searchQuery || undefined,
      });
      setMediaItems(res.data || []);
      setMeta(res.meta || { total: 0, page: 1, limit: 24, totalPages: 1 });
    } catch (err) {
      console.error('Failed to load media:', err);
      toast.error(err?.message || 'Failed to load media assets');
    } finally {
      setLoading(false);
    }
  }, [page, filterType, searchQuery]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  const handleUploadFiles = async (rawFiles) => {
    const files = Array.from(rawFiles || []);
    if (files.length === 0) return;

    const validFiles = [];
    for (const file of files) {
      const isImg = file.type.startsWith('image/') || ALLOWED_IMAGE_RE.test(file.name);
      const isVid = file.type.startsWith('video/') || ALLOWED_VIDEO_RE.test(file.name);
      if (!isImg && !isVid) {
        toast.error(`Skipped "${file.name}": only JPG, PNG, WebP, AVIF images and MP4, MOV, WebM videos allowed.`);
        continue;
      }
      if (isImg && file.size > 25 * 1024 * 1024) {
        toast.error(`Skipped "${file.name}": images must be under 25 MB.`);
        continue;
      }
      if (isVid && file.size > 100 * 1024 * 1024) {
        toast.error(`Skipped "${file.name}": videos must be under 100 MB.`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    setIsUploading(true);
    setUploadProgress(5);
    let uploadedCount = 0;
    try {
      for (let i = 0; i < validFiles.length; i++) {
        await uploadToCloudinary(validFiles[i], (pct) => {
          const overall = Math.round(((i + pct / 100) / validFiles.length) * 100);
          setUploadProgress(overall);
        });
        uploadedCount += 1;
      }
      toast.success(`Uploaded ${uploadedCount} asset(s) to Cloudinary!`);
      loadMedia();
      loadStatus();
    } catch (err) {
      console.error('Upload error:', err);
      toast.error(err?.message || 'Cloudinary upload failed.');
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleFileInputChange = (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    handleUploadFiles(selected);
  };

  const handleTriggerReplace = (item) => {
    replaceTargetRef.current = item;
    replaceInputRef.current?.click();
  };

  const handleReplaceFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = replaceTargetRef.current;
    replaceTargetRef.current = null;
    if (!file || !target) return;

    setReplacingId(target.id);
    try {
      await replaceMediaAsset(target.id, file);
      toast.success('Media asset replaced in Cloudinary and updated across linked items.');
      loadMedia();
    } catch (err) {
      toast.error(err?.message || 'Failed to replace media asset.');
    } finally {
      setReplacingId(null);
    }
  };

  const handleCopyUrl = (url, id) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    toast.success('Cloudinary URL copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleRequestDelete = async (item) => {
    try {
      const usage = await getMediaUsage(item.id);
      setDeleteConfirm({ item, usage });
    } catch {
      setDeleteConfirm({ item, usage: { totalReferences: 0, usedIn: [] } });
    }
  };

  const handleConfirmDelete = async (force = false) => {
    if (!deleteConfirm?.item) return;
    const { item } = deleteConfirm;
    try {
      await deleteMediaRecord(item.id, force);
      toast.success('Media asset deleted cleanly from Cloudinary & database.');
      setDeleteConfirm(null);
      if (previewItem?.id === item.id) setPreviewItem(null);
      loadMedia();
    } catch (err) {
      toast.error(err?.message || 'Failed to delete media asset');
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--adm-text)]">
            Media Library ({meta.total})
          </h1>
          <p className="text-xs sm:text-sm text-[var(--adm-text-muted)] mt-0.5">
            Centralized Cloudinary image &amp; video library with safe replace and reference protection.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {cloudStatus && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                cloudStatus.ok
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
              title={cloudStatus.message}
            >
              {cloudStatus.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              <span>
                {cloudStatus.ok
                  ? `Cloudinary: ${cloudStatus.cloudName}`
                  : cloudStatus.configured
                  ? `Cloudinary Config Error (${cloudStatus.cloudName})`
                  : 'Cloudinary Not Configured'}
              </span>
            </span>
          )}

          <input
            ref={uploadInputRef}
            type="file"
            id="media-upload-direct"
            multiple
            accept="image/*,.jpg,.jpeg,.jfif,.png,.webp,.avif,.mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
            onChange={handleFileInputChange}
            className="sr-only"
            disabled={isUploading}
          />
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            disabled={isUploading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors disabled:opacity-60"
          >
            {isUploading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>{isUploading ? `Uploading ${uploadProgress}%...` : 'Upload Media'}</span>
          </button>
        </div>
      </div>

      {/* Cloudinary Configuration Alert if invalid */}
      {cloudStatus && !cloudStatus.ok && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">{cloudStatus.message}</p>
          </div>
        </div>
      )}

      {/* Drag & Drop Quick Upload Bar */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => uploadInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            uploadInputRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragCounterRef.current += 1;
          setIsDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
          if (dragCounterRef.current === 0) setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragCounterRef.current = 0;
          setIsDragging(false);
          handleUploadFiles(e.dataTransfer?.files);
        }}
        className={`cursor-pointer border-2 border-dashed rounded-2xl p-5 text-center transition-all ${
          isDragging
            ? 'border-[var(--adm-gold)] ring-4 ring-amber-500/20 bg-[var(--adm-active-bg)]'
            : 'border-[var(--adm-gold)] bg-[var(--adm-card-alt)] hover:bg-[var(--adm-hover-bg)]'
        }`}
      >
        <p className="text-xs font-semibold text-[var(--adm-text)] pointer-events-none">
          {isDragging
            ? 'Drop Image or Video Files Here'
            : isUploading
            ? `Uploading to Cloudinary... ${uploadProgress}%`
            : 'Drag & drop images (JPG, PNG, WebP, AVIF ≤ 25 MB) or videos (MP4, MOV, WebM ≤ 100 MB) here, or click Upload Media'}
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--adm-card-bg)] p-3.5 rounded-2xl border border-[var(--adm-border)] shadow-xs">
        <div className="flex items-center gap-2">
          {[
            { label: 'All Assets', value: '' },
            { label: 'Images', value: 'IMAGE' },
            { label: 'Videos', value: 'VIDEO' },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setFilterType(tab.value);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                filterType === tab.value
                  ? 'bg-[var(--adm-btn-bg)] text-white shadow-xs'
                  : 'text-[var(--adm-text-muted)] hover:bg-[var(--adm-hover-bg)] hover:text-[var(--adm-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 sm:w-80">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--adm-text-muted)]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search filename, public ID, or format..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-[var(--adm-input-bg)] border border-[var(--adm-border)] text-[var(--adm-text)] focus:border-[var(--adm-gold)] focus:outline-none"
            />
          </div>
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setSearchQuery('');
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-xl border border-[var(--adm-border)] text-xs text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]"
            >
              Clear
            </button>
          )}
        </form>
      </div>

      {/* Hidden Replace Input */}
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*,.jpg,.jpeg,.jfif,.png,.webp,.avif,.mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
        onChange={handleReplaceFileChange}
        className="sr-only"
      />

      {/* Media Grid */}
      <div className="bg-[var(--adm-card-bg)] p-5 sm:p-6 rounded-2xl border border-[var(--adm-border)] shadow-xs">
        {loading ? (
          <div className="py-20 text-center">
            <Loader2 className="w-8 h-8 text-[var(--adm-gold-ink)] animate-spin mx-auto mb-3" />
            <p className="text-xs text-[var(--adm-text-muted)] font-medium">Fetching media assets...</p>
          </div>
        ) : mediaItems.length === 0 ? (
          <div className="py-16 text-center">
            <ImageIcon className="w-12 h-12 text-[var(--adm-text-muted)] mx-auto mb-3" />
            <h3 className="font-serif text-base font-bold text-[var(--adm-text)] mb-1">No media assets found</h3>
            <p className="text-xs text-[var(--adm-text-muted)] max-w-sm mx-auto">
              Upload your product photography and promotional video reels to Cloudinary.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {mediaItems.map((item) => {
              const isVideo = item.type === 'VIDEO';
              const thumbSrc = isVideo
                ? item.thumbnailUrl || getCloudinaryVideoThumbnailUrl(item.url)
                : getOptimizedCloudinaryUrl(item.url, { width: 500 });
              const displayName = getDisplayName(item.publicId, item.url);

              return (
                <div
                  key={item.id}
                  className="rounded-xl overflow-hidden bg-[var(--adm-card-alt)] border border-[var(--adm-border)] shadow-xs hover:border-[var(--adm-gold)] transition-all flex flex-col"
                >
                  <div className="group relative aspect-[3/4] bg-black/5 overflow-hidden">
                    {isVideo ? (
                      thumbSrc ? (
                        <>
                          <img
                            src={thumbSrc}
                            loading="lazy"
                            alt={displayName}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <span className="w-10 h-10 rounded-full bg-black/65 text-white flex items-center justify-center shadow">
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </span>
                          </span>
                        </>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[var(--adm-gold-ink)]">
                          <VideoIcon className="w-8 h-8" />
                        </div>
                      )
                    ) : (
                      <img
                        src={thumbSrc}
                        loading="lazy"
                        alt={displayName}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    )}

                    <span className="absolute top-2 left-2 bg-black/75 text-white text-[10px] font-mono px-1.5 py-0.5 rounded uppercase">
                      {item.format || (isVideo ? 'mp4' : 'img')}
                    </span>

                    {replacingId === item.id && (
                      <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white z-10">
                        <Loader2 className="w-6 h-6 animate-spin" />
                      </div>
                    )}

                    {/* Hover Overlay Actions */}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-wrap items-center justify-center gap-1.5 p-2">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="p-2 rounded-full bg-white text-slate-900 hover:bg-[var(--adm-active-bg)] shadow-sm"
                        title="Preview Asset"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(item.url, item.id)}
                        className="p-2 rounded-full bg-white text-slate-900 hover:bg-[var(--adm-active-bg)] shadow-sm"
                        title="Copy URL"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTriggerReplace(item)}
                        className="p-2 rounded-full bg-white text-sky-700 hover:bg-sky-50 shadow-sm"
                        title="Replace Asset"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-full bg-white text-slate-900 hover:bg-[var(--adm-active-bg)] shadow-sm"
                        title="Open Original"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleRequestDelete(item)}
                        className="p-2 rounded-full bg-white text-red-600 hover:bg-red-600 hover:text-white shadow-sm"
                        title="Delete Asset"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Metadata Footer */}
                  <div className="p-2.5 border-t border-[var(--adm-border)] space-y-1 text-[10px]">
                    <p
                      className="text-[11px] font-semibold text-[var(--adm-text)] truncate"
                      title={item.publicId}
                    >
                      {displayName}
                    </p>
                    <div className="flex items-center justify-between text-[var(--adm-text-muted)]">
                      <span>{formatBytes(item.size)}</span>
                      <span>
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : ''}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between pt-6 mt-6 border-t border-[var(--adm-border)] text-xs">
            <span className="text-[var(--adm-text-muted)]">
              Page {meta.page} of {meta.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-2 rounded-lg border border-[var(--adm-border)] text-[var(--adm-text)] disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-2 rounded-lg border border-[var(--adm-border)] text-[var(--adm-text)] disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-[var(--adm-card-bg)] rounded-2xl border border-[var(--adm-border)] shadow-2xl max-w-2xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-[var(--adm-border)]">
              <h3 className="font-serif text-base font-bold text-[var(--adm-text)] truncate pr-4">
                {getDisplayName(previewItem.publicId, previewItem.url)}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1.5 rounded-lg text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[60vh] overflow-hidden">
              {previewItem.type === 'VIDEO' ? (
                <video
                  src={previewItem.url}
                  poster={previewItem.thumbnailUrl || undefined}
                  controls
                  autoPlay
                  className="max-h-[60vh] w-full"
                />
              ) : (
                <img
                  src={previewItem.url}
                  alt={previewItem.publicId}
                  className="max-h-[60vh] object-contain"
                />
              )}
            </div>
            <div className="p-4 space-y-2 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[var(--adm-text-muted)]">
                <div>
                  <span className="block font-semibold text-[var(--adm-text)]">Type</span>
                  {previewItem.type} ({previewItem.format || '—'})
                </div>
                <div>
                  <span className="block font-semibold text-[var(--adm-text)]">Size</span>
                  {formatBytes(previewItem.size)}
                </div>
                <div>
                  <span className="block font-semibold text-[var(--adm-text)]">Dimensions</span>
                  {previewItem.width && previewItem.height
                    ? `${previewItem.width} × ${previewItem.height}`
                    : '—'}
                </div>
                <div>
                  <span className="block font-semibold text-[var(--adm-text)]">Folder</span>
                  {previewItem.folder || '—'}
                </div>
              </div>
              <p className="font-mono text-[11px] text-[var(--adm-gold-ink)] break-all">
                Public ID: {previewItem.publicId}
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleCopyUrl(previewItem.url, previewItem.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white font-semibold"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy URL
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerReplace(previewItem)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--adm-border)] text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)] font-semibold"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Replace
                </button>
                <button
                  type="button"
                  onClick={() => handleRequestDelete(previewItem)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reference-Checked Delete Confirmation Modal */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setDeleteConfirm(null)}
        >
          <div
            className="bg-[var(--adm-card-bg)] rounded-2xl border border-[var(--adm-border)] shadow-2xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-serif text-lg font-bold text-[var(--adm-text)]">
                  Delete Media Asset?
                </h3>
                <p className="text-xs text-[var(--adm-text-muted)] break-all">
                  {getDisplayName(deleteConfirm.item.publicId, deleteConfirm.item.url)}
                </p>
              </div>
            </div>

            {deleteConfirm.usage?.totalReferences > 0 ? (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                <p className="font-bold">Warning: This asset is currently in use!</p>
                <p>
                  Referenced in: {deleteConfirm.usage.usedIn.join(', ')}. Use Replace instead to swap the asset safely without breaking pages, or force delete to unlink and remove.
                </p>
              </div>
            ) : (
              <p className="text-xs text-[var(--adm-text-muted)]">
                This asset has no active product or homepage references and will be removed permanently from Cloudinary and the database.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 rounded-xl border border-[var(--adm-border)] text-xs font-semibold text-[var(--adm-text)]"
              >
                Cancel
              </button>
              {deleteConfirm.usage?.totalReferences > 0 ? (
                <button
                  type="button"
                  onClick={() => handleConfirmDelete(true)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  Force Delete Anyway
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleConfirmDelete(false)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  Confirm Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
