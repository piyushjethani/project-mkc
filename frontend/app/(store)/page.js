import HeroSlider from '@/components/store/HeroSlider';
import InMCSection from '@/components/store/InMCSection';
import TrendingNowSection from '@/components/store/TrendingNowSection';
import WeddingEditSection from '@/components/store/WeddingEditSection';
import OurBestsellerSection from '@/components/store/OurBestsellerSection';
import TrustStrip from '@/components/store/TrustStrip';
import ShopByCategory from '@/components/store/ShopByCategory';
import FestivalSpecial from '@/components/store/FestivalSpecial';
import NewArrivals from '@/components/store/NewArrivals';
import UpcomingVideoSection from '@/components/store/UpcomingVideoSection';
import VideoShowcase from '@/components/store/VideoShowcase';

export const dynamic = 'force-dynamic';

async function getHomeData() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

  try {
    const [bannersRes, celebrityLooksRes, settingsRes, categoriesRes, festivalsRes, newArrivalsRes, upcomingVideosRes, videosRes, homepageRes] =
      await Promise.allSettled([
        fetch(`${apiUrl}/banners`, { cache: 'no-store' }),
        fetch(`${apiUrl}/celebrity-looks`, { cache: 'no-store' }),
        fetch(`${apiUrl}/settings`, { cache: 'no-store' }),
        fetch(`${apiUrl}/categories`, { cache: 'no-store' }),
        fetch(`${apiUrl}/festivals`, { cache: 'no-store' }),
        fetch(`${apiUrl}/products?sort=newest&limit=4`, { cache: 'no-store' }),
        fetch(`${apiUrl}/upcoming-videos`, { cache: 'no-store' }),
        fetch(`${apiUrl}/videos`, { cache: 'no-store' }),
        fetch(`${apiUrl}/homepage-sections`, { cache: 'no-store' }),
      ]);

    const banners = bannersRes.status === 'fulfilled' && bannersRes.value.ok
      ? (await bannersRes.value.json()).data
      : [];

    const celebrityLooks = celebrityLooksRes.status === 'fulfilled' && celebrityLooksRes.value.ok
      ? (await celebrityLooksRes.value.json()).data
      : [];

    const settings = settingsRes.status === 'fulfilled' && settingsRes.value.ok
      ? (await settingsRes.value.json()).data
      : null;

    const categories = categoriesRes.status === 'fulfilled' && categoriesRes.value.ok
      ? (await categoriesRes.value.json()).data
      : [];

    const festivals = festivalsRes.status === 'fulfilled' && festivalsRes.value.ok
      ? (await festivalsRes.value.json()).data
      : [];

    const newArrivalsOk = newArrivalsRes.status === 'fulfilled' && newArrivalsRes.value.ok;
    const newArrivals = newArrivalsOk
      ? (await newArrivalsRes.value.json()).data
      : [];
    const newArrivalsError = !newArrivalsOk;

    const upcomingVideos = upcomingVideosRes.status === 'fulfilled' && upcomingVideosRes.value.ok
      ? (await upcomingVideosRes.value.json()).data
      : [];

    const videos = videosRes.status === 'fulfilled' && videosRes.value.ok
      ? (await videosRes.value.json()).data
      : [];

    const homepageOk = homepageRes.status === 'fulfilled' && homepageRes.value.ok;
    const homepageSections = homepageOk
      ? (await homepageRes.value.json()).data
      : [];
    const homepageError = !homepageOk;

    return {
      banners,
      celebrityLooks,
      settings,
      categories,
      festivals,
      newArrivals,
      newArrivalsError,
      upcomingVideos,
      videos,
      homepageSections,
      homepageError,
    };
  } catch (error) {
    console.error('[Home] Failed to fetch homepage data:', error);
    return {
      banners: [],
      celebrityLooks: [],
      settings: null,
      categories: [],
      festivals: [],
      newArrivals: [],
      newArrivalsError: true,
      upcomingVideos: [],
      videos: [],
      homepageSections: [],
      homepageError: true,
    };
  }
}

export default async function HomePage() {
  const {
    banners,
    celebrityLooks,
    settings,
    categories,
    festivals,
    newArrivals,
    newArrivalsError,
    upcomingVideos,
    videos,
    homepageSections,
    homepageError,
  } = await getHomeData();

  const sectionsList = Array.isArray(homepageSections) ? homepageSections : [];
  const trendingSection = sectionsList.find((s) => s.sectionKey === 'TRENDING_NOW') || null;
  const weddingEditSection = sectionsList.find((s) => s.sectionKey === 'WEDDING_EDIT') || null;
  const bestsellersSection = sectionsList.find((s) => s.sectionKey === 'BESTSELLERS') || null;

  return (
    <div className="flex flex-col w-full overflow-x-clip">
      {/* 1. Hero Banner Slider */}
      <HeroSlider banners={banners} />

      {/* 2. Trust Strip */}
      <TrustStrip items={settings?.trustStrip} />

      {/* 3. In MC (Seen on Icons) Editorial Carousel */}
      <InMCSection looks={celebrityLooks} />

      {/* 4. New Arrivals (Max 4 latest products by createdAt) */}
      <NewArrivals products={newArrivals} error={newArrivalsError} />

      {/* 5. Trending Now */}
      {trendingSection && <TrendingNowSection section={trendingSection} />}

      {/* 6. The Wedding Edit (#FFFFFF background) */}
      {weddingEditSection && <WeddingEditSection section={weddingEditSection} />}

      {/* 7. Our Bestsellers (Immediately after The Wedding Edit, max 4 products) */}
      {(bestsellersSection || homepageError) && (
        <OurBestsellerSection section={bestsellersSection} error={homepageError} />
      )}

      {/* 8. Shop By Category (Arch Tiles) */}
      <ShopByCategory categories={categories} />

      {/* 9. Festival Special Edits */}
      <FestivalSpecial festivals={festivals} />

      {/* 10. Upcoming Collection Runway Video */}
      <UpcomingVideoSection videos={upcomingVideos} />

      {/* 11. Video Showcase */}
      <VideoShowcase videos={videos} />
    </div>
  );
}
