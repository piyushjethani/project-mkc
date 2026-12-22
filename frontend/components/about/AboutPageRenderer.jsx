'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  Heart,
  ShieldCheck,
  Truck,
  Award,
  Crown,
  Gem,
  Scissors,
  CheckCircle2,
  MessageCircle,
  Star,
  Layers,
  ArrowRight,
  X,
  Film,
  Maximize2,
} from 'lucide-react';

export const ABOUT_ICON_MAP = {
  Sparkles,
  Heart,
  ShieldCheck,
  Truck,
  Award,
  Crown,
  Gem,
  Scissors,
  CheckCircle2,
  MessageCircle,
  Star,
  Layers,
};

export function AboutDynamicIcon({ name = 'Sparkles', className = 'w-5 h-5' }) {
  const IconComp = ABOUT_ICON_MAP[name] || Sparkles;
  return <IconComp className={className} />;
}

function getSectionContainerClass(bgColor = 'default') {
  switch (bgColor) {
    case 'surface':
      return 'bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 sm:p-10 lg:p-12 shadow-sm';
    case 'raised':
      return 'bg-[var(--surface-raised)] border border-[var(--gold)]/35 rounded-3xl p-6 sm:p-10 lg:p-12 shadow-lg';
    case 'dark_couture':
      return 'bg-[#0A0908] text-[#F5F1EA] border border-[rgba(212,175,55,0.28)] rounded-3xl p-6 sm:p-10 lg:p-12 shadow-xl';
    case 'gold_tint':
      return 'bg-gradient-to-br from-[var(--surface-raised)] via-[var(--surface)] to-[var(--surface-raised)] border border-[var(--gold)]/45 rounded-3xl p-6 sm:p-10 lg:p-12 shadow-md';
    default:
      return '';
  }
}

function getAlignClass(align = 'center') {
  if (align === 'left') return 'text-left items-start';
  if (align === 'right') return 'text-right items-end';
  return 'text-center items-center';
}

export default function AboutPageRenderer({
  sections = [],
  pillars = [],
  milestones = [],
  brandValues = [],
  media = [],
  isPreview = false,
}) {
  const [lightboxItem, setLightboxItem] = useState(null);

  const visibleSections = isPreview
    ? sections
    : sections.filter((s) => s.isActive && s.status === 'published');

  const getSectionMedia = (section) => {
    const attached = Array.isArray(section.mediaItems) ? section.mediaItems : [];
    if (attached.length > 0) return attached;
    if (section.sectionType === 'media_gallery') {
      return media.filter((m) => m.category === 'gallery' || !m.sectionId);
    }
    if (section.sectionType === 'behind_the_scenes') {
      return media.filter((m) => m.category === 'behind_the_scenes');
    }
    return [];
  };

  const renderSectionContent = (section) => {
    const content = section.content && typeof section.content === 'object' ? section.content : {};
    const sectionMedia = getSectionMedia(section);
    const primaryImage = content.imageUrl || sectionMedia.find((m) => m.mediaType === 'image')?.mediaUrl;
    const primaryVideo = content.videoUrl || sectionMedia.find((m) => m.mediaType === 'video')?.mediaUrl;
    const alignClass = getAlignClass(section.textAlignment);
    const isDarkBox = section.backgroundColor === 'dark_couture';
    const headingColor = isDarkBox ? 'text-white' : 'text-[var(--text-heading)]';
    const subheadingColor = isDarkBox ? 'mc-gold-text-luminous' : 'mc-gold-text';
    const bodyColor = isDarkBox ? 'text-[#D6CFC4]' : 'text-[var(--text-secondary)]';
    const mutedColor = isDarkBox ? 'text-[#BDB5A8]' : 'text-[var(--text-muted)]';
    const underlineAlign =
      section.textAlignment === 'right'
        ? 'mc-gold-underline mc-gold-underline-right'
        : section.textAlignment === 'left'
        ? 'mc-gold-underline'
        : 'mc-gold-underline mc-gold-underline-center';

    // 1. HERO BRAND INTRODUCTION
    if (section.sectionType === 'hero') {
      const hasBgMedia = Boolean(primaryImage || primaryVideo);
      return (
        <section
          className={`relative overflow-hidden ${
            hasBgMedia
              ? 'rounded-3xl border border-[var(--border)] py-14 sm:py-20 px-6 sm:px-10 text-white bg-[#0A0908]'
              : getSectionContainerClass(section.backgroundColor)
          }`}
        >
          {primaryVideo ? (
            <>
              <video
                src={primaryVideo}
                autoPlay
                muted
                loop
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-40"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/45 to-black/60" />
            </>
          ) : primaryImage ? (
            <>
              <img
                src={primaryImage}
                alt={section.title}
                className="absolute inset-0 w-full h-full object-cover opacity-40"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/45 to-black/60" />
            </>
          ) : null}

          <div
            className={`relative z-10 max-w-3xl ${
              section.textAlignment === 'center' ? 'mx-auto text-center' : alignClass
            }`}
          >
            {section.subtitle && (
              <div
                className={`flex items-center gap-3 mb-3 ${
                  section.textAlignment === 'center' ? 'justify-center' : ''
                }`}
              >
                <span className="mc-gold-rule w-8 sm:w-12" />
                <span
                  className={`text-xs font-semibold tracking-[0.18em] uppercase ${
                    hasBgMedia ? 'mc-gold-text-luminous' : subheadingColor
                  }`}
                >
                  {section.subtitle}
                </span>
                <span className="mc-gold-rule w-8 sm:w-12" />
              </div>
            )}
            <h1
              className={`font-serif text-3xl sm:text-5xl font-semibold tracking-tight ${underlineAlign} ${
                hasBgMedia ? 'text-white' : headingColor
              }`}
            >
              {section.title}
            </h1>
            {section.shortDescription && (
              <p
                className={`text-sm sm:text-base mt-4 leading-[1.7] font-normal ${
                  hasBgMedia ? 'text-[#F5F1EA]/90' : bodyColor
                }`}
              >
                {section.shortDescription}
              </p>
            )}
            {section.detailedDescription && (
              <p
                className={`text-sm mt-3 leading-[1.7] ${
                  hasBgMedia ? 'text-[#D6CFC4]' : mutedColor
                }`}
              >
                {section.detailedDescription}
              </p>
            )}
          </div>
        </section>
      );
    }

    // 2. FOUNDER'S VISION (preserves exact primary reference design!)
    if (section.sectionType === 'founder_vision') {
      const paragraphs = Array.isArray(content.paragraphs) && content.paragraphs.length > 0
        ? content.paragraphs
        : [section.shortDescription, section.detailedDescription].filter(Boolean);
      const isRightMedia = section.layoutType === 'image_right';

      return (
        <section
          className={`${getSectionContainerClass(
            section.backgroundColor === 'default' ? 'surface' : section.backgroundColor
          )} relative overflow-hidden`}
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            {section.layoutType !== 'text_only' && (primaryImage || primaryVideo) && (
              <div
                className={`md:col-span-5 relative aspect-[3/4] rounded-2xl overflow-hidden bg-[var(--surface-raised)] border border-[var(--border)] shadow-md ${
                  isRightMedia ? 'md:order-2' : ''
                }`}
              >
                {primaryVideo && section.layoutType === 'full_width_video' ? (
                  <video src={primaryVideo} controls playsInline className="w-full h-full object-cover bg-black" />
                ) : (
                  <img
                    src={primaryImage || primaryVideo}
                    alt={content.imageCaption || section.title}
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none" />
                {(content.imageBadge || content.imageCaption) && (
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    {content.imageBadge && (
                      <span className="text-xs uppercase tracking-[0.14em] font-semibold mc-gold-text-luminous block">
                        {content.imageBadge}
                      </span>
                    )}
                    {content.imageCaption && (
                      <p className="font-serif text-lg font-semibold text-white mt-0.5">
                        {content.imageCaption}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            <div
              className={`${
                section.layoutType === 'text_only' || (!primaryImage && !primaryVideo)
                  ? 'md:col-span-12'
                  : 'md:col-span-7'
              } space-y-5 ${isRightMedia ? 'md:order-1' : ''}`}
            >
              {section.subtitle && (
                <span className="mc-gold-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold uppercase tracking-[0.08em]">
                  <Award className="w-3.5 h-3.5 text-[#BA8F2C] shrink-0" />
                  <span className="mc-gold-text">{section.subtitle}</span>
                </span>
              )}

              <h2 className={`font-serif text-2xl sm:text-3xl font-semibold leading-snug mc-gold-underline ${headingColor}`}>
                {section.title}
              </h2>

              <div className={`space-y-4 text-sm leading-[1.7] ${bodyColor}`}>
                {paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}

                {content.quote && (
                  <blockquote className="italic font-serif font-medium text-lg leading-relaxed pt-2 pl-4 mc-gold-quote-border">
                    <span className="mc-gold-text">&ldquo;{content.quote}&rdquo;</span>
                  </blockquote>
                )}

                {(content.founderName || content.founderDesignation) && (
                  <p className={`font-semibold text-xs uppercase tracking-[0.14em] ${headingColor}`}>
                    — {content.founderName || 'Piyush Jethani'}
                    {content.founderDesignation ? `, ${content.founderDesignation}` : ''}
                    {content.estYear ? ` · Est. ${content.estYear}` : ''}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 3. BRAND STORY / OUR JOURNEY TIMELINE
    if (section.sectionType === 'brand_story' || section.layoutType === 'timeline') {
      const list = milestones.filter((m) => !m.sectionId || m.sectionId === section.id);
      return (
        <section className={`${getSectionContainerClass(section.backgroundColor)} space-y-10`}>
          <div className={`max-w-2xl ${section.textAlignment === 'center' ? 'mx-auto text-center' : alignClass}`}>
            {section.subtitle && (
              <span className={`text-xs uppercase tracking-[0.2em] font-semibold block mb-2 ${subheadingColor}`}>
                {section.subtitle}
              </span>
            )}
            <h2 className={`font-serif text-2xl sm:text-4xl font-semibold ${underlineAlign} ${headingColor}`}>
              {section.title}
            </h2>
            {section.shortDescription && (
              <p className={`text-sm mt-2 leading-relaxed ${mutedColor}`}>{section.shortDescription}</p>
            )}
          </div>

          {list.length > 0 && (
            <div className="relative space-y-6 before:hidden md:before:block before:absolute before:left-1/2 before:top-2 before:bottom-2 before:w-px before:bg-gradient-to-b before:from-transparent before:via-[#C69B3A]/60 before:to-transparent">
              {list.map((m, idx) => {
                const isEven = idx % 2 === 0;
                return (
                  <div key={m.id || idx} className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center relative">
                    <div
                      className={`md:col-span-5 ${
                        isEven ? 'md:text-right md:pr-6' : 'md:col-start-8 md:pl-6'
                      }`}
                    >
                      <div className="mc-gold-card p-5 sm:p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm space-y-2.5 text-left">
                        <span className="mc-gold-pill inline-block px-3 py-0.5 rounded-full text-xs font-semibold uppercase tracking-widest">
                          <span className="mc-gold-text">{m.year}</span>
                        </span>
                        <h3 className="font-serif text-xl font-semibold text-[var(--text-heading)]">
                          {m.title}
                        </h3>
                        {m.subtitle && (
                          <p className="text-xs font-medium text-[var(--accent)] uppercase tracking-wider">
                            {m.subtitle}
                          </p>
                        )}
                        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                          {m.description}
                        </p>
                        {m.videoUrl ? (
                          <video
                            src={m.videoUrl}
                            controls
                            playsInline
                            preload="metadata"
                            className="w-full h-44 rounded-xl object-cover bg-black mt-2"
                          />
                        ) : m.imageUrl ? (
                          <img
                            src={m.imageUrl}
                            alt={m.title}
                            className="w-full h-44 rounded-xl object-cover mt-2 border border-[var(--border)]"
                          />
                        ) : null}
                      </div>
                    </div>

                    <div className="hidden md:flex md:col-span-2 md:col-start-6 justify-center">
                      <span className="mc-gold-dot w-4 h-4 rounded-full" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      );
    }

    // 4. FOUR PILLARS
    if (section.sectionType === 'pillars') {
      const list = pillars.filter((p) => !p.sectionId || p.sectionId === section.id);
      return (
        <section className={`${getSectionContainerClass(section.backgroundColor)} space-y-10`}>
          <div className={section.textAlignment === 'center' ? 'text-center' : alignClass}>
            {section.subtitle && (
              <span className={`text-xs uppercase tracking-[0.2em] font-semibold block mb-1.5 ${subheadingColor}`}>
                {section.subtitle}
              </span>
            )}
            <h2 className={`font-serif text-2xl sm:text-3xl font-semibold ${underlineAlign} ${headingColor}`}>
              {section.title}
            </h2>
            {section.shortDescription && (
              <p className={`text-xs sm:text-sm mt-2 ${mutedColor}`}>{section.shortDescription}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {list.map((pillar) => (
              <div
                key={pillar.id}
                className="mc-gold-card relative overflow-hidden bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border)] text-center space-y-3 shadow-sm"
              >
                {pillar.bgImageUrl && (
                  <img
                    src={pillar.bgImageUrl}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover opacity-10 pointer-events-none"
                  />
                )}
                <div className="relative z-10 space-y-3">
                  {pillar.imageUrl ? (
                    <div className="w-14 h-14 rounded-xl overflow-hidden border border-[var(--border)] mx-auto">
                      <img src={pillar.imageUrl} alt={pillar.title} className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="mc-gold-icon-box w-12 h-12 rounded-xl border flex items-center justify-center mx-auto">
                      <AboutDynamicIcon name={pillar.iconName} className="w-5 h-5" />
                    </div>
                  )}
                  <h3 className="font-serif text-lg font-semibold text-[var(--text-heading-sub)]">
                    {pillar.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-[1.6]">
                    {pillar.shortDescription}
                  </p>
                  {pillar.detailedDescription && (
                    <p className="text-xs text-[var(--text-muted)] pt-1 border-t border-[var(--border)]/60">
                      {pillar.detailedDescription}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    // 5. BRAND VALUES / WHY CHOOSE US
    if (section.sectionType === 'brand_values') {
      const list = brandValues.filter((v) => !v.sectionId || v.sectionId === section.id);
      return (
        <section className={`${getSectionContainerClass(section.backgroundColor)} space-y-8`}>
          <div className={section.textAlignment === 'center' ? 'text-center' : alignClass}>
            {section.subtitle && (
              <span className={`text-xs uppercase tracking-[0.2em] font-semibold block mb-1.5 ${subheadingColor}`}>
                {section.subtitle}
              </span>
            )}
            <h2 className={`font-serif text-2xl sm:text-3xl font-semibold ${underlineAlign} ${headingColor}`}>
              {section.title}
            </h2>
            {section.shortDescription && (
              <p className={`text-xs sm:text-sm mt-2 ${mutedColor}`}>{section.shortDescription}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {list.map((val) => (
              <div
                key={val.id}
                className="mc-gold-card p-5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] space-y-2.5"
              >
                <div className="flex items-center gap-3">
                  {val.imageUrl ? (
                    <img
                      src={val.imageUrl}
                      alt={val.title}
                      className="w-10 h-10 rounded-lg object-cover border border-[var(--border)] shrink-0"
                    />
                  ) : (
                    <div className="mc-gold-icon-box w-10 h-10 rounded-xl border flex items-center justify-center shrink-0">
                      <AboutDynamicIcon name={val.iconName} className="w-4 h-4" />
                    </div>
                  )}
                  <h3 className="font-serif text-lg font-semibold text-[var(--text-heading)] leading-snug">
                    {val.title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {val.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      );
    }

    // 6. FINAL BRAND STATEMENT
    if (section.sectionType === 'final_statement') {
      const hasMedia = Boolean(primaryImage || primaryVideo);
      return (
        <section
          className={`relative overflow-hidden rounded-3xl p-8 sm:p-12 text-center shadow-lg space-y-5 border border-[var(--gold)]/35 ${
            hasMedia ? 'bg-[#0A0908] text-white' : 'bg-[var(--surface-raised)]'
          }`}
        >
          {primaryVideo ? (
            <>
              <video
                src={primaryVideo}
                autoPlay
                muted
                loop
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
              <div className="absolute inset-0 bg-black/55" />
            </>
          ) : primaryImage ? (
            <>
              <img
                src={primaryImage}
                alt={section.title}
                className="absolute inset-0 w-full h-full object-cover opacity-30"
              />
              <div className="absolute inset-0 bg-black/55" />
            </>
          ) : null}

          <div className="relative z-10 space-y-5">
            {section.subtitle && (
              <span
                className={`text-xs uppercase tracking-[0.2em] font-semibold block ${
                  hasMedia ? 'mc-gold-text-luminous' : 'mc-gold-text'
                }`}
              >
                {section.subtitle}
              </span>
            )}
            <h2
              className={`font-serif text-2xl sm:text-4xl font-semibold mc-gold-underline mc-gold-underline-center ${
                hasMedia ? 'mc-gold-heading-luminous' : 'mc-gold-heading'
              }`}
            >
              {section.title}
            </h2>
            {section.shortDescription && (
              <p
                className={`text-sm sm:text-[15px] max-w-xl mx-auto leading-[1.65] ${
                  hasMedia ? 'text-[#F5F1EA]/90' : 'text-[var(--text-secondary)]'
                }`}
              >
                {section.shortDescription}
              </p>
            )}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
              <Link
                href={content.ctaPrimaryUrl || '/new-arrivals'}
                className="w-full sm:w-auto min-h-[44px] px-7 py-3 bg-[#C2185B] hover:bg-[#D81B6A] text-white text-xs font-semibold uppercase tracking-[0.14em] rounded-xl transition-all duration-200 flex items-center justify-center gap-2 shadow-md"
              >
                <span>{content.ctaPrimaryText || 'Explore New Arrivals'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
              {content.contactPageUrl && (
                <Link
                  href={content.contactPageUrl}
                  className="w-full sm:w-auto min-h-[44px] px-7 py-3 border border-[var(--gold)]/60 bg-[var(--surface)]/90 text-[var(--text-heading)] hover:border-[var(--gold)] text-xs font-semibold uppercase tracking-[0.14em] rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
                >
                  <span>Contact Us</span>
                </Link>
              )}
              {content.ctaSecondaryUrl && (
                <a
                  href={content.ctaSecondaryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto min-h-[44px] px-7 py-3 bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold uppercase tracking-[0.14em] rounded-xl transition-all duration-200 flex items-center justify-center gap-2 shadow-md"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{content.ctaSecondaryText || 'Book Styling Call'}</span>
                </a>
              )}
            </div>
          </div>
        </section>
      );
    }

    // 7. FLEXIBLE DYNAMIC SECTION BUILDER LAYOUTS
    // Handles: craftsmanship, behind_the_scenes, media_gallery, and ANY custom section across all 11 layout types
    const highlights = Array.isArray(content.highlights) ? content.highlights : [];
    const layout = section.layoutType || 'text_only';

    if (
      layout === 'image_gallery' ||
      layout === 'video_gallery' ||
      layout === 'image_video_combo'
    ) {
      const itemsToShow =
        layout === 'image_gallery'
          ? sectionMedia.filter((m) => m.mediaType === 'image')
          : layout === 'video_gallery'
            ? sectionMedia.filter((m) => m.mediaType === 'video')
            : sectionMedia;

      return (
        <section className={`${getSectionContainerClass(section.backgroundColor)} space-y-8`}>
          <div className={`max-w-3xl ${section.textAlignment === 'center' ? 'mx-auto text-center' : alignClass}`}>
            {section.subtitle && (
              <span className={`text-xs uppercase tracking-[0.2em] font-semibold block mb-1.5 ${subheadingColor}`}>
                {section.subtitle}
              </span>
            )}
            <h2 className={`font-serif text-2xl sm:text-4xl font-semibold ${underlineAlign} ${headingColor}`}>
              {section.title}
            </h2>
            {section.shortDescription && (
              <p className={`text-sm mt-2 leading-relaxed ${bodyColor}`}>{section.shortDescription}</p>
            )}
          </div>

          {itemsToShow.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {itemsToShow.map((m, idx) => (
                <figure
                  key={m.id || idx}
                  className="mc-gold-card group rounded-2xl overflow-hidden bg-[var(--surface)] border border-[var(--border)] shadow-sm flex flex-col"
                >
                  <div className="relative aspect-[4/3] bg-[var(--surface-raised)] overflow-hidden">
                    {m.mediaType === 'video' ? (
                      <video
                        src={m.mediaUrl}
                        poster={m.thumbnailUrl || undefined}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover bg-black"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setLightboxItem(m)}
                        className="w-full h-full relative block text-left"
                      >
                        <img
                          src={m.mediaUrl}
                          alt={m.altText || m.title || section.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <span className="absolute top-3 right-3 p-1.5 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <Maximize2 className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    )}
                    {m.mediaType === 'video' && (
                      <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/75 border border-[#D4AF37]/35 text-[10px] uppercase font-semibold">
                        <Film className="w-3 h-3 text-[#E6C766]" />
                        <span className="mc-gold-text-luminous">Video</span>
                      </span>
                    )}
                  </div>
                  {(m.title || m.caption) && (
                    <figcaption className="p-4 space-y-1 border-t border-[var(--border)]">
                      {m.title && (
                        <div className="font-serif text-base font-semibold text-[var(--text-heading)]">
                          {m.title}
                        </div>
                      )}
                      {m.caption && (
                        <div className="text-xs text-[var(--text-muted)] leading-relaxed">
                          {m.caption}
                        </div>
                      )}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          )}
        </section>
      );
    }

    if (layout === 'full_width_image' || layout === 'full_width_video') {
      return (
        <section className={`${getSectionContainerClass(section.backgroundColor)} space-y-6`}>
          <div className={`max-w-3xl ${section.textAlignment === 'center' ? 'mx-auto text-center' : alignClass}`}>
            {section.subtitle && (
              <span className={`text-xs uppercase tracking-[0.2em] font-semibold block mb-1.5 ${subheadingColor}`}>
                {section.subtitle}
              </span>
            )}
            <h2 className={`font-serif text-2xl sm:text-4xl font-semibold ${underlineAlign} ${headingColor}`}>
              {section.title}
            </h2>
            {section.shortDescription && (
              <p className={`text-sm mt-2 leading-relaxed ${bodyColor}`}>{section.shortDescription}</p>
            )}
          </div>

          {layout === 'full_width_video' && primaryVideo ? (
            <div className="rounded-2xl overflow-hidden border border-[var(--border)] bg-black">
              <video src={primaryVideo} controls playsInline className="w-full max-h-[560px] object-contain" />
            </div>
          ) : primaryImage ? (
            <div className="rounded-2xl overflow-hidden border border-[var(--border)]">
              <img src={primaryImage} alt={section.title} className="w-full max-h-[560px] object-cover" />
            </div>
          ) : null}

          {section.detailedDescription && (
            <p className={`text-sm max-w-3xl mx-auto leading-relaxed ${bodyColor}`}>
              {section.detailedDescription}
            </p>
          )}
        </section>
      );
    }

    // Default split or text_only
    const isMediaSplit = (layout === 'image_left' || layout === 'image_right') && (primaryImage || primaryVideo);
    const reverseOrder = layout === 'image_right';

    return (
      <section className={`${getSectionContainerClass(section.backgroundColor)}`}>
        <div
          className={`grid grid-cols-1 ${isMediaSplit ? 'md:grid-cols-12' : ''} gap-8 items-center`}
        >
          {isMediaSplit && (
            <div
              className={`md:col-span-5 rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface-raised)] aspect-[4/3] md:aspect-[4/5] ${
                reverseOrder ? 'md:order-2' : ''
              }`}
            >
              {primaryVideo && !primaryImage ? (
                <video src={primaryVideo} controls playsInline className="w-full h-full object-cover bg-black" />
              ) : (
                <img src={primaryImage} alt={section.title} className="w-full h-full object-cover" />
              )}
            </div>
          )}

          <div
            className={`${isMediaSplit ? 'md:col-span-7' : 'max-w-3xl mx-auto'} space-y-4 ${
              !isMediaSplit && section.textAlignment === 'center' ? 'text-center' : ''
            } ${reverseOrder ? 'md:order-1' : ''}`}
          >
            {section.subtitle && (
              <span className={`text-xs uppercase tracking-[0.2em] font-semibold block ${subheadingColor}`}>
                {section.subtitle}
              </span>
            )}
            <h2
              className={`font-serif text-2xl sm:text-4xl font-semibold ${
                !isMediaSplit && section.textAlignment === 'center'
                  ? 'mc-gold-underline mc-gold-underline-center'
                  : 'mc-gold-underline'
              } ${headingColor}`}
            >
              {section.title}
            </h2>
            {section.shortDescription && (
              <p className={`text-sm sm:text-base leading-[1.7] ${bodyColor}`}>
                {section.shortDescription}
              </p>
            )}
            {section.detailedDescription && (
              <p className={`text-sm leading-[1.7] ${mutedColor}`}>{section.detailedDescription}</p>
            )}
            {highlights.length > 0 && (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 text-left">
                {highlights.map((h, i) => (
                  <li
                    key={i}
                    className="mc-gold-card flex items-center gap-2 text-xs sm:text-sm text-[var(--text-heading)] bg-[var(--bg)] border border-[var(--border)] px-3.5 py-2.5 rounded-xl"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#BA8F2C] shrink-0" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-14 sm:space-y-16">
      {visibleSections.map((section) => (
        <div key={section.id || section.sectionName}>{renderSectionContent(section)}</div>
      ))}

      {/* Lightbox Modal for Gallery Images */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxItem(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxItem(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Close image preview"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="max-w-4xl w-full space-y-3" onClick={(e) => e.stopPropagation()}>
            <img
              src={lightboxItem.mediaUrl}
              alt={lightboxItem.altText || lightboxItem.title || 'Atelier gallery'}
              className="w-full max-h-[80vh] object-contain rounded-xl"
            />
            {(lightboxItem.title || lightboxItem.caption) && (
              <div className="text-center text-white space-y-0.5">
                {lightboxItem.title && <p className="font-serif text-lg">{lightboxItem.title}</p>}
                {lightboxItem.caption && (
                  <p className="text-xs text-white/75">{lightboxItem.caption}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
