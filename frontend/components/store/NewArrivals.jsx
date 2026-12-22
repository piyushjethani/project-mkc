'use client';

import Link from 'next/link';
import ProductCard from './ProductCard';

export default function NewArrivals({ products = [], error = false }) {
  const displayProducts = Array.isArray(products) ? products.slice(0, 4) : [];

  return (
    <section
      id="new"
      data-testid="new-arrivals-section"
      className="py-[clamp(56px,9vw,112px)] px-4 sm:px-8 lg:px-14 bg-[#ffffff] border-t border-[var(--line)] transition-colors duration-300"
    >
      <div className="max-w-7xl mx-auto">
        {/* Centered Serif Heading */}
        <div className="text-center rv">
          <h2 className="font-serif text-[clamp(28px,4vw,44px)] font-normal tracking-[0.02em] text-[var(--ink)]">
            New Arrivals
          </h2>
          <p className="max-w-[46ch] mx-auto mt-3 text-[var(--mute)] text-sm sm:text-[15px] font-light">
            The latest couture drops curated for the modern Indian woman.
          </p>
        </div>

        {/* Product Grid (.grid) — max 4 on homepage: 4 cols desktop, 2 cols tablet & mobile */}
        {error ? (
          <div className="mt-11 rounded-2xl border border-[var(--line)] bg-[var(--soft)]/40 px-6 py-10 text-center">
            <p className="text-sm text-[var(--mute)]">
              Unable to load the latest arrivals right now. Please explore the full catalog below.
            </p>
          </div>
        ) : displayProducts.length === 0 ? (
          <div className="mt-11 rounded-2xl border border-[var(--line)] bg-[var(--soft)]/40 px-6 py-10 text-center">
            <p className="text-sm text-[var(--mute)]">
              No new arrivals available right now. Check back soon for our latest drops.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 sm:gap-x-4 gap-y-8 sm:gap-y-10 mt-11">
            {displayProducts.map((product) => (
              <ProductCard key={product.listingKey || product.id} product={product} />
            ))}
          </div>
        )}

        {/* Centered Sharp Editorial Button */}
        <div className="mt-14 text-center rv">
          <Link href="/new-arrivals" className="atelier-btn">
            View All New Arrivals
          </Link>
        </div>
      </div>
    </section>
  );
}
