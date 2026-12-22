'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const CATEGORY_FILTERS = [
  { id: 'all', label: 'All Categories' },
  { id: 'bridal', label: 'Bridal' },
  { id: 'festive', label: 'Festive' },
  { id: 'contemporary', label: 'Contemporary' },
];

const DEFAULT_CATEGORY_IMAGE =
  'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&q=85';

const FALLBACK_DESCRIPTIONS = {
  lehengas: 'Zardozi bridal & festive silhouettes',
  sarees: 'Banarasi silk & heirloom drapes',
  'kurta-sets': 'Handcrafted ready-to-wear ensembles',
  suits: 'Embroidered regal stitched suits',
  gowns: 'Evening couture & flowing drapes',
  'western-wear': 'Contemporary silhouettes with craft accents',
  bridal: 'Heirloom bridal couture crafted for celebrations',
};

const FILTER_MATCHERS = {
  bridal: /bridal|lehenga|saree|gown|wedding|zardozi|heirloom|trousseau/i,
  festive: /festive|lehenga|saree|kurta|suit|anarkali|silk|banarasi|embroid|resham|dupatta|dhupata|celebrat/i,
  contemporary: /contemporary|western|gown|indo-western|chic|modern|fusion|kurta|co-ord|dress/i,
};

function matchesCollectionFilter(category, filterId) {
  if (filterId === 'all') return true;
  const pattern = FILTER_MATCHERS[filterId];
  if (!pattern) return true;
  const haystack = `${category.slug || ''} ${category.name || ''} ${category.description || ''}`;
  return pattern.test(haystack);
}

function getDesignCount(category) {
  return Number(category?._count?.products ?? 0);
}

function CategoryEditorialCard({ category, index = 0, featured = false }) {
  const designCount = getDesignCount(category);
  const imageSrc = category.image || DEFAULT_CATEGORY_IMAGE;
  const description =
    category.description ||
    FALLBACK_DESCRIPTIONS[category.slug] ||
    'Handcrafted silhouettes crafted for celebrations';

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{
        duration: 0.5,
        delay: Math.min(index * 0.06, 0.3),
        ease: [0.22, 1, 0.36, 1],
      }}
      className={featured ? 'col-span-2 sm:col-span-1' : 'col-span-1'}
    >
      <Link
        href={`/category/${category.slug}`}
        aria-label={`${category.name} — ${designCount} ${designCount === 1 ? 'design' : 'designs'}`}
        className={`group relative flex flex-col justify-end overflow-hidden rounded-[12px] border border-black/10 dark:border-white/10 bg-[#1B1714] shadow-[0_8px_24px_-12px_rgba(17,17,17,0.22)] transition-all duration-500 hover:-translate-y-0.5 hover:border-[#D4AF37]/60 hover:shadow-[0_20px_42px_-16px_rgba(17,17,17,0.38)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
          featured ? 'aspect-[16/10] sm:aspect-[3/2]' : 'aspect-[3/4]'
        }`}
      >
        <Image
          src={imageSrc}
          alt={`${category.name} fashion collection`}
          fill
          unoptimized={imageSrc.startsWith('/uploads')}
          className="object-cover object-top transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
          sizes={
            featured
              ? '(max-width: 639px) 100vw, 50vw'
              : '(max-width: 1023px) 50vw, 25vw'
          }
        />

        {/* Base & hover gradient scrims for high-contrast editorial legibility */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/5 transition-opacity duration-500"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/15 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        />

        {/* Bottom text & circular arrow row */}
        <div
          className={`relative z-10 mt-auto flex w-full items-end justify-between gap-3 ${
            featured ? 'p-5 sm:p-6 lg:p-7' : 'p-4 sm:p-5 lg:p-6'
          }`}
        >
          <div className="min-w-0 text-left">
            <span className="block text-[10px] sm:text-[11px] font-medium tracking-[0.18em] uppercase text-white/85 mb-1">
              {designCount} {designCount === 1 ? 'DESIGN' : 'DESIGNS'}
            </span>
            <h3
              className={`font-serif font-normal text-white leading-[1.06] tracking-[0.01em] transition-colors duration-300 group-hover:text-[#F6E299] truncate ${
                featured
                  ? 'text-[26px] sm:text-[32px] lg:text-[38px]'
                  : 'text-[19px] sm:text-[23px] lg:text-[26px]'
              }`}
            >
              {category.name}
            </h3>
            <p
              className={`mt-1 text-white/80 font-light leading-snug ${
                featured
                  ? 'text-xs sm:text-[13.5px] line-clamp-2'
                  : 'text-[11px] sm:text-xs line-clamp-1'
              }`}
            >
              {description}
            </p>
          </div>

          <span
            aria-hidden="true"
            className="flex h-8 w-8 sm:h-9 sm:w-9 lg:h-10 lg:w-10 shrink-0 items-center justify-center rounded-full border border-white/35 bg-white/15 text-white backdrop-blur-sm transition-all duration-300 ease-out group-hover:translate-x-1.5 group-hover:border-[#7A0D2E] group-hover:bg-[#7A0D2E] group-hover:text-white"
          >
            <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
          </span>
        </div>
      </Link>
    </motion.div>
  );
}

function CategoryGridSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-5 lg:space-y-6" aria-busy="true" aria-label="Loading categories">
      <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:gap-6">
        {[0, 1].map((item) => (
          <div
            key={item}
            className="col-span-2 sm:col-span-1 aspect-[16/10] sm:aspect-[3/2] rounded-[12px] bg-[var(--surface-raised)] animate-pulse border border-[var(--line)]"
          />
        ))}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="aspect-[3/4] rounded-[12px] bg-[var(--surface-raised)] animate-pulse border border-[var(--line)]"
          />
        ))}
      </div>
    </div>
  );
}

export default function ShopByCategory({ categories = [], isLoading = false }) {
  const [activeFilter, setActiveFilter] = useState('all');

  const curatedCategories = useMemo(() => {
    const valid = (Array.isArray(categories) ? categories : []).filter(
      (cat) => cat && (Boolean(cat.image) || getDesignCount(cat) > 0)
    );
    return [...valid].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [categories]);

  const filteredCategories = useMemo(() => {
    const matched = curatedCategories.filter((cat) =>
      matchesCollectionFilter(cat, activeFilter)
    );
    return activeFilter === 'all' ? matched.slice(0, 6) : matched;
  }, [curatedCategories, activeFilter]);

  const totalDesigns = useMemo(
    () => filteredCategories.reduce((sum, cat) => sum + getDesignCount(cat), 0),
    [filteredCategories]
  );

  const visibleCount = filteredCategories.length;
  const featuredRow = visibleCount >= 5 ? filteredCategories.slice(0, 2) : [];
  const gridRow = visibleCount >= 5 ? filteredCategories.slice(2) : filteredCategories;

  return (
    <section
      id="curated"
      className="py-[clamp(52px,7vw,96px)] px-4 sm:px-8 lg:px-14 bg-[#ffffff] border-t border-[var(--line)] transition-colors duration-300"
    >
      <div className="max-w-7xl mx-auto">
        {/* Section Editorial Header + Right Filter Controls */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6 mb-8 sm:mb-10"
        >
          <div className="min-w-0">
            <span className="block text-[11px] font-medium tracking-[0.22em] uppercase text-[var(--gold-text)] mb-2">
              CURATED COLLECTIONS
            </span>
            <h2 className="font-serif text-[clamp(30px,3.8vw,46px)] font-normal leading-[1.08] tracking-[0.01em] text-[var(--ink)]">
              Shop By Category
            </h2>
            <p className="mt-2.5 text-[var(--mute)] text-sm sm:text-[15.5px] font-light max-w-[48ch]">
              Discover timeless styles crafted for every occasion.
            </p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-2.5 min-w-0">
            <div
              role="tablist"
              aria-label="Filter categories by collection"
              className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto max-w-full pb-1 -mx-1 px-1"
            >
              {CATEGORY_FILTERS.map((filter) => {
                const isActive = activeFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveFilter(filter.id)}
                    className={`relative shrink-0 rounded-full px-4 sm:px-5 py-2 text-xs sm:text-[13px] font-medium tracking-[0.02em] border transition-colors duration-250 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                      isActive
                        ? 'text-white border-[#7A0D2E]'
                        : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)] hover:border-[#7A0D2E]/45 hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="shop-category-filter-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#7A0D2E] shadow-sm"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 whitespace-nowrap">{filter.label}</span>
                  </button>
                );
              })}
            </div>

            {!isLoading && (
              <p className="text-xs tracking-[0.04em] text-[var(--mute)]">
                Showing {visibleCount} {visibleCount === 1 ? 'category' : 'categories'} ·{' '}
                {totalDesigns} {totalDesigns === 1 ? 'design' : 'designs'}
              </p>
            )}
          </div>
        </motion.div>

        {/* Loading, Empty, or Filtered 2-Row Editorial Grid */}
        {isLoading ? (
          <CategoryGridSkeleton />
        ) : filteredCategories.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--line)] bg-[var(--surface)] px-6 py-12 text-center">
            <p className="font-serif text-xl text-[var(--ink)]">
              No categories match this collection filter yet.
            </p>
            <p className="mt-1.5 text-sm text-[var(--mute)]">
              Explore all curated categories across our couture atelier.
            </p>
            {activeFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setActiveFilter('all')}
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#7A0D2E] px-5 py-2 text-xs font-medium uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#5E0923]"
              >
                View All Categories
              </button>
            )}
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeFilter}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4 sm:space-y-5 lg:space-y-6"
            >
              {featuredRow.length > 0 && (
                <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:gap-6">
                  {featuredRow.map((cat, idx) => (
                    <CategoryEditorialCard
                      key={cat.id}
                      category={cat}
                      index={idx}
                      featured
                    />
                  ))}
                </div>
              )}

              {gridRow.length > 0 && (
                <div
                  className={`grid gap-3.5 sm:gap-5 lg:gap-6 ${
                    gridRow.length <= 2
                      ? 'grid-cols-2'
                      : gridRow.length === 3
                        ? 'grid-cols-2 lg:grid-cols-3'
                        : 'grid-cols-2 lg:grid-cols-4'
                  }`}
                >
                  {gridRow.map((cat, idx) => (
                    <CategoryEditorialCard
                      key={cat.id}
                      category={cat}
                      index={featuredRow.length + idx}
                      featured={gridRow.length <= 2}
                    />
                  ))}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}
