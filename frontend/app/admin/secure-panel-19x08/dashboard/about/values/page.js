'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3, ArrowUp, ArrowDown, Loader2, X } from 'lucide-react';
import AboutAdminHeader from '@/components/admin/AboutAdminHeader';
import AboutMediaPickerField from '@/components/admin/AboutMediaPickerField';
import { ABOUT_ICON_MAP, AboutDynamicIcon } from '@/components/about/AboutPageRenderer';
import {
  getAdminAboutValues,
  createAdminAboutValue,
  updateAdminAboutValue,
  deleteAdminAboutValue,
  reorderAdminAboutValues,
} from '@/services/about.service';
import { toast } from 'sonner';

const EMPTY_VALUE = {
  iconName: 'ShieldCheck',
  imageUrl: '',
  title: '',
  description: '',
  isActive: true,
};

export default function AdminAboutValuesPage() {
  const [values, setValues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_VALUE);
  const [saving, setSaving] = useState(false);

  const loadValues = async () => {
    try {
      setLoading(true);
      const data = await getAdminAboutValues();
      setValues(data || []);
    } catch (err) {
      toast.error(err?.message || 'Failed to load brand values');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadValues();
  }, []);

  const openModal = (item = null) => {
    setEditing(item);
    setForm(
      item
        ? {
            iconName: item.iconName || 'ShieldCheck',
            imageUrl: item.imageUrl || '',
            title: item.title || '',
            description: item.description || '',
            isActive: item.isActive !== false,
          }
        : EMPTY_VALUE
    );
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = { ...form, imageUrl: form.imageUrl.trim() || null };
      if (editing) {
        await updateAdminAboutValue(editing.id, payload);
        toast.success('Brand value updated');
      } else {
        await createAdminAboutValue(payload);
        toast.success('Brand value added');
      }
      setModalOpen(false);
      loadValues();
    } catch (err) {
      toast.error(err?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= values.length) return;
    const copy = [...values];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setValues(copy);
    try {
      await reorderAdminAboutValues(copy.map((v) => v.id));
      toast.success('Brand values reordered');
    } catch {
      loadValues();
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteAdminAboutValue(id);
      toast.success('Brand value removed');
      loadValues();
    } catch (err) {
      toast.error(err?.message || 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <AboutAdminHeader
        title="Brand Values / Why Choose Us"
        subtitle="Create unlimited brand promises highlighting authenticity, tailoring, shipping, and concierge support."
        actionSlot={
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-[var(--accent)] text-white"
          >
            <Plus className="w-4 h-4" />
            Add Brand Value
          </button>
        }
      />

      {loading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {values.map((val, idx) => (
            <div
              key={val.id}
              className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--gold-text)] flex items-center justify-center shrink-0 overflow-hidden">
                  {val.imageUrl ? (
                    <img src={val.imageUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <AboutDynamicIcon name={val.iconName} className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h3 className="font-[var(--serif)] text-lg font-semibold text-[var(--text-heading)]">
                    {val.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">{val.description}</p>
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
                  disabled={idx === values.length - 1}
                  className="p-1.5 rounded-lg border border-[var(--border)] disabled:opacity-35"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openModal(val)}
                  className="p-2 rounded-lg border border-[var(--border)]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(val.id)}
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
          <div className="w-full max-w-lg rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-[var(--serif)] text-xl font-semibold">
                {editing ? 'Edit Brand Value' : 'Add Brand Value'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Title *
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
                    {Object.keys(ABOUT_ICON_MAP).map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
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
                label="Optional Thumbnail Image"
                value={form.imageUrl}
                onChange={(url) => setForm({ ...form, imageUrl: url })}
                acceptType="image"
              />

              <div className="flex justify-end gap-2">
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
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white"
                >
                  {saving ? 'Saving...' : 'Save Value'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
