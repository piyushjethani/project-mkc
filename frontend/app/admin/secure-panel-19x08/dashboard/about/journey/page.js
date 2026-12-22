'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3, ArrowUp, ArrowDown, Loader2, X, Clock } from 'lucide-react';
import AboutAdminHeader from '@/components/admin/AboutAdminHeader';
import AboutMediaPickerField from '@/components/admin/AboutMediaPickerField';
import {
  getAdminAboutMilestones,
  createAdminAboutMilestone,
  updateAdminAboutMilestone,
  deleteAdminAboutMilestone,
  reorderAdminAboutMilestones,
} from '@/services/about.service';
import { toast } from 'sonner';

const EMPTY_MILESTONE = {
  year: '',
  title: '',
  subtitle: '',
  description: '',
  imageUrl: '',
  videoUrl: '',
  isActive: true,
};

export default function AdminAboutJourneyPage() {
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_MILESTONE);
  const [saving, setSaving] = useState(false);

  const loadMilestones = async () => {
    try {
      setLoading(true);
      const data = await getAdminAboutMilestones();
      setMilestones(data || []);
    } catch (err) {
      toast.error(err?.message || 'Could not load milestones');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMilestones();
  }, []);

  const openModal = (item = null) => {
    setEditing(item);
    setForm(
      item
        ? {
            year: item.year || '',
            title: item.title || '',
            subtitle: item.subtitle || '',
            description: item.description || '',
            imageUrl: item.imageUrl || '',
            videoUrl: item.videoUrl || '',
            isActive: item.isActive !== false,
          }
        : EMPTY_MILESTONE
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const year = form.year.trim();
    const title = form.title.trim();
    const description = form.description.trim();
    if (!year || !title || !description) {
      toast.error('Year, milestone title, and description are required.');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...form,
        year,
        title,
        description,
        subtitle: form.subtitle.trim() || null,
        imageUrl: form.imageUrl.trim() || null,
        videoUrl: form.videoUrl.trim() || null,
      };
      if (editing) {
        await updateAdminAboutMilestone(editing.id, payload);
        toast.success('Milestone updated');
      } else {
        await createAdminAboutMilestone(payload);
        toast.success('Milestone added');
      }
      setModalOpen(false);
      loadMilestones();
    } catch (err) {
      toast.error(err?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= milestones.length) return;
    const copy = [...milestones];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setMilestones(copy);
    try {
      await reorderAdminAboutMilestones(copy.map((m) => m.id));
      toast.success('Timeline reordered');
    } catch {
      loadMilestones();
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteAdminAboutMilestone(id);
      toast.success('Milestone removed');
      loadMilestones();
    } catch (err) {
      toast.error(err?.message || 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <AboutAdminHeader
        title="Our Journey Timeline"
        subtitle="Add unlimited brand milestones with establishment years, story copy, photos, and videos."
        actionSlot={
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[var(--accent)] text-white"
          >
            <Plus className="w-4 h-4" />
            Add Milestone
          </button>
        }
      />

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
        </div>
      ) : milestones.length === 0 ? (
        <div className="py-16 text-center rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-3">
          <Clock className="w-9 h-9 mx-auto text-[var(--gold-text)] opacity-60" />
          <p className="text-sm text-[var(--text-muted)]">No milestones added yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {milestones.map((m, idx) => (
            <div
              key={m.id}
              className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4 min-w-0">
                <span className="px-3 py-1.5 rounded-xl bg-[var(--gold)]/15 text-[var(--gold-text)] border border-[var(--gold)]/35 font-mono text-xs font-bold shrink-0">
                  {m.year}
                </span>
                <div className="min-w-0">
                  <h3 className="font-[var(--serif)] text-lg font-semibold text-[var(--text-heading)]">
                    {m.title}
                  </h3>
                  {m.subtitle && (
                    <p className="text-xs text-[var(--accent)] font-medium">{m.subtitle}</p>
                  )}
                  <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">
                    {m.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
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
                  disabled={idx === milestones.length - 1}
                  className="p-1.5 rounded-lg border border-[var(--border)] disabled:opacity-35"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openModal(m)}
                  className="p-2 rounded-lg border border-[var(--border)]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(m.id)}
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
                {editing ? 'Edit Milestone' : 'Add Brand Milestone'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5 text-[var(--text-muted)]" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Year *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: e.target.value })}
                    placeholder="e.g. 2015"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Subtitle
                  </label>
                  <input
                    type="text"
                    value={form.subtitle}
                    onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                    placeholder="e.g. Bhilwara Flagship"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Milestone Title *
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
                  Description *
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 rounded-xl text-sm"
                />
              </div>

              <AboutMediaPickerField
                label="Milestone Image (Optional)"
                value={form.imageUrl}
                onChange={(url) => setForm({ ...form, imageUrl: url })}
                acceptType="image"
              />
              <AboutMediaPickerField
                label="Milestone Video (Optional)"
                value={form.videoUrl}
                onChange={(url) => setForm({ ...form, videoUrl: url })}
                acceptType="video"
              />

              <label className="inline-flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
                Visible on Live About Page
              </label>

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
                  {saving ? 'Saving...' : 'Save Milestone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
