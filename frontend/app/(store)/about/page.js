import Link from 'next/link';
import AboutPageRenderer from '@/components/about/AboutPageRenderer';
import { fetchPublicAboutSSR } from '@/services/about.service';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://muskancollection.in';

export async function generateMetadata() {
  const data = await fetchPublicAboutSSR();
  const seo = data?.seo;

  const title = seo?.metaTitle || 'About Us | Muskan Collection — Founded by Piyush Jethani';
  const description =
    seo?.metaDescription ||
    'Discover the story of Muskan Collection, trusted Indian ethnic and luxury bridal wear boutique since 2015 founded by Piyush Jethani.';
  const canonicalPath = seo?.canonicalUrl || '/about';
  const canonical = canonicalPath.startsWith('http')
    ? canonicalPath
    : `${SITE_URL}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: 'Muskan Collection',
      type: 'website',
      ...(seo?.ogImageUrl ? { images: [{ url: seo.ogImageUrl, alt: title }] } : {}),
    },
    twitter: {
      card: seo?.ogImageUrl ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(seo?.ogImageUrl ? { images: [seo.ogImageUrl] } : {}),
    },
  };
}

export default async function AboutUsPage() {
  const data = await fetchPublicAboutSSR();

  const sections = data?.sections || [];
  const pillars = data?.pillars || [];
  const milestones = data?.milestones || [];
  const brandValues = data?.brandValues || [];
  const media = data?.media || [];

  return (
    <div className="bg-[var(--bg)] text-[var(--text-body)] min-h-screen py-10 sm:py-14 pb-24 lg:pb-14 transition-colors duration-300">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 font-medium"
        >
          <Link href="/" className="hover:text-[var(--text-primary)] transition-colors">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <span className="mc-gold-text font-semibold">About Us</span>
        </nav>

        {sections.length > 0 ? (
          <AboutPageRenderer
            sections={sections}
            pillars={pillars}
            milestones={milestones}
            brandValues={brandValues}
            media={media}
            isPreview={false}
          />
        ) : (
          <div className="py-16 text-center rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-8 space-y-3">
            <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[var(--text-heading)]">
              Elegance in Every Thread
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-xl mx-auto">
              Muskan Collection — Handcrafted Indian Ethnic &amp; Bridal Couture. Content is loading from the boutique studio.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
