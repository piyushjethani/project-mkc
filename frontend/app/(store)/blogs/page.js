import BlogListingView from '@/components/store/BlogListingView';
import { fetchPublicBlogsSSR, fetchPublicBlogCategoriesSSR } from '@/services/blog.service';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://muskancollection.in';

export const metadata = {
  title: 'Couture Journal & Fashion Blog | Muskan Collection',
  description:
    'Discover bridal lehenga lookbooks, saree draping guides, handloom couture stories, and seasonal styling inspiration from Muskan Collection.',
  alternates: {
    canonical: `${SITE_URL}/blogs`,
  },
  openGraph: {
    title: 'Couture Journal & Fashion Blog | Muskan Collection',
    description:
      'Bridal lookbooks, ethnic fashion trends, styling tips, and craft stories by Muskan Collection.',
    url: `${SITE_URL}/blogs`,
    siteName: 'Muskan Collection',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Couture Journal & Fashion Blog | Muskan Collection',
    description:
      'Explore Indian bridal trends, festive styling guides, and lookbooks from Muskan Collection.',
  },
};

export default async function PublicBlogsPage() {
  const [blogData, categories] = await Promise.all([
    fetchPublicBlogsSSR({ page: 1, limit: 9 }),
    fetchPublicBlogCategoriesSSR(),
  ]);

  return (
    <BlogListingView
      initialBlogs={blogData.blogs}
      initialFeatured={blogData.featuredBlog}
      initialMeta={blogData.meta}
      categories={categories}
    />
  );
}
