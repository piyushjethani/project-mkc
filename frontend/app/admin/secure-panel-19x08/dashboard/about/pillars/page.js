'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3, ArrowUp, ArrowDown, Loader2, X } from 'lucide-react';
import AboutAdminHeader from '@/components/admin/AboutAdminHeader';
import AboutMediaPickerField from '@/components/admin/AboutMediaPickerField';
import { ABOUT_ICON_MAP, AboutDynamicIcon } from '@/components/about/AboutPageRenderer';
import {
  getAdminAboutPillars,
  createAdminAboutPillar,
  updateAdminAboutPillar,
  deleteAdminAboutPillar,
  reorderAdminAboutPillars,
} from '@/services/about.service';
import { toast } from 'sonner';

const EMPTY_PILLAR = {
  iconName: 'Sparkles',
  imageUrl: '',
  bgImageUrl: '',
  title: '',
  shortDescription: '',
  detailedDescription: '',
  isActive: true,
};

export default function AdminAboutPillarsPage() {
  const [pillars, setPillars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_PILLAR);
  const [saving, setSaving] = useState(false);

  const loadPillars = async () => {
    try {
      setLoading(true);
      const data = await getAdminAboutPillars();
      setPillars(data || []);
    } catch (err) {
      toast.error(err?.message || 'Failed to load pillars');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPillars();
  }, []);

  const openModal = (item = null) => {
    setEditing(item);
    setForm(
      item
        ? {
            iconName: item.iconName || 'Sparkles',
            imageUrl: item.imageUrl || '',
            bgImageUrl: item.bgImageUrl || '',
            title: item.title || '',
            shortDescription: item.shortDescription || '',
            detailedDescription: item.detailedDescription || '',
            isActive: item.isActive !== false,
          }
        : EMPTY_PILLAR
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        ...form,
        imageUrl: form.imageUrl.trim() || null,
        bgImageUrl: form.bgImageUrl.trim() || null,
        detailedDescription: form.detailedDescription.trim() || null,
      };
      if (editing) {
        await updateAdminAboutPillar(editing.id, payload);
        toast.success('Pillar updated');
      } else {
        await createAdminAboutPillar(payload);
        toast.success('Pillar created');
      }
      setModalOpen(false);
      loadPillars();
    } catch (err) {
      toast.error(err?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= pillars.length) return;
    const copy = [...pillars];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setPillars(copy);
    try {
      await reorderAdminAboutPillars(copy.map((p) => p.id));
      toast.success('Pillars reordered');
    } catch {
      loadPillars();
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteAdminAboutPillar(id);
      toast.success('Pillar deleted');
      loadPillars();
    } catch (err) {
      toast.error(err?.message || 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <AboutAdminHeader
        title="Brand Pillars Editor"
        subtitle="Manage The Four Pillars of Muskan Collection or add additional craftsmanship pillars."
        actionSlot={
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[var(--accent)] text-white"
          >
            <Plus className="w-4 h-4" />
            Add Pillar
          </button>
        }
      />

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pillars.map((pillar, idx) => (
            <div
              key={pillar.id}
              className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--gold-text)] flex items-center justify-center shrink-0 overflow-hidden">
                  {pillar.imageUrl ? (
                    <img src={pillar.imageUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <AboutDynamicIcon name={pillar.iconName} className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
                    {pillar.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {pillar.shortDescription}
                  </p>
                  {pillar.detailedDescription && (
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">
                      {pillar.detailedDescription}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => handleMove(idx, -1)}
                  disabled={idx === 0}
                  className="p-1.5 rounded-lg border border-[var(--border)] disabled:opacity-35"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(idx, 1)}
                  disabled={idx === pillars.length - 1}
                  className="p-1.5 rounded-lg border border-[var(--border)] disabled:opacity-35"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openModal(pillar)}
                  className="p-2 rounded-lg border border-[var(--border)]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(pillar.id)}
                  className="p-2 rounded-lg bg-[var(--danger-bg)] text-[var(--danger-text)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
                {editing ? 'Edit Brand Pillar' : 'Add Brand Pillar'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5 text-[var(--text-muted)]" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Pillar Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Icon
                  </label>
                  <select
                    value={form.iconName}
                    onChange={(e) => setForm({ ...form, iconName: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-sm"
                  >
                    {Object.keys(ABOUT_ICON_MAP).map((iconKey) => (
                      <option key={iconKey} value={iconKey}>
                        {iconKey}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Short Description *
                </label>
                <textarea
                  rows={2}
                  required
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Detailed Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={form.detailedDescription}
                  onChange={(e) => setForm({ ...form, detailedDescription: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-sm"
                />
              </div>

              <AboutMediaPickerField
                label="Custom Pillar Image (Overrides Icon if set)"
                value={form.imageUrl}
                onChange={(url) => setForm({ ...form, imageUrl: url })}
                acceptType="image"
              />
              <AboutMediaPickerField
                label="Optional Card Background Image"
                value={form.bgImageUrl}
                onChange={(url) => setForm({ ...form, bgImageUrl: url })}
                acceptType="image"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs border border-[var(--border)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Pillar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
