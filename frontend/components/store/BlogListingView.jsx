'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  ArrowRight,
  Calendar,
  User,
  Film,
  Sparkles,
  Loader2,
  BookOpen,
} from 'lucide-react';
import { getPublicBlogs } from '@/services/blog.service';

function formatBlogDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getCardMediaInfo(blog) {
  const firstVideo = blog.mediaItems?.find((m) => m.mediaType === 'video');
  const firstImage = blog.mediaItems?.find((m) => m.mediaType === 'image');
  const coverUrl =
    blog.heroBannerUrl ||
    firstVideo?.thumbnailUrl ||
    blog.featuredMediaUrl ||
    firstImage?.cloudinaryUrl ||
    '';
  const isRawVideo =
    !blog.heroBannerUrl &&
    !firstVideo?.thumbnailUrl &&
    (blog.mediaType === 'video' || /\.(mp4|webm)(\?|$)/i.test(coverUrl));

  return {
    coverUrl,
    isRawVideo,
    hasVideo: blog.mediaType === 'video' || blog.mediaType === 'both' || Boolean(firstVideo),
  };
}

export default function BlogListingView({
  initialBlogs = [],
  initialFeatured = null,
  initialMeta = { total: 0, page: 1, limit: 9, totalPages: 1 },
  categories = [],
}) {
  const [blogs, setBlogs] = useState(initialBlogs);
  const [featuredBlog, setFeaturedBlog] = useState(initialFeatured);
  const [meta, setMeta] = useState(initialMeta);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    if (!hasInteracted) return;

    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const res = await getPublicBlogs({
          page: 1,
          limit: 9,
          search: search.trim(),
          category: selectedCategory,
        });
        setBlogs(res.blogs || []);
        setFeaturedBlog(res.featuredBlog || null);
        setMeta(res.meta || { total: 0, page: 1, limit: 9, totalPages: 1 });
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [search, selectedCategory, hasInteracted]);

  const handleLoadMore = async () => {
    if (loadingMore || meta.page >= meta.totalPages) return;
    try {
      setLoadingMore(true);
      const nextPage = meta.page + 1;
      const res = await getPublicBlogs({
        page: nextPage,
        limit: 9,
        search: search.trim(),
        category: selectedCategory,
      });
      setBlogs((prev) => {
        const existingIds = new Set(prev.map((b) => b.id));
        const incoming = (res.blogs || []).filter((b) => !existingIds.has(b.id));
        return [...prev, ...incoming];
      });
      setMeta(res.meta || meta);
    } finally {
      setLoadingMore(false);
    }
  };

  const showSpotlight = featuredBlog && !search.trim() && !selectedCategory;
  const gridBlogs = showSpotlight
    ? blogs.filter((b) => b.id !== featuredBlog.id)
    : blogs;

  const spotlightMedia = featuredBlog ? getCardMediaInfo(featuredBlog) : null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-body)]">
      {/* Editorial Hero Header */}
      <section className="relative py-14 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-7xl mx-auto text-center space-y-4">
          <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] uppercase tracking-[0.24em] font-semibold bg-[var(--gold)]/15 text-[var(--gold-text)] border border-[var(--gold)]/30">
            <Sparkles className="w-3.5 h-3.5" />
            Muskan Collection Journal
          </span>
          <h1 className="font-[var(--serif)] text-4xl sm:text-5xl lg:text-6xl font-semibold text-[var(--text-heading)] tracking-tight">
            Couture Stories, Trends &amp; Style Guides
          </h1>
          <p className="max-w-2xl mx-auto text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Explore bridal lookbooks, handloom weaving heritage, seasonal styling notes, and festive outfit inspiration curated by our atelier.
          </p>

          {/* Search & Category Filters */}
          <div className="pt-6 max-w-4xl mx-auto space-y-4">
            <div className="relative max-w-xl mx-auto">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setHasInteracted(true);
                  setSearch(e.target.value);
                }}
                placeholder="Search bridal trends, lehenga guides, styling tips..."
                className="bg-[#FFFFFF] focus:bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-11 pr-4 py-3 rounded-full text-sm shadow-sm dark:bg-[var(--surface)] dark:text-[var(--text-primary)] dark:border-[var(--border)]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setHasInteracted(true);
                  setSelectedCategory('');
                }}
                className={`px-4 py-1.5 rounded-full text-xs uppercase tracking-[0.14em] font-medium transition-all ${
                  selectedCategory === ''
                    ? 'bg-[var(--btn)] text-[var(--btnink)]'
                    : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] border border-[var(--border)] hover:border-[var(--gold)]'
                }`}
              >
                All Stories
              </button>

              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setHasInteracted(true);
                    setSelectedCategory(cat.slug);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs uppercase tracking-[0.14em] font-medium transition-all ${
                    selectedCategory === cat.slug
                      ? 'bg-[var(--btn)] text-[var(--btnink)]'
                      : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] border border-[var(--border)] hover:border-[var(--gold)]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-14">
        {/* Featured Blog Spotlight */}
        {showSpotlight && (
          <section aria-label="Featured Story">
            <Link
              href={`/blogs/${featuredBlog.slug}`}
              className="group grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-[var(--surface)] border border-[var(--border)] shadow-sm hover:shadow-xl hover:border-[var(--gold)]/50 transition-all duration-300"
            >
              <div className="lg:col-span-7 relative min-h-[280px] sm:min-h-[380px] bg-[var(--surface-raised)] overflow-hidden">
                {spotlightMedia?.coverUrl ? (
                  spotlightMedia.isRawVideo ? (
                    <video
                      src={spotlightMedia.coverUrl}
                      muted
                      playsInline
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                  ) : (
                    <img
                      src={spotlightMedia.coverUrl}
                      alt={featuredBlog.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />
                  )
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[var(--text-muted)]">
                    <BookOpen className="w-12 h-12 opacity-40" />
                  </div>
                )}

                <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] uppercase tracking-[0.18em] font-semibold bg-[#0A0908]/85 text-[#D4AF37] backdrop-blur-sm">
                  <Sparkles className="w-3 h-3" />
                  Featured Edit
                </span>

                {spotlightMedia?.hasVideo && (
                  <span className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] uppercase tracking-wider font-medium bg-black/75 text-white backdrop-blur-sm">
                    <Film className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Includes Video
                  </span>
                )}
              </div>

              <div className="lg:col-span-5 p-7 sm:p-10 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  {featuredBlog.category?.name && (
                    <span className="inline-block text-[11px] uppercase tracking-[0.22em] font-semibold text-[var(--accent)]">
                      {featuredBlog.category.name}
                    </span>
                  )}
                  <h2 className="font-[var(--serif)] text-2xl sm:text-4xl font-semibold text-[var(--text-heading)] leading-tight group-hover:text-[var(--gold-text)] transition-colors">
                    {featuredBlog.title}
                  </h2>
                  <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed line-clamp-4">
                    {featuredBlog.shortDescription}
                  </p>
                </div>

                <div className="space-y-5 pt-4 border-t border-[var(--border)]">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                      {featuredBlog.authorName}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                      {formatBlogDate(featuredBlog.publishedAt)}
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] font-semibold text-[var(--text-heading)] group-hover:text-[var(--accent)] transition-colors">
                    Read Full Story
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </span>
                </div>
              </div>
            </Link>
          </section>
        )}

        {/* Blog Grid */}
        <section className="space-y-8">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
            <h2 className="font-[var(--serif)] text-2xl sm:text-3xl font-semibold text-[var(--text-heading)]">
              {selectedCategory
                ? categories.find((c) => c.slug === selectedCategory)?.name || 'Category Stories'
                : search.trim()
                  ? `Search Results for "${search.trim()}"`
                  : 'Latest from the Atelier'}
            </h2>
            <span className="text-xs uppercase tracking-widest text-[var(--text-muted)]">
              {meta.total} {meta.total === 1 ? 'Article' : 'Articles'}
            </span>
          </div>

          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
              <p className="text-xs uppercase tracking-widest text-[var(--text-muted)]">
                Curating Articles...
              </p>
            </div>
          ) : gridBlogs.length === 0 && !showSpotlight ? (
            <div className="py-20 text-center space-y-3 rounded-2xl bg-[var(--surface)] border border-[var(--border)]">
              <BookOpen className="w-10 h-10 mx-auto text-[var(--gold-text)] opacity-50" />
              <h3 className="font-[var(--serif)] text-2xl font-semibold text-[var(--text-heading)]">
                No Articles Match Your Filter
              </h3>
              <p className="text-sm text-[var(--text-muted)]">
                Try clearing your search or exploring another fashion category.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {gridBlogs.map((blog) => {
                const { coverUrl, isRawVideo, hasVideo } = getCardMediaInfo(blog);
                return (
                  <article
                    key={blog.id}
                    className="group flex flex-col rounded-2xl overflow-hidden bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold)]/60 hover:shadow-lg transition-all duration-300"
                  >
                    <Link
                      href={`/blogs/${blog.slug}`}
                      className="relative block aspect-[16/10] bg-[var(--surface-raised)] overflow-hidden"
                    >
                      {coverUrl ? (
                        isRawVideo ? (
                          <video
                            src={coverUrl}
                            muted
                            playsInline
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 bg-black"
                          />
                        ) : (
                          <img
                            src={coverUrl}
                            alt={blog.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                          />
                        )
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[var(--text-muted)]">
                          <BookOpen className="w-8 h-8 opacity-40" />
                        </div>
                      )}

                      {hasVideo && (
                        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] uppercase tracking-wider font-semibold bg-black/75 text-white backdrop-blur-sm">
                          <Film className="w-3 h-3 text-[#D4AF37]" />
                          Video
                        </span>
                      )}
                    </Link>

                    <div className="flex-1 p-6 flex flex-col justify-between space-y-4">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="uppercase tracking-[0.18em] font-semibold text-[var(--accent)]">
                            {blog.category?.name || 'Editorial'}
                          </span>
                          <span className="text-[var(--text-muted)]">
                            {formatBlogDate(blog.publishedAt)}
                          </span>
                        </div>

                        <Link href={`/blogs/${blog.slug}`}>
                          <h3 className="font-[var(--serif)] text-xl sm:text-2xl font-semibold text-[var(--text-heading)] leading-snug group-hover:text-[var(--gold-text)] transition-colors line-clamp-2">
                            {blog.title}
                          </h3>
                        </Link>

                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed line-clamp-3">
                          {blog.shortDescription}
                        </p>
                      </div>

                      <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between">
                        <span className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5 truncate max-w-[58%]">
                          <User className="w-3.5 h-3.5 text-[var(--gold-text)] shrink-0" />
                          <span className="truncate">{blog.authorName}</span>
                        </span>

                        <Link
                          href={`/blogs/${blog.slug}`}
                          className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.16em] font-semibold text-[var(--text-heading)] hover:text-[var(--accent)] transition-colors"
                        >
                          Read More
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Load More Pagination */}
          {meta.page < meta.totalPages && (
            <div className="pt-6 text-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 px-8 py-3.5 rounded-full text-xs uppercase tracking-[0.2em] font-semibold bg-[var(--btn)] text-[var(--btnink)] hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                {loadingMore ? 'Loading Stories...' : 'Load More Articles'}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
