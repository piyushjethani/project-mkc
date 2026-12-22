'use client';

import { useEffect, useState } from 'react';
import { Save, Loader2, Sparkles, Award, MessageSquareQuote } from 'lucide-react';
import AboutAdminHeader from '@/components/admin/AboutAdminHeader';
import AboutMediaPickerField from '@/components/admin/AboutMediaPickerField';
import { getAdminAboutSections, updateAdminAboutSection } from '@/services/about.service';
import { toast } from 'sonner';

export default function AdminFounderStoryPage() {
  const [loading, setLoading] = useState(true);
  const [savingHero, setSavingHero] = useState(false);
  const [savingFounder, setSavingFounder] = useState(false);
  const [savingCta, setSavingCta] = useState(false);

  const [heroSection, setHeroSection] = useState(null);
  const [founderSection, setFounderSection] = useState(null);
  const [finalSection, setFinalSection] = useState(null);

  const loadSections = async () => {
    try {
      setLoading(true);
      const list = await getAdminAboutSections();
      const hero = list.find((s) => s.sectionType === 'hero');
      const founder = list.find((s) => s.sectionType === 'founder_vision');
      const finalSec = list.find((s) => s.sectionType === 'final_statement');

      if (hero) {
        const c = hero.content || {};
        setHeroSection({
          id: hero.id,
          subtitle: hero.subtitle || '',
          title: hero.title || '',
          shortDescription: hero.shortDescription || '',
          textAlignment: hero.textAlignment || 'center',
          imageUrl: c.imageUrl || '',
          videoUrl: c.videoUrl || '',
        });
      }

      if (founder) {
        const c = founder.content || {};
        const paras = Array.isArray(c.paragraphs)
          ? c.paragraphs.join('\n\n')
          : [founder.shortDescription, founder.detailedDescription].filter(Boolean).join('\n\n');
        setFounderSection({
          id: founder.id,
          subtitle: founder.subtitle || "Founder's Vision",
          title: founder.title || '',
          paragraphsText: paras,
          quote: c.quote || '',
          founderName: c.founderName || 'Piyush Jethani',
          founderDesignation: c.founderDesignation || 'Founder',
          estYear: c.estYear || '2015',
          imageUrl: c.imageUrl || '',
          imageBadge: c.imageBadge || '',
          imageCaption: c.imageCaption || '',
          layoutType: founder.layoutType || 'image_left',
        });
      }

      if (finalSec) {
        const c = finalSec.content || {};
        setFinalSection({
          id: finalSec.id,
          subtitle: finalSec.subtitle || '',
          title: finalSec.title || '',
          shortDescription: finalSec.shortDescription || '',
          imageUrl: c.imageUrl || '',
          videoUrl: c.videoUrl || '',
          ctaPrimaryText: c.ctaPrimaryText || 'Explore New Arrivals',
          ctaPrimaryUrl: c.ctaPrimaryUrl || '/new-arrivals',
          ctaSecondaryText: c.ctaSecondaryText || 'Book Styling Call',
          ctaSecondaryUrl: c.ctaSecondaryUrl || '',
          contactPageUrl: c.contactPageUrl || '/contact',
        });
      }
    } catch (err) {
      toast.error(err?.message || 'Could not load sections');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSections();
  }, []);

  const handleSaveHero = async (e) => {
    e.preventDefault();
    if (!heroSection?.id) return;
    try {
      setSavingHero(true);
      await updateAdminAboutSection(heroSection.id, {
        subtitle: heroSection.subtitle,
        title: heroSection.title,
        shortDescription: heroSection.shortDescription,
        textAlignment: heroSection.textAlignment,
        content: {
          imageUrl: heroSection.imageUrl || null,
          videoUrl: heroSection.videoUrl || null,
        },
      });
      toast.success('Hero introduction updated');
    } catch (err) {
      toast.error(err?.message || 'Save failed');
    } finally {
      setSavingHero(false);
    }
  };

  const handleSaveFounder = async (e) => {
    e.preventDefault();
    if (!founderSection?.id) return;
    const paragraphs = founderSection.paragraphsText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    try {
      setSavingFounder(true);
      await updateAdminAboutSection(founderSection.id, {
        subtitle: founderSection.subtitle,
        title: founderSection.title,
        shortDescription: paragraphs[0] || '',
        detailedDescription: paragraphs.slice(1).join('\n\n') || null,
        layoutType: founderSection.layoutType,
        content: {
          imageUrl: founderSection.imageUrl || null,
          imageBadge: founderSection.imageBadge,
          imageCaption: founderSection.imageCaption,
          quote: founderSection.quote,
          founderName: founderSection.founderName,
          founderDesignation: founderSection.founderDesignation,
          estYear: founderSection.estYear,
          paragraphs,
        },
      });
      toast.success("Founder's Vision updated");
    } catch (err) {
      toast.error(err?.message || 'Save failed');
    } finally {
      setSavingFounder(false);
    }
  };

  const handleSaveFinal = async (e) => {
    e.preventDefault();
    if (!finalSection?.id) return;
    try {
      setSavingCta(true);
      await updateAdminAboutSection(finalSection.id, {
        subtitle: finalSection.subtitle,
        title: finalSection.title,
        shortDescription: finalSection.shortDescription,
        content: {
          imageUrl: finalSection.imageUrl || null,
          videoUrl: finalSection.videoUrl || null,
          ctaPrimaryText: finalSection.ctaPrimaryText,
          ctaPrimaryUrl: finalSection.ctaPrimaryUrl,
          ctaSecondaryText: finalSection.ctaSecondaryText,
          ctaSecondaryUrl: finalSection.ctaSecondaryUrl,
          contactPageUrl: finalSection.contactPageUrl,
        },
      });
      toast.success('Final Brand Statement updated');
    } catch (err) {
      toast.error(err?.message || 'Save failed');
    } finally {
      setSavingCta(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text-heading)]';

  return (
    <div className="space-y-8 pb-12">
      <AboutAdminHeader
        title="Founder & Brand Story"
        subtitle="Customize the Hero Introduction, Founder's Vision storytelling card, quote, and Closing Brand Statement."
      />

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
        </div>
      ) : (
        <div className="space-y-8">
          {/* 1. Hero Section Editor */}
          {heroSection && (
            <form
              onSubmit={handleSaveHero}
              className="p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--gold-text)]" />
                  Section 1: Hero / Brand Introduction
                </h2>
                <button
                  type="submit"
                  disabled={savingHero}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white disabled:opacity-50"
                >
                  {savingHero ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Hero
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Eyebrow Heading
                  </label>
                  <input
                    type="text"
                    value={heroSection.subtitle}
                    onChange={(e) => setHeroSection({ ...heroSection, subtitle: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Main Heading
                  </label>
                  <input
                    type="text"
                    required
                    value={heroSection.title}
                    onChange={(e) => setHeroSection({ ...heroSection, title: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Text Alignment
                  </label>
                  <select
                    value={heroSection.textAlignment}
                    onChange={(e) => setHeroSection({ ...heroSection, textAlignment: e.target.value })}
                    className={inputClass}
                  >
                    <option value="center">Center</option>
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Short Brand Introduction
                </label>
                <textarea
                  rows={2}
                  value={heroSection.shortDescription}
                  onChange={(e) => setHeroSection({ ...heroSection, shortDescription: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <AboutMediaPickerField
                  label="Optional Hero Background Image"
                  value={heroSection.imageUrl}
                  onChange={(url) => setHeroSection({ ...heroSection, imageUrl: url })}
                  acceptType="image"
                />
                <AboutMediaPickerField
                  label="Optional Hero Background Video"
                  value={heroSection.videoUrl}
                  onChange={(url) => setHeroSection({ ...heroSection, videoUrl: url })}
                  acceptType="video"
                />
              </div>
            </form>
          )}

          {/* 2. Founder's Vision Editor */}
          {founderSection && (
            <form
              onSubmit={handleSaveFounder}
              className="p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)] flex items-center gap-2">
                  <Award className="w-4 h-4 text-[var(--gold-text)]" />
                  Section 2: Founder&apos;s Vision &amp; Editorial Portrait
                </h2>
                <button
                  type="submit"
                  disabled={savingFounder}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white disabled:opacity-50"
                >
                  {savingFounder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Founder Story
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Badge Text
                  </label>
                  <input
                    type="text"
                    value={founderSection.subtitle}
                    onChange={(e) => setFounderSection({ ...founderSection, subtitle: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Section Heading
                  </label>
                  <input
                    type="text"
                    required
                    value={founderSection.title}
                    onChange={(e) => setFounderSection({ ...founderSection, title: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Image Layout Position
                  </label>
                  <select
                    value={founderSection.layoutType}
                    onChange={(e) => setFounderSection({ ...founderSection, layoutType: e.target.value })}
                    className={inputClass}
                  >
                    <option value="image_left">Image Left + Story Right</option>
                    <option value="image_right">Story Left + Image Right</option>
                    <option value="text_only">Text Only</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Detailed Brand Story Paragraphs (Separate paragraphs with a blank line)
                </label>
                <textarea
                  rows={5}
                  value={founderSection.paragraphsText}
                  onChange={(e) => setFounderSection({ ...founderSection, paragraphsText: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Founder Quotation
                </label>
                <textarea
                  rows={2}
                  value={founderSection.quote}
                  onChange={(e) => setFounderSection({ ...founderSection, quote: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Founder Name
                  </label>
                  <input
                    type="text"
                    value={founderSection.founderName}
                    onChange={(e) => setFounderSection({ ...founderSection, founderName: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Founder Designation
                  </label>
                  <input
                    type="text"
                    value={founderSection.founderDesignation}
                    onChange={(e) =>
                      setFounderSection({ ...founderSection, founderDesignation: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Established Year
                  </label>
                  <input
                    type="text"
                    value={founderSection.estYear}
                    onChange={(e) => setFounderSection({ ...founderSection, estYear: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                <div className="sm:col-span-1">
                  <AboutMediaPickerField
                    label="Founder / Atelier Portrait Image"
                    value={founderSection.imageUrl}
                    onChange={(url) => setFounderSection({ ...founderSection, imageUrl: url })}
                    acceptType="image"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Image Overlay Badge
                  </label>
                  <input
                    type="text"
                    value={founderSection.imageBadge}
                    onChange={(e) => setFounderSection({ ...founderSection, imageBadge: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Image Caption / Boutique Title
                  </label>
                  <input
                    type="text"
                    value={founderSection.imageCaption}
                    onChange={(e) => setFounderSection({ ...founderSection, imageCaption: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
            </form>
          )}

          {/* 3. Final Brand Statement Editor */}
          {finalSection && (
            <form
              onSubmit={handleSaveFinal}
              className="p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)] flex items-center gap-2">
                  <MessageSquareQuote className="w-4 h-4 text-[var(--gold-text)]" />
                  Section 9: Final Brand Statement &amp; CTA Buttons
                </h2>
                <button
                  type="submit"
                  disabled={savingCta}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white disabled:opacity-50"
                >
                  {savingCta ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Statement
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Brand Statement Heading
                  </label>
                  <input
                    type="text"
                    value={finalSection.title}
                    onChange={(e) => setFinalSection({ ...finalSection, title: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Tagline Eyebrow
                  </label>
                  <input
                    type="text"
                    value={finalSection.subtitle}
                    onChange={(e) => setFinalSection({ ...finalSection, subtitle: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Short Description
                </label>
                <textarea
                  rows={2}
                  value={finalSection.shortDescription}
                  onChange={(e) => setFinalSection({ ...finalSection, shortDescription: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Explore Button Label
                  </label>
                  <input
                    type="text"
                    value={finalSection.ctaPrimaryText}
                    onChange={(e) => setFinalSection({ ...finalSection, ctaPrimaryText: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Explore Button URL
                  </label>
                  <input
                    type="text"
                    value={finalSection.ctaPrimaryUrl}
                    onChange={(e) => setFinalSection({ ...finalSection, ctaPrimaryUrl: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <AboutMediaPickerField
                  label="Optional Background Image"
                  value={finalSection.imageUrl}
                  onChange={(url) => setFinalSection({ ...finalSection, imageUrl: url })}
                  acceptType="image"
                />
                <AboutMediaPickerField
                  label="Optional Background Video"
                  value={finalSection.videoUrl}
                  onChange={(url) => setFinalSection({ ...finalSection, videoUrl: url })}
                  acceptType="video"
                />
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
