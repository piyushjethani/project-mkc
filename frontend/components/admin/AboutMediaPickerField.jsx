'use client';

import { useState } from 'react';
import { Upload, Loader2, FolderOpen, X, Trash2 } from 'lucide-react';
import { uploadAboutMedia, getAdminMediaLibraryChoices } from '@/services/about.service';
import { toast } from 'sonner';

export default function AboutMediaPickerField({
  label = 'Media',
  value = '',
  onChange,
  acceptType = 'image', // 'image' | 'video' | 'both'
  placeholder = 'https://res.cloudinary.com/...',
  onCloudinaryMeta = null,
}) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryItems, setLibraryItems] = useState([]);
  const [loadingLib, setLoadingLib] = useState(false);

  const acceptAttr =
    acceptType === 'video'
      ? 'video/mp4,video/webm'
      : acceptType === 'both'
        ? 'image/jpeg,image/png,image/webp,video/mp4,video/webm'
        : 'image/jpeg,image/png,image/webp';

  const handleUpload = async (file) => {
    if (!file) return;
    try {
      setUploading(true);
      setProgress(5);
      const res = await uploadAboutMedia(file, {
        folder: 'muskancollection/about',
        onProgress: setProgress,
      });
      if (acceptType === 'image' && res.mediaType !== 'image') {
        toast.error('Please upload a JPG, JPEG, PNG, or WebP image.');
        return;
      }
      if (acceptType === 'video' && res.mediaType !== 'video') {
        toast.error('Please upload an MP4 or WebM video.');
        return;
      }
      onChange?.(res.url);
      onCloudinaryMeta?.(res);
      toast.success('Uploaded to Cloudinary');
    } catch (err) {
      toast.error(err?.message || 'Upload failed');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleOpenLibrary = async () => {
    try {
      setLibraryOpen(true);
      setLoadingLib(true);
      const items = await getAdminMediaLibraryChoices();
      setLibraryItems(
        (items || []).filter((it) => {
          if (acceptType === 'image') return it.type === 'IMAGE';
          if (acceptType === 'video') return it.type === 'VIDEO';
          return true;
        })
      );
    } catch {
      toast.error('Failed to load media library');
    } finally {
      setLoadingLib(false);
    }
  };

  const isVideoUrl =
    acceptType === 'video' || /\.(mp4|webm)(\?|$)/i.test(String(value || ''));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          {label}
        </label>
        {value && (
          <button
            type="button"
            onClick={() => onChange?.('')}
            className="inline-flex items-center gap-1 text-[11px] text-[var(--danger-text)] hover:underline"
          >
            <Trash2 className="w-3 h-3" /> Clear
          </button>
        )}
      </div>

      {value && (
        <div className="relative rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-raised)] max-h-44">
          {isVideoUrl ? (
            <video src={value} controls className="w-full max-h-44 object-cover bg-black" />
          ) : (
            <img src={value} alt={label} className="w-full max-h-44 object-cover" />
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={placeholder}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] flex-1 min-w-[180px] px-3 py-2 rounded-xl text-xs"
        />

        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] hover:border-[var(--gold)] text-xs font-medium cursor-pointer shrink-0">
          {uploading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--gold-text)]" />
              {progress}%
            </>
          ) : (
            <>
              <Upload className="w-3.5 h-3.5 text-[var(--gold-text)]" />
              Upload
            </>
          )}
          <input
            type="file"
            accept={acceptAttr}
            className="hidden"
            disabled={uploading}
            onChange={(e) => handleUpload(e.target.files?.[0])}
          />
        </label>

        <button
          type="button"
          onClick={handleOpenLibrary}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] hover:border-[var(--gold)] text-xs font-medium shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[var(--gold-text)]" />
          Library
        </button>
      </div>

      {libraryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-2xl max-h-[80vh] flex flex-col rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
              <h4 className="font-[var(--serif)] text-lg font-semibold text-[var(--text-heading)]">
                Select From Media Library
              </h4>
              <button
                type="button"
                onClick={() => setLibraryOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3">
              {loadingLib ? (
                <div className="col-span-full py-12 text-center text-xs text-[var(--text-muted)]">
                  Loading library...
                </div>
              ) : libraryItems.length === 0 ? (
                <div className="col-span-full py-12 text-center text-xs text-[var(--text-muted)]">
                  No matching media items found in library.
                </div>
              ) : (
                libraryItems.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => {
                      onChange?.(it.url);
                      onCloudinaryMeta?.({
                        url: it.url,
                        publicId: it.publicId,
                        mediaType: it.type === 'VIDEO' ? 'video' : 'image',
                      });
                      setLibraryOpen(false);
                    }}
                    className="group relative aspect-square rounded-xl overflow-hidden border border-[var(--border)] hover:border-[var(--gold)] bg-black/10"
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
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
