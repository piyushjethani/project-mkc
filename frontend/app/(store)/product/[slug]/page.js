import { notFound } from 'next/navigation';
import ProductDetailView from '@/components/store/ProductDetailView';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
  try {
    const res = await fetch(`${apiUrl}/products/${params.slug}`, { cache: 'no-store' });
    if (!res.ok) return { title: 'Product | Muskan Collection' };
    const data = await res.json();
    const product = data?.data;
    const activeColorMeta = product?.colorVariants?.find(
      (cv) => cv.colorId === product?.initialColorId
    );
    const titleText = activeColorMeta?.title || product?.name || 'Design';
    const descText =
      activeColorMeta?.shortDescription ||
      product?.shortDescription ||
      `Shop ${titleText} handcrafted in pure luxury fabric at Muskan Collection.`;
    const ogImg = activeColorMeta?.primaryImage || product?.images?.[0]?.url;

    return {
      title: `${titleText} | Muskan Collection`,
      description: descText,
      openGraph: {
        title: titleText,
        description: descText,
        images: ogImg ? [ogImg] : [],
      },
    };
  } catch (e) {
    return { title: 'Product | Muskan Collection' };
  }
}

export default async function ProductPage({ params, searchParams }) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
  const { slug } = params;
  const colorQuery = searchParams?.color ? `?color=${encodeURIComponent(searchParams.color)}` : '';

  const res = await fetch(`${apiUrl}/products/${slug}${colorQuery}`, { cache: 'no-store' });
  if (!res.ok) {
    notFound();
  }

  const data = await res.json();
  const product = data?.data;

  if (!product) {
    notFound();
  }

  return <ProductDetailView product={product} />;
}
