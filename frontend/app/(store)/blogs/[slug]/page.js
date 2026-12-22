import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Calendar, User, Tag, ArrowLeft, ArrowRight, Film, Image as ImageIcon } from 'lucide-react';
import { fetchPublicBlogBySlugSSR } from '@/services/blog.service';
import BlogArticleContent from '@/components/blog/BlogArticleContent';
import BlogShareButtons from '@/components/store/BlogShareButtons';
import { safeJsonForScript } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://muskancollection.in';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const data = await fetchPublicBlogBySlugSSR(slug);

  if (!data?.blog) {
    return {
      title: 'Article Not Found | Muskan Collection',
    };
  }

  const { blog } = data;
  const title = blog.metaTitle || `${blog.title} | Muskan Collection`;
  const description = blog.metaDescription || blog.shortDescription;
  const firstVideo = blog.mediaItems?.find((m) => m.mediaType === 'video');
  const firstImage = blog.mediaItems?.find((m) => m.mediaType === 'image');
  const ogImage =
    blog.heroBannerUrl ||
    firstImage?.cloudinaryUrl ||
    firstVideo?.thumbnailUrl ||
    blog.featuredMediaUrl ||
    undefined;
  const canonicalUrl = `${SITE_URL}/blogs/${blog.slug}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: 'Muskan Collection',
      type: 'article',
      publishedTime: blog.publishedAt || blog.createdAt,
      modifiedTime: blog.updatedAt,
      authors: [blog.authorName],
      ...(ogImage ? { images: [{ url: ogImage, alt: blog.title }] } : {}),
    },
    twitter: {
      card: ogImage ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  };
}

function formatFullDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default async function BlogDetailPage({ params }) {
  const { slug } = await params;
  const data = await fetchPublicBlogBySlugSSR(slug);

  if (!data?.blog) {
    notFound();
  }

  const { blog, relatedBlogs } = data;
  const mediaItems = Array.isArray(blog.mediaItems) ? blog.mediaItems : [];
  const tags = Array.isArray(blog.tags) ? blog.tags : [];

  const firstVideo = mediaItems.find((m) => m.mediaType === 'video');
  const heroMediaUrl = blog.heroBannerUrl || blog.featuredMediaUrl || mediaItems[0]?.cloudinaryUrl;
  const isHeroVideo =
    !blog.heroBannerUrl &&
    (blog.mediaType === 'video' ||
      firstVideo?.cloudinaryUrl === heroMediaUrl ||
      /\.(mp4|webm)(\?|$)/i.test(heroMediaUrl || ''));
  const heroPoster = firstVideo?.thumbnailUrl || undefined;

  // Structured Data (BlogPosting)
  const schemaData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: blog.title,
    description: blog.shortDescription,
    image: heroMediaUrl ? [heroMediaUrl] : undefined,
    datePublished: blog.publishedAt || blog.createdAt,
    dateModified: blog.updatedAt,
    author: {
      '@type': 'Person',
      name: blog.authorName || 'Muskan Collection Editorial',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Muskan Collection',
      url: SITE_URL,
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${SITE_URL}/blogs/${blog.slug}`,
    },
  };

  // Extra gallery media that aren't already duplicated as the hero banner
  const extraMediaGallery = mediaItems.filter(
    (m) =>
      m.cloudinaryUrl !== heroMediaUrl &&
      !blog.content?.includes(m.cloudinaryUrl)
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-body)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonForScript(schemaData) }}
      />

      <article className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-10">
        {/* Breadcrumb */}
        <nav className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <Link href="/" className="hover:text-[var(--gold-text)] transition-colors">
            Home
          </Link>
          <span>/</span>
          <Link href="/blogs" className="hover:text-[var(--gold-text)] transition-colors">
            Couture Journal
          </Link>
          {blog.category?.name && (
            <>
              <span>/</span>
              <span className="text-[var(--accent)] font-medium">{blog.category.name}</span>
            </>
          )}
        </nav>

        {/* Article Header */}
        <header className="space-y-5 text-center max-w-3xl mx-auto">
          {blog.category?.name && (
            <span className="inline-block px-3.5 py-1 rounded-full text-[11px] uppercase tracking-[0.22em] font-semibold bg-[var(--gold)]/15 text-[var(--gold-text)] border border-[var(--gold)]/30">
              {blog.category.name}
            </span>
          )}

          <h1 className="font-[var(--serif)] text-3xl sm:text-5xl lg:text-[3.25rem] font-semibold text-[var(--text-heading)] leading-[1.15]">
            {blog.title}
          </h1>

          <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
            {blog.shortDescription}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-5 pt-2 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-heading)]">
              <User className="w-4 h-4 text-[var(--gold-text)]" />
              {blog.authorName}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[var(--gold-text)]" />
              {formatFullDate(blog.publishedAt || blog.createdAt)}
            </span>
          </div>
        </header>

        {/* Hero Image or Responsive Video Player */}
        {heroMediaUrl && (
          <div className="rounded-3xl overflow-hidden border border-[var(--border)] bg-[var(--surface-raised)] shadow-md">
            {isHeroVideo ? (
              <video
                src={heroMediaUrl}
                poster={heroPoster}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-[600px] bg-black object-contain"
              />
            ) : (
              <img
                src={heroMediaUrl}
                alt={blog.title}
                className="w-full max-h-[600px] object-cover"
              />
            )}
          </div>
        )}

        {/* Full Rich Content */}
        <div className="max-w-3xl mx-auto">
          <BlogArticleContent html={blog.content} />
        </div>

        {/* Lookbook Media Gallery (if any attached items aren't embedded inline) */}
        {extraMediaGallery.length > 0 && (
          <section className="max-w-3xl mx-auto pt-8 border-t border-[var(--border)] space-y-5">
            <h2 className="font-[var(--serif)] text-2xl font-semibold text-[var(--text-heading)] flex items-center gap-2">
              {blog.mediaType === 'video' ? (
                <Film className="w-5 h-5 text-[var(--gold-text)]" />
              ) : (
                <ImageIcon className="w-5 h-5 text-[var(--gold-text)]" />
              )}
              Couture Lookbook Gallery
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {extraMediaGallery.map((media) => (
                <figure
                  key={media.id}
                  className="rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface)]"
                >
                  {media.mediaType === 'video' ? (
                    <video
                      src={media.cloudinaryUrl}
                      poster={media.thumbnailUrl || undefined}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full h-64 object-cover bg-black"
                    />
                  ) : (
                    <img
                      src={media.cloudinaryUrl}
                      alt={media.altText || media.caption || blog.title}
                      className="w-full h-64 object-cover"
                    />
                  )}
                  {media.caption && (
                    <figcaption className="px-4 py-2.5 text-xs text-[var(--text-muted)] italic border-t border-[var(--border)]">
                      {media.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* Tags & Social Share Footer */}
        <footer className="max-w-3xl mx-auto pt-6 border-t border-[var(--border)] space-y-6">
          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Tag className="w-4 h-4 text-[var(--gold-text)] mr-1" />
              {tags.map((tag) => (
                <span
                  key={tag.id || tag.slug || tag.name}
                  className="px-3 py-1 rounded-full text-xs bg-[var(--surface-raised)] text-[var(--text-secondary)] border border-[var(--border)]"
                >
                  #{tag.name}
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)]">
            <BlogShareButtons title={blog.title} url={`${SITE_URL}/blogs/${blog.slug}`} />
            <Link
              href="/blogs"
              className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.16em] font-semibold text-[var(--text-heading)] hover:text-[var(--gold-text)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All Journal Stories
            </Link>
          </div>
        </footer>
      </article>

      {/* Related Articles */}
      {relatedBlogs && relatedBlogs.length > 0 && (
        <section className="border-t border-[var(--border)] bg-[var(--surface)] py-14 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto space-y-8">
            <h2 className="font-[var(--serif)] text-2xl sm:text-3xl font-semibold text-[var(--text-heading)] text-center">
              Continue Reading
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {relatedBlogs.map((rel) => {
                const cover = rel.heroBannerUrl || rel.featuredMediaUrl;
                const isVideo =
                  !rel.heroBannerUrl &&
                  (rel.mediaType === 'video' || /\.(mp4|webm)(\?|$)/i.test(cover || ''));
                return (
                  <Link
                    key={rel.id}
                    href={`/blogs/${rel.slug}`}
                    className="group rounded-2xl overflow-hidden bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--gold)] transition-all flex flex-col"
                  >
                    <div className="aspect-[16/10] bg-[var(--surface-raised)] overflow-hidden">
                      {cover &&
                        (isVideo ? (
                          <video src={cover} muted playsInline className="w-full h-full object-cover bg-black" />
                        ) : (
                          <img
                            src={cover}
                            alt={rel.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ))}
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1.5">
                        {rel.category?.name && (
                          <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[var(--accent)]">
                            {rel.category.name}
                          </span>
                        )}
                        <h3 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)] group-hover:text-[var(--gold-text)] line-clamp-2">
                          {rel.title}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                          {rel.shortDescription}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--text-heading)]">
                        Read Article
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
