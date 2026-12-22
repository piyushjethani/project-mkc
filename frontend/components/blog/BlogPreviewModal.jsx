'use client';

import { X, Calendar, User, Tag, Film, Image as ImageIcon } from 'lucide-react';
import BlogArticleContent from './BlogArticleContent';

export default function BlogPreviewModal({ isOpen, onClose, blog, categoryName }) {
  if (!isOpen || !blog) return null;

  const mediaGallery = Array.isArray(blog.mediaItems) ? blog.mediaItems : [];
  const heroMedia = blog.heroBannerUrl || blog.featuredMediaUrl;
  const isVideoHero =
    !blog.heroBannerUrl &&
    (blog.featuredMediaType === 'video' ||
      mediaGallery.some((m) => m.cloudinaryUrl === heroMedia && m.mediaType === 'video') ||
      /\.(mp4|webm)(\?|$)/i.test(heroMedia || ''));
  const tagsList = Array.isArray(blog.tags)
    ? blog.tags
    : typeof blog.tagsInput === 'string'
      ? blog.tagsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Blog Article Preview"
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[var(--bg)] border border-[var(--border)] shadow-2xl">
        {/* Top Sticky Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between px-5 py-3.5 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] uppercase tracking-wider font-semibold bg-[var(--gold)]/15 text-[var(--gold-text)] border border-[var(--gold)]/30">
              Live Preview
            </span>
            <span className="text-xs text-[var(--text-muted)] uppercase tracking-wider">
              Status: {blog.status || 'draft'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--surface-raised)] text-[var(--text-heading)] border border-[var(--border)] hover:bg-[var(--surface-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
            Close Preview
          </button>
        </div>

        {/* Article Preview Body */}
        <article className="p-5 sm:p-10 space-y-8">
          {/* Meta Header */}
          <div className="space-y-4 text-center max-w-2xl mx-auto">
            {categoryName && (
              <span className="inline-block text-[11px] tracking-[0.2em] uppercase font-semibold text-[var(--accent)]">
                {categoryName}
              </span>
            )}
            <h1 className="font-[var(--serif)] text-3xl sm:text-5xl font-semibold text-[var(--text-heading)] leading-tight">
              {blog.title || 'Untitled Couture Journal'}
            </h1>
            {blog.shortDescription && (
              <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
                {blog.shortDescription}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                {blog.authorName || 'Muskan Collection Editorial'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                {blog.publishedAt
                  ? new Date(blog.publishedAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })
                  : 'Not published yet'}
              </span>
            </div>
          </div>

          {/* Hero Media */}
          {heroMedia && (
            <div className="rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface-raised)]">
              {isVideoHero && !blog.heroBannerUrl ? (
                <video
                  src={heroMedia}
                  controls
                  playsInline
                  className="w-full max-h-[520px] object-contain bg-black"
                />
              ) : (
                <img
                  src={heroMedia}
                  alt={blog.title || 'Blog hero banner'}
                  className="w-full max-h-[520px] object-cover"
                />
              )}
            </div>
          )}

          {/* Formatted Rich Text Body */}
          <div className="max-w-3xl mx-auto">
            <BlogArticleContent html={blog.content} />
          </div>

          {/* Attached Media Gallery Preview (if not already embedded inline) */}
          {mediaGallery.length > 0 && (
            <div className="max-w-3xl mx-auto pt-6 border-t border-[var(--border)] space-y-4">
              <h3 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)] flex items-center gap-2">
                {blog.mediaType === 'video' ? (
                  <Film className="w-5 h-5 text-[var(--gold-text)]" />
                ) : (
                  <ImageIcon className="w-5 h-5 text-[var(--gold-text)]" />
                )}
                Lookbook Media Highlights
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {mediaGallery.map((m, idx) => (
                  <figure
                    key={m.id || m.cloudinaryUrl || idx}
                    className="rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface)]"
                  >
                    {m.mediaType === 'video' ? (
                      <video
                        src={m.cloudinaryUrl}
                        poster={m.thumbnailUrl || undefined}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-56 object-cover bg-black"
                      />
                    ) : (
                      <img
                        src={m.cloudinaryUrl}
                        alt={m.altText || m.caption || blog.title}
                        className="w-full h-56 object-cover"
                      />
                    )}
                    {m.caption && (
                      <figcaption className="px-3 py-2 text-xs text-[var(--text-muted)] italic border-t border-[var(--border)]">
                        {m.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            </div>
          )}

          {/* Tags */}
          {tagsList.length > 0 && (
            <div className="max-w-3xl mx-auto flex flex-wrap items-center gap-2 pt-4 border-t border-[var(--border)]">
              <Tag className="w-4 h-4 text-[var(--gold-text)] mr-1" />
              {tagsList.map((tag, i) => (
                <span
                  key={typeof tag === 'string' ? tag : tag.id || i}
                  className="px-3 py-1 rounded-full text-xs bg-[var(--surface-raised)] text-[var(--text-secondary)] border border-[var(--border)]"
                >
                  #{typeof tag === 'string' ? tag : tag.name}
                </span>
              ))}
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
