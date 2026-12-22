'use client';

import { useEffect, useState } from 'react';
import {
  Plus,
  GripVertical,
  Edit3,
  Trash2,
  Copy,
  Eye,
  EyeOff,
  CheckCircle2,
  FileText,
  ArrowUp,
  ArrowDown,
  Loader2,
  X,
} from 'lucide-react';
import AboutAdminHeader from '@/components/admin/AboutAdminHeader';
import AboutMediaPickerField from '@/components/admin/AboutMediaPickerField';
import AboutPreviewModal from '@/components/about/AboutPreviewModal';
import {
  getAdminAboutOverview,
  createAdminAboutSection,
  updateAdminAboutSection,
  publishAdminAboutSection,
  duplicateAdminAboutSection,
  deleteAdminAboutSection,
  reorderAdminAboutSections,
} from '@/services/about.service';
import { toast } from 'sonner';

const SECTION_TYPES = [
  { id: 'hero', label: 'Hero / Brand Intro' },
  { id: 'founder_vision', label: "Founder's Vision" },
  { id: 'brand_story', label: 'Brand Story / Journey Timeline' },
  { id: 'pillars', label: 'The Four Pillars' },
  { id: 'craftsmanship', label: 'Craftsmanship & Collections' },
  { id: 'behind_the_scenes', label: 'Behind the Scenes' },
  { id: 'media_gallery', label: 'Brand Gallery & Video Showcase' },
  { id: 'brand_values', label: 'Brand Values / Why Choose Us' },
  { id: 'final_statement', label: 'Final Brand Statement' },
  { id: 'custom', label: 'Custom Section' },
];

const LAYOUT_OPTIONS = [
  { id: 'text_only', label: 'Text Only' },
  { id: 'image_left', label: 'Image Left + Text Right' },
  { id: 'image_right', label: 'Text Left + Image Right' },
  { id: 'full_width_image', label: 'Full-Width Image' },
  { id: 'full_width_video', label: 'Full-Width Video' },
  { id: 'image_gallery', label: 'Image Gallery' },
  { id: 'video_gallery', label: 'Video Gallery' },
  { id: 'image_video_combo', label: 'Image + Video Combination' },
  { id: 'cards', label: 'Cards Layout' },
  { id: 'timeline', label: 'Timeline Layout' },
  { id: 'quote', label: 'Quote / Statement Layout' },
];

const BG_OPTIONS = [
  { id: 'default', label: 'Default Page Background' },
  { id: 'surface', label: 'Editorial Card Surface' },
  { id: 'raised', label: 'Gold-Bordered Raised Surface' },
  { id: 'dark_couture', label: 'Black Couture Accent' },
  { id: 'gold_tint', label: 'Champagne Gold Tint' },
];

const EMPTY_FORM = {
  sectionName: '',
  sectionType: 'custom',
  title: '',
  subtitle: '',
  shortDescription: '',
  detailedDescription: '',
  layoutType: 'image_left',
  backgroundColor: 'surface',
  textAlignment: 'left',
  isActive: true,
  status: 'published',
  imageUrl: '',
  videoUrl: '',
  highlightsText: '',
};

export default function ManageAboutSectionsPage() {
  const [overview, setOverview] = useState(null);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draggedId, setDraggedId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSection, setEditingSection] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [previewSectionData, setPreviewSectionData] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadSections = async () => {
    try {
      setLoading(true);
      const data = await getAdminAboutOverview();
      setOverview(data);
      setSections(data?.sections || []);
    } catch (err) {
      toast.error(err?.message || 'Could not load sections');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSections();
  }, []);

  const openCreateModal = () => {
    setEditingSection(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (sec) => {
    const content = sec.content && typeof sec.content === 'object' ? sec.content : {};
    setEditingSection(sec);
    setForm({
      sectionName: sec.sectionName || '',
      sectionType: sec.sectionType || 'custom',
      title: sec.title || '',
      subtitle: sec.subtitle || '',
      shortDescription: sec.shortDescription || '',
      detailedDescription: sec.detailedDescription || '',
      layoutType: sec.layoutType || 'text_only',
      backgroundColor: sec.backgroundColor || 'default',
      textAlignment: sec.textAlignment || 'center',
      isActive: sec.isActive !== false,
      status: sec.status || 'published',
      imageUrl: content.imageUrl || '',
      videoUrl: content.videoUrl || '',
      highlightsText: Array.isArray(content.highlights) ? content.highlights.join('\n') : '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.sectionName.trim() || !form.title.trim()) {
      toast.error('Section name and heading are required.');
      return;
    }

    const existingContent =
      editingSection?.content && typeof editingSection.content === 'object'
        ? editingSection.content
        : {};
    const highlights = form.highlightsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const payload = {
      sectionName: form.sectionName.trim(),
      sectionType: form.sectionType,
      title: form.title.trim(),
      subtitle: form.subtitle.trim() || null,
      shortDescription: form.shortDescription.trim() || null,
      detailedDescription: form.detailedDescription.trim() || null,
      layoutType: form.layoutType,
      backgroundColor: form.backgroundColor,
      textAlignment: form.textAlignment,
      isActive: form.isActive,
      status: form.status,
      content: {
        ...existingContent,
        imageUrl: form.imageUrl.trim() || null,
        videoUrl: form.videoUrl.trim() || null,
        ...(highlights.length > 0 ? { highlights } : { highlights: [] }),
      },
    };

    try {
      setSaving(true);
      if (editingSection) {
        await updateAdminAboutSection(editingSection.id, payload);
        toast.success('Section updated');
      } else {
        await createAdminAboutSection(payload);
        toast.success('Section added');
      }
      setModalOpen(false);
      loadSections();
    } catch (err) {
      toast.error(err?.message || 'Failed to save section');
    } finally {
      setSaving(false);
    }
  };

  const applyReorder = async (nextList) => {
    setSections(nextList);
    try {
      await reorderAdminAboutSections(nextList.map((s) => s.id));
      toast.success('Section order updated');
    } catch (err) {
      toast.error(err?.message || 'Reorder failed');
      loadSections();
    }
  };

  const handleDrop = (targetId) => {
    if (!draggedId || draggedId === targetId) return;
    const fromIdx = sections.findIndex((s) => s.id === draggedId);
    const toIdx = sections.findIndex((s) => s.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const updated = [...sections];
    const [moved] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, moved);
    setDraggedId(null);
    applyReorder(updated);
  };

  const handleMove = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const updated = [...sections];
    const [moved] = updated.splice(idx, 1);
    updated.splice(target, 0, moved);
    applyReorder(updated);
  };

  const handleToggleActive = async (sec) => {
    try {
      await publishAdminAboutSection(sec.id, { isActive: !sec.isActive });
      toast.success(sec.isActive ? 'Section disabled on storefront' : 'Section enabled on storefront');
      loadSections();
    } catch (err) {
      toast.error(err?.message || 'Update failed');
    }
  };

  const handleTogglePublish = async (sec) => {
    const nextStatus = sec.status === 'published' ? 'draft' : 'published';
    try {
      await publishAdminAboutSection(sec.id, { status: nextStatus });
      toast.success(nextStatus === 'published' ? 'Section published live' : 'Moved to draft');
      loadSections();
    } catch (err) {
      toast.error(err?.message || 'Update failed');
    }
  };

  const handleDuplicate = async (sec) => {
    try {
      await duplicateAdminAboutSection(sec.id);
      toast.success('Section duplicated as draft');
      loadSections();
    } catch (err) {
      toast.error(err?.message || 'Duplicate failed');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminAboutSection(deleteTarget.id);
      toast.success('Section deleted');
      setDeleteTarget(null);
      loadSections();
    } catch (err) {
      toast.error(err?.message || 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <AboutAdminHeader
        title="Manage Sections & Dynamic Builder"
        subtitle="Drag and drop to reorder sections, switch among 11 flexible layouts, upload images/videos, or add unlimited custom sections."
        actionSlot={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[var(--accent)] text-white hover:opacity-90"
          >
            <Plus className="w-4 h-4" />
            Add Section
          </button>
        }
      />

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
          <span className="text-xs uppercase tracking-widest">Loading Sections...</span>
        </div>
      ) : (
        <div className="space-y-3">
          {sections.map((sec, idx) => (
            <div
              key={sec.id}
              draggable
              onDragStart={() => setDraggedId(sec.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(sec.id)}
              className={`p-4 rounded-2xl bg-[var(--surface)] border transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                draggedId === sec.id
                  ? 'border-[var(--gold)] opacity-60'
                  : 'border-[var(--border)] hover:border-[var(--gold)]/60'
              }`}
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div
                  className="p-2 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] cursor-grab text-[var(--text-muted)] hover:text-[var(--text-heading)] shrink-0"
                  title="Drag to reorder"
                >
                  <GripVertical className="w-4 h-4" />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-[var(--gold-text)] font-bold">
                      #{idx + 1}
                    </span>
                    <h3 className="font-[var(--serif)] text-lg font-semibold text-[var(--text-heading)] truncate">
                      {sec.sectionName}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] uppercase font-semibold bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-secondary)]">
                      {sec.sectionType}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] uppercase font-semibold bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-muted)]">
                      {sec.layoutType}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                    Heading: {sec.title}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleMove(idx, -1)}
                  disabled={idx === 0}
                  className="p-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] disabled:opacity-35"
                  title="Move Up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(idx, 1)}
                  disabled={idx === sections.length - 1}
                  className="p-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] disabled:opacity-35"
                  title="Move Down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleActive(sec)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border ${
                    sec.isActive
                      ? 'bg-[var(--success-bg)] text-[var(--success-text)] border-[var(--success)]/30'
                      : 'bg-[var(--surface-raised)] text-[var(--text-muted)] border-[var(--border)]'
                  }`}
                >
                  {sec.isActive ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {sec.isActive ? 'Active' : 'Hidden'}
                </button>

                <button
                  type="button"
                  onClick={() => handleTogglePublish(sec)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border ${
                    sec.status === 'published'
                      ? 'bg-[var(--gold)]/15 text-[var(--gold-text)] border-[var(--gold)]/40'
                      : 'bg-[var(--warning-bg)] text-[var(--warning-text)] border-[var(--warning)]/30'
                  }`}
                >
                  {sec.status === 'published' ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <FileText className="w-3 h-3" />
                  )}
                  {sec.status === 'published' ? 'Published' : 'Draft'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setPreviewSectionData({
                      ...overview,
                      sections: [sec],
                    })
                  }
                  className="p-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--gold)]"
                  title="Preview Section"
                >
                  <Eye className="w-3.5 h-3.5 text-[var(--gold-text)]" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDuplicate(sec)}
                  className="p-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--gold)]"
                  title="Duplicate Section"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => openEditModal(sec)}
                  className="p-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:border-[var(--gold)]"
                  title="Edit Section"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setDeleteTarget(sec)}
                  className="p-2 rounded-lg bg-[var(--danger-bg)] text-[var(--danger-text)] hover:opacity-80"
                  title="Delete Section"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Section Builder Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[var(--surface)] border-b border-[var(--border)]">
              <h2 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
                {editingSection ? `Edit Section: ${editingSection.sectionName}` : 'Add Custom About Section'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5 text-[var(--text-muted)]" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Section Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.sectionName}
                    onChange={(e) => setForm({ ...form, sectionName: e.target.value })}
                    placeholder="e.g. Bridal Atelier Story"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Section Type
                  </label>
                  <select
                    value={form.sectionType}
                    onChange={(e) => setForm({ ...form, sectionType: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3.5 py-2.5 rounded-xl text-sm"
                  >
                    {SECTION_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Section Heading *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Subheading / Eyebrow Badge
                  </label>
                  <input
                    type="text"
                    value={form.subtitle}
                    onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3.5 py-2.5 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Short Description
                </label>
                <textarea
                  rows={2}
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Detailed Description
                </label>
                <textarea
                  rows={3}
                  value={form.detailedDescription}
                  onChange={(e) => setForm({ ...form, detailedDescription: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3.5 py-2.5 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Layout Type
                  </label>
                  <select
                    value={form.layoutType}
                    onChange={(e) => setForm({ ...form, layoutType: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2.5 rounded-xl text-xs"
                  >
                    {LAYOUT_OPTIONS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Background Theme
                  </label>
                  <select
                    value={form.backgroundColor}
                    onChange={(e) => setForm({ ...form, backgroundColor: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2.5 rounded-xl text-xs"
                  >
                    {BG_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Text Alignment
                  </label>
                  <select
                    value={form.textAlignment}
                    onChange={(e) => setForm({ ...form, textAlignment: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2.5 rounded-xl text-xs"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <AboutMediaPickerField
                  label="Section Image"
                  value={form.imageUrl}
                  onChange={(url) => setForm({ ...form, imageUrl: url })}
                  acceptType="image"
                />
                <AboutMediaPickerField
                  label="Section Video (Optional)"
                  value={form.videoUrl}
                  onChange={(url) => setForm({ ...form, videoUrl: url })}
                  acceptType="video"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Bullet Highlights (One per line, optional)
                </label>
                <textarea
                  rows={2}
                  value={form.highlightsText}
                  onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
                  placeholder="Bridal Lehengas&#10;Handcrafted Zardozi"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3.5 py-2.5 rounded-xl text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[var(--border)]">
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-heading)]">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="accent-[var(--accent)]"
                    />
                    Active / Visible
                  </label>

                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-1.5 rounded-lg text-xs"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white disabled:opacity-50"
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {editingSection ? 'Save Section' : 'Create Section'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4">
            <h3 className="font-[var(--serif)] text-xl font-semibold text-[var(--text-heading)]">
              Delete &ldquo;{deleteTarget.sectionName}&rdquo;?
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              This removes the section from your About Us page configuration.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs border border-[var(--border)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--danger)] text-white"
              >
                Delete Section
              </button>
            </div>
          </div>
        </div>
      )}

      <AboutPreviewModal
        isOpen={Boolean(previewSectionData)}
        onClose={() => setPreviewSectionData(null)}
        data={previewSectionData}
        includeDrafts
      />
    </div>
  );
}
