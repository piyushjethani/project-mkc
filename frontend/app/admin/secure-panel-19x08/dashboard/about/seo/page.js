'use client';

import { useEffect, useState } from 'react';
import { Save, Loader2, Globe } from 'lucide-react';
import AboutAdminHeader from '@/components/admin/AboutAdminHeader';
import AboutMediaPickerField from '@/components/admin/AboutMediaPickerField';
import { getAdminAboutSeo, updateAdminAboutSeo } from '@/services/about.service';
import { toast } from 'sonner';

export default function AdminAboutSeoPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [ogImageUrl, setOgImageUrl] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('/about');

  useEffect(() => {
    getAdminAboutSeo()
      .then((seo) => {
        if (seo) {
          setMetaTitle(seo.metaTitle || '');
          setMetaDescription(seo.metaDescription || '');
          setOgImageUrl(seo.ogImageUrl || '');
          setCanonicalUrl(seo.canonicalUrl || '/about');
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await updateAdminAboutSeo({
        metaTitle: metaTitle.trim() || null,
        metaDescription: metaDescription.trim() || null,
        ogImageUrl: ogImageUrl.trim() || null,
        canonicalUrl: canonicalUrl.trim() || '/about',
      });
      toast.success('About Us SEO settings saved');
    } catch (err) {
      toast.error(err?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <AboutAdminHeader
        title="About Us SEO Settings"
        subtitle="Configure meta title, search description, Open Graph preview image, and canonical URL for /about."
      />

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Meta Title
              </label>
              <input
                type="text"
                maxLength={255}
                value={metaTitle}
                onChange={(e) => setMetaTitle(e.target.value)}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3.5 py-2.5 rounded-xl text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Meta Description
              </label>
              <textarea
                rows={3}
                value={metaDescription}
                onChange={(e) => setMetaDescription(e.target.value)}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3.5 py-2.5 rounded-xl text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Canonical URL
              </label>
              <input
                type="text"
                value={canonicalUrl}
                onChange={(e) => setCanonicalUrl(e.target.value)}
                placeholder="/about"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3.5 py-2.5 rounded-xl text-sm"
              />
            </div>

            <AboutMediaPickerField
              label="Open Graph Share Image"
              value={ogImageUrl}
              onChange={setOgImageUrl}
              acceptType="image"
            />

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[var(--accent)] text-white disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save SEO Settings
            </button>
          </form>

          <div className="lg:col-span-5 p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-3 h-fit">
            <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-semibold text-[var(--gold-text)]">
              <Globe className="w-4 h-4" />
              Google Search Preview
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg)] border border-[var(--border)] space-y-1">
              <p className="text-xs text-[var(--text-muted)]">
                https://muskancollection.in{canonicalUrl || '/about'}
              </p>
              <p className="text-base font-medium text-[#1a0dab] dark:text-[#8ab4f8]">
                {metaTitle || 'About Us | Muskan Collection'}
              </p>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {metaDescription || 'Discover Muskan Collection luxury bridal & ethnic wear atelier.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
