'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  GripVertical,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  addAdminHomepageSectionItemApi,
  createAdminWeddingCardApi,
  deleteAdminWeddingCardApi,
  getAdminHomepageSectionsApi,
  removeAdminHomepageSectionItemApi,
  reorderAdminHomepageSectionItemsApi,
  reorderAdminWeddingCardsApi,
  updateAdminHomepageSectionSettingApi,
  updateAdminWeddingCardApi,
} from '@/services/homepage.service';
import { uploadToCloudinary } from '@/services/admin.service';
import WeddingEditSection from '@/components/store/WeddingEditSection';
import { formatINR } from '@/lib/utils';
import { toast } from 'sonner';

const TABS = [
  { key: 'TRENDING_NOW', label: 'Trending Now', icon: TrendingUp },
  { key: 'WEDDING_EDIT', label: 'The Wedding Edit', icon: Sparkles },
  { key: 'BESTSELLERS', label: 'Our Bestsellers', icon: Star },
];

const EMPTY_CARD = {
  label: '',
  title: '',
  description: '',
  imageUrl: '',
  publicId: '',
  destinationType: 'COLLECTION',
  destinationUrl: '/collections',
  isActive: true,
};

export default function AdminHomepageManagementPage() {
  const [activeTab, setActiveTab] = useState('TRENDING_NOW');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [sectionDraft, setSectionDraft] = useState(null);
  const [savingSetting, setSavingSetting] = useState(false);

  // Add Product or Collection for Trending / Bestsellers
  const [selectedProductId, setSelectedProductId] = useState('');
  const [collectionDraft, setCollectionDraft] = useState({
    customTitle: '',
    customSubtitle: '',
    customImageUrl: '',
    customLinkUrl: '/collections',
  });
  const [addingItem, setAddingItem] = useState(false);
  const [uploadingColImg, setUploadingColImg] = useState(false);

  // Wedding Edit card modal & drag state
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState(null);
  const [cardForm, setCardForm] = useState(EMPTY_CARD);
  const [savingCard, setSavingCard] = useState(false);
  const [uploadingCardImg, setUploadingCardImg] = useState(false);
  const [dragCardId, setDragCardId] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminHomepageSectionsApi();
      setData(res);
    } catch (err) {
      toast.error(err?.message || 'Failed to load Homepage Management.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const sectionsMap = new Map((data?.sections || []).map((s) => [s.sectionKey, s]));
  const activeSection = sectionsMap.get(activeTab) || null;

  useEffect(() => {
    if (activeSection) {
      setSectionDraft({
        isEnabled: Boolean(activeSection.isEnabled),
        heading: activeSection.heading || '',
        accentWord: activeSection.accentWord || '',
        subtitle: activeSection.subtitle || '',
        viewAllLabel: activeSection.viewAllLabel || '',
        viewAllUrl: activeSection.viewAllUrl || '',
        displayOrder: activeSection.displayOrder ?? 1,
        desktopLimit: activeSection.desktopLimit ?? 4,
        mobileLimit: activeSection.mobileLimit ?? 4,
      });
    }
  }, [activeSection?.sectionKey, activeSection?.updatedAt]);

  const handleSaveSectionSettings = async (e) => {
    e.preventDefault();
    if (!sectionDraft?.heading?.trim()) {
      toast.error('Section heading is required.');
      return;
    }
    setSavingSetting(true);
    try {
      await updateAdminHomepageSectionSettingApi(activeTab, sectionDraft);
      toast.success('Section settings saved & published.');
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Could not save section settings.');
    } finally {
      setSavingSetting(false);
    }
  };

  const handleToggleSectionEnabled = async () => {
    if (!sectionDraft) return;
    const nextEnabled = !sectionDraft.isEnabled;
    setSectionDraft((p) => ({ ...p, isEnabled: nextEnabled }));
    try {
      await updateAdminHomepageSectionSettingApi(activeTab, { isEnabled: nextEnabled });
      toast.success(nextEnabled ? 'Section enabled on homepage.' : 'Section hidden from homepage.');
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Could not update visibility.');
    }
  };

  // Trending & Bestsellers items
  const currentItems =
    activeTab === 'TRENDING_NOW'
      ? data?.trendingItems || []
      : activeTab === 'BESTSELLERS'
      ? data?.bestsellersItems || []
      : [];

  const handleAddProductItem = async () => {
    if (!selectedProductId) {
      toast.error('Select a product first.');
      return;
    }
    setAddingItem(true);
    try {
      await addAdminHomepageSectionItemApi(activeTab, {
        itemType: 'PRODUCT',
        productId: selectedProductId,
      });
      setSelectedProductId('');
      toast.success('Product added & synchronized.');
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Could not add product.');
    } finally {
      setAddingItem(false);
    }
  };

  const handleAddCollectionItem = async (e) => {
    e.preventDefault();
    if (!collectionDraft.customTitle.trim() || !collectionDraft.customImageUrl.trim()) {
      toast.error('Collection title and image are required.');
      return;
    }
    setAddingItem(true);
    try {
      await addAdminHomepageSectionItemApi(activeTab, {
        itemType: 'COLLECTION',
        ...collectionDraft,
      });
      setCollectionDraft({
        customTitle: '',
        customSubtitle: '',
        customImageUrl: '',
        customLinkUrl: '/collections',
      });
      toast.success('Collection card added to Trending Now.');
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Could not add collection.');
    } finally {
      setAddingItem(false);
    }
  };

  const handleRemoveSectionItem = async (itemId) => {
    try {
      await removeAdminHomepageSectionItemApi(itemId);
      toast.success('Removed from homepage section & synced.');
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Could not remove item.');
    }
  };

  const handleMoveItem = async (index, direction) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= currentItems.length) return;
    const copy = [...currentItems];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIndex, 0, moved);
    const orderedIds = copy.map((i) => i.id).filter((id) => !String(id).startsWith('flag_'));
    try {
      await reorderAdminHomepageSectionItemsApi(activeTab, orderedIds);
      toast.success('Order updated.');
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Reorder failed.');
    }
  };

  // Wedding Edit Cards CRUD & Drag-Drop Reorder
  const weddingCards = data?.weddingCards || [];

  const openCreateCard = () => {
    setEditingCardId(null);
    setCardForm(EMPTY_CARD);
    setCardModalOpen(true);
  };

  const openEditCard = (card) => {
    setEditingCardId(card.id);
    setCardForm({
      label: card.label || '',
      title: card.title || '',
      description: card.description || '',
      imageUrl: card.imageUrl || '',
      publicId: card.publicId || '',
      destinationType: card.destinationType || 'COLLECTION',
      destinationUrl: card.destinationUrl || '/collections',
      isActive: Boolean(card.isActive),
    });
    setCardModalOpen(true);
  };

  const handleUploadImage = async (file, target) => {
    if (!file) return;
    if (target === 'card') setUploadingCardImg(true);
    else setUploadingColImg(true);
    try {
      const up = await uploadToCloudinary(file, 'homepage');
      const url = up?.url || up?.secure_url || '';
      const publicId = up?.publicId || up?.public_id || '';
      if (target === 'card') {
        setCardForm((p) => ({ ...p, imageUrl: url, publicId }));
      } else {
        setCollectionDraft((p) => ({ ...p, customImageUrl: url }));
      }
      toast.success('Image uploaded to Cloudinary.');
    } catch (err) {
      toast.error(err?.message || 'Cloudinary upload failed.');
    } finally {
      if (target === 'card') setUploadingCardImg(false);
      else setUploadingColImg(false);
    }
  };

  const handleSaveCard = async (e) => {
    e.preventDefault();
    if (!cardForm.label.trim() || !cardForm.title.trim() || !cardForm.imageUrl.trim()) {
      toast.error('Label, Title, and Image are required.');
      return;
    }
    setSavingCard(true);
    try {
      if (editingCardId) {
        await updateAdminWeddingCardApi(editingCardId, cardForm);
        toast.success('Wedding Edit card updated.');
      } else {
        await createAdminWeddingCardApi(cardForm);
        toast.success('Wedding Edit card created.');
      }
      setCardModalOpen(false);
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Could not save card.');
    } finally {
      setSavingCard(false);
    }
  };

  const handleDeleteCard = async (id) => {
    if (!window.confirm('Delete this editorial Wedding Edit card?')) return;
    try {
      await deleteAdminWeddingCardApi(id);
      toast.success('Wedding Edit card deleted.');
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Could not delete card.');
    }
  };

  const handleDropWeddingCard = async (targetCardId) => {
    if (!dragCardId || dragCardId === targetCardId) return;
    const fromIdx = weddingCards.findIndex((c) => c.id === dragCardId);
    const toIdx = weddingCards.findIndex((c) => c.id === targetCardId);
    if (fromIdx === -1 || toIdx === -1) return;
    const reordered = [...weddingCards];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    setDragCardId(null);
    try {
      await reorderAdminWeddingCardsApi(reordered.map((c) => c.id));
      toast.success('Wedding Edit card order saved.');
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Could not reorder cards.');
    }
  };

  const handleMoveWeddingCard = async (idx, dir) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= weddingCards.length) return;
    const reordered = [...weddingCards];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    try {
      await reorderAdminWeddingCardsApi(reordered.map((c) => c.id));
      toast.success('Wedding Edit card order updated.');
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Could not reorder cards.');
    }
  };

  const catalog = data?.catalogOptions || {
    products: [],
    categories: [],
    festivals: [],
    occasions: [],
  };

  const destinationPresets = [
    ...catalog.categories.map((c) => ({ label: `Category: ${c.name}`, url: `/category/${c.slug}` })),
    ...catalog.festivals.map((f) => ({ label: `Festival: ${f.name}`, url: `/festival/${f.slug}` })),
    ...catalog.occasions.map((o) => ({ label: `Occasion: ${o.name}`, url: `/occasion/${o.slug}` })),
    ...catalog.products.slice(0, 20).map((p) => ({ label: `Product: ${p.name}`, url: `/product/${p.slug}` })),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-[0.2em] font-semibold text-[var(--gold-text)]">
            Storefront Merchandising
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[var(--text-heading)]">
            Homepage Management
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Independently curate Trending Now, The Wedding Edit, and Our Bestsellers (displayed after New Arrivals).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold hover:border-[var(--gold)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white text-xs font-semibold"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View Homepage</span>
          </Link>
        </div>
      </div>

      {/* Section Order & New Arrivals Independence Info */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--soft)]/40 px-4 py-3 text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-[var(--text-heading)]">Homepage Sequence:</strong> In MC &rarr;{' '}
          <strong className="text-[var(--text-heading)]">New Arrivals</strong> (auto-fetches latest 4 products) &rarr;{' '}
          Trending Now &rarr; The Wedding Edit &rarr; Our Bestsellers
        </span>
        <span className="text-[var(--text-muted)]">
          Newly added products appear automatically in New Arrivals and are never auto-added to Trending Now.
        </span>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                active
                  ? 'bg-[var(--btn)] text-[var(--btnink)] shadow-xs'
                  : 'bg-[var(--surface)] border border-[var(--line)] text-[var(--text-secondary)] hover:border-[var(--gold)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {loading || !sectionDraft ? (
        <div className="py-16 text-center text-xs text-[var(--text-muted)]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[var(--gold-text)]" />
          Loading homepage configuration...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Global Section Settings Form */}
          <form
            onSubmit={handleSaveSectionSettings}
            className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                  Global Section Settings
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Toggle visibility, customize headings &amp; links, and set section order on the homepage.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold">
                  {sectionDraft.isEnabled ? 'Visible on Homepage' : 'Hidden'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={sectionDraft.isEnabled}
                  onClick={handleToggleSectionEnabled}
                  className={`relative w-12 h-6 rounded-full transition-colors ${
                    sectionDraft.isEnabled ? 'bg-emerald-600' : 'bg-stone-300'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                      sectionDraft.isEnabled ? 'translate-x-7' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Section Heading *
                </label>
                <input
                  type="text"
                  required
                  value={sectionDraft.heading}
                  onChange={(e) => setSectionDraft((p) => ({ ...p, heading: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>

              {activeTab === 'WEDDING_EDIT' ? (
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Italic Accent Word (e.g. Edit)
                  </label>
                  <input
                    type="text"
                    value={sectionDraft.accentWord}
                    onChange={(e) => setSectionDraft((p) => ({ ...p, accentWord: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Optional Subtitle
                  </label>
                  <input
                    type="text"
                    value={sectionDraft.subtitle}
                    onChange={(e) => setSectionDraft((p) => ({ ...p, subtitle: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  View All Label
                </label>
                <input
                  type="text"
                  value={sectionDraft.viewAllLabel}
                  onChange={(e) => setSectionDraft((p) => ({ ...p, viewAllLabel: e.target.value }))}
                  placeholder="ALL FUNCTIONS / View All"
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  View All Destination URL
                </label>
                <input
                  type="text"
                  value={sectionDraft.viewAllUrl}
                  onChange={(e) => setSectionDraft((p) => ({ ...p, viewAllUrl: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Section Display Order (1–3)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={sectionDraft.displayOrder}
                  onChange={(e) => setSectionDraft((p) => ({ ...p, displayOrder: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Desktop Items Limit
                </label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={sectionDraft.desktopLimit}
                  onChange={(e) => setSectionDraft((p) => ({ ...p, desktopLimit: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Mobile Items Limit
                </label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={sectionDraft.mobileLimit}
                  onChange={(e) => setSectionDraft((p) => ({ ...p, mobileLimit: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSetting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white font-semibold"
              >
                {savingSetting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save &amp; Publish Settings</span>
              </button>
            </div>
          </form>

          {/* TAB B: THE WEDDING EDIT CARDS */}
          {activeTab === 'WEDDING_EDIT' ? (
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                    Wedding Edit Editorial Cards ({weddingCards.length})
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Drag and drop cards (or use arrows) to reorder. Desktop displays 4 editorial cards across.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--line)] font-semibold hover:border-[var(--gold)]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview Section</span>
                  </button>
                  <button
                    type="button"
                    onClick={openCreateCard}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white font-semibold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Wedding Card</span>
                  </button>
                </div>
              </div>

              {weddingCards.length === 0 ? (
                <p className="py-10 text-center text-[var(--text-muted)]">
                  No Wedding Edit cards yet. Click &ldquo;Add Wedding Card&rdquo; to create one.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {weddingCards.map((card, idx) => (
                    <div
                      key={card.id}
                      draggable
                      onDragStart={() => setDragCardId(card.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropWeddingCard(card.id)}
                      className={`rounded-xl border border-[var(--line)] bg-[var(--surface-raised)]/30 overflow-hidden flex flex-col transition-all ${
                        dragCardId === card.id ? 'opacity-50 ring-2 ring-[#C6A04A]' : ''
                      }`}
                    >
                      <div className="relative aspect-[3/4] bg-stone-900">
                        <img
                          src={card.imageUrl}
                          alt={card.title}
                          className="w-full h-full object-cover object-top"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                        <div className="absolute top-2.5 left-2.5 flex items-center gap-1 px-2 py-1 rounded-md bg-black/60 text-white text-[10px]">
                          <GripVertical className="w-3 h-3" />
                          <span>#{idx + 1}</span>
                        </div>
                        <div className="absolute bottom-3 left-3 right-3 text-white space-y-0.5">
                          <p className="text-[9.5px] uppercase tracking-[0.18em] text-[#E5C87B]">
                            {card.label}
                          </p>
                          <p className="font-serif text-base font-medium">{card.title}</p>
                          <p className="text-[11px] italic text-white/80 line-clamp-1">
                            {card.description}
                          </p>
                        </div>
                      </div>

                      <div className="p-3 flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface)]">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveWeddingCard(idx, -1)}
                            className="p-1.5 rounded-lg border border-[var(--line)] disabled:opacity-35"
                            title="Move left"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === weddingCards.length - 1}
                            onClick={() => handleMoveWeddingCard(idx, 1)}
                            className="p-1.5 rounded-lg border border-[var(--line)] disabled:opacity-35"
                            title="Move right"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditCard(card)}
                            className="p-1.5 rounded-lg border border-[var(--line)] hover:border-[var(--gold)]"
                            title="Edit card"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCard(card.id)}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white"
                            title="Delete card"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* TAB A & C: TRENDING NOW & OUR BESTSELLERS ITEM MANAGER */
            <div className="space-y-6 text-xs">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Add Existing Product */}
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
                  <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                    Add Existing Product to {activeTab === 'BESTSELLERS' ? 'Our Bestsellers' : 'Trending Now'}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {activeTab === 'BESTSELLERS'
                      ? 'Automatically marks the product as Bestseller & shows its BESTSELLER badge.'
                      : 'Adds the selected product directly into Trending Now without duplicating product records.'}
                  </p>
                  <div className="flex gap-2">
                    <select
                      value={selectedProductId}
                      onChange={(e) => setSelectedProductId(e.target.value)}
                      className="flex-1 px-3 py-2.5 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                    >
                      <option value="">Select a product from catalog...</option>
                      {catalog.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku}) — {formatINR(p.basePrice)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={addingItem || !selectedProductId}
                      onClick={handleAddProductItem}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white font-semibold disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Product</span>
                    </button>
                  </div>
                </div>

                {/* Add Collection Card (for Trending Now) */}
                {activeTab === 'TRENDING_NOW' && (
                  <form
                    onSubmit={handleAddCollectionItem}
                    className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3"
                  >
                    <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                      Add Trending Collection Card (Optional)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={collectionDraft.customTitle}
                        onChange={(e) =>
                          setCollectionDraft((p) => ({ ...p, customTitle: e.target.value }))
                        }
                        placeholder="Collection Title"
                        className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                      />
                      <input
                        type="text"
                        value={collectionDraft.customLinkUrl}
                        onChange={(e) =>
                          setCollectionDraft((p) => ({ ...p, customLinkUrl: e.target.value }))
                        }
                        placeholder="/collections or /category/lehengas"
                        className="px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                      />
                      <div className="sm:col-span-2 flex gap-2">
                        <input
                          type="text"
                          value={collectionDraft.customImageUrl}
                          onChange={(e) =>
                            setCollectionDraft((p) => ({ ...p, customImageUrl: e.target.value }))
                          }
                          placeholder="Cloudinary Image URL..."
                          className="flex-1 px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                        />
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--line)] cursor-pointer hover:border-[var(--gold)]">
                          {uploadingColImg ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Upload className="w-4 h-4" />
                          )}
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleUploadImage(e.target.files?.[0], 'collection')}
                          />
                        </label>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={addingItem}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--btn)] text-white font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Collection Card</span>
                    </button>
                  </form>
                )}
              </div>

              {/* Active Items Table */}
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                    Configured Items ({currentItems.length})
                  </h3>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {activeTab === 'BESTSELLERS'
                      ? 'Includes products marked "Mark as Bestseller" in Add/Edit Product form.'
                      : 'Includes products marked "Show in Trending Now" in Add/Edit Product form.'}
                  </span>
                </div>

                {currentItems.length === 0 ? (
                  <p className="py-10 text-center text-[var(--text-muted)]">
                    No items selected yet. Add products above or check &ldquo;
                    {activeTab === 'BESTSELLERS' ? 'Mark as Bestseller' : 'Show in Trending Now'}
                    &rdquo; inside any Product Form.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--line)]">
                    {currentItems.map((item, idx) => {
                      const img =
                        item.product?.images?.[0]?.url ||
                        item.customImageUrl ||
                        '/logo/brand-emblem.jpg';
                      const title = item.product?.name || item.customTitle || 'Item';
                      const sub = item.product
                        ? `${item.product.sku} · ${formatINR(item.product.basePrice)}`
                        : item.customLinkUrl;

                      return (
                        <div
                          key={item.id}
                          className="py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 text-center font-semibold text-[var(--text-muted)]">
                              #{idx + 1}
                            </span>
                            <img
                              src={img}
                              alt={title}
                              className="w-12 h-14 object-cover rounded-lg border border-[var(--line)] shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="font-semibold text-[var(--text-heading)] truncate">
                                  {title}
                                </p>
                                {activeTab === 'BESTSELLERS' && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#1F1619] text-[#F7E7B4] border border-[#C6A04A] text-[9px] font-semibold uppercase tracking-wider">
                                    BESTSELLER
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[var(--text-muted)]">{sub}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {item.product?.id && (
                              <Link
                                href={`/admin/secure-panel-19x08/dashboard/products/${item.product.id}/edit`}
                                className="px-2.5 py-1 rounded-lg border border-[var(--line)] hover:border-[var(--gold)]"
                              >
                                Edit Product
                              </Link>
                            )}
                            <button
                              type="button"
                              disabled={idx === 0 || String(item.id).startsWith('flag_')}
                              onClick={() => handleMoveItem(idx, -1)}
                              className="p-1.5 rounded-lg border border-[var(--line)] disabled:opacity-35"
                              title="Move up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === currentItems.length - 1 ||
                                String(item.id).startsWith('flag_')
                              }
                              onClick={() => handleMoveItem(idx, 1)}
                              className="p-1.5 rounded-lg border border-[var(--line)] disabled:opacity-35"
                              title="Move down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveSectionItem(item.id)}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white"
                              title="Remove from section"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Wedding Card Modal */}
      {cardModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                {editingCardId ? 'Edit Wedding Edit Card' : 'Add Wedding Edit Card'}
              </h3>
              <button type="button" onClick={() => setCardModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCard} className="space-y-3.5">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Uppercase Eyebrow Label *
                </label>
                <input
                  type="text"
                  required
                  value={cardForm.label}
                  onChange={(e) => setCardForm((p) => ({ ...p, label: e.target.value }))}
                  placeholder="e.g. MORNING, DAY ONE"
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Card Title *
                </label>
                <input
                  type="text"
                  required
                  value={cardForm.title}
                  onChange={(e) => setCardForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Haldi & Mehndi"
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Short Editorial Description
                </label>
                <input
                  type="text"
                  value={cardForm.description}
                  onChange={(e) => setCardForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="e.g. Colour you can sit cross-legged in."
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Card Fashion Image (Cloudinary) *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={cardForm.imageUrl}
                    onChange={(e) => setCardForm((p) => ({ ...p, imageUrl: e.target.value }))}
                    placeholder="https://res.cloudinary.com/..."
                    className="flex-1 px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--line)] cursor-pointer hover:border-[var(--gold)]">
                    {uploadingCardImg ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadImage(e.target.files?.[0], 'card')}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Quick Destination Picker (Category / Collection / Product)
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      setCardForm((p) => ({ ...p, destinationUrl: e.target.value }));
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                >
                  <option value="">Select preset destination...</option>
                  {destinationPresets.map((d) => (
                    <option key={d.url + d.label} value={d.url}>
                      {d.label} ({d.url})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Destination URL *
                </label>
                <input
                  type="text"
                  required
                  value={cardForm.destinationUrl}
                  onChange={(e) => setCardForm((p) => ({ ...p, destinationUrl: e.target.value }))}
                  placeholder="/collections"
                  className="w-full px-3 py-2 rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A]"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={cardForm.isActive}
                  onChange={(e) => setCardForm((p) => ({ ...p, isActive: e.target.checked }))}
                />
                <span className="font-medium text-[var(--text-heading)]">
                  Active on Homepage
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setCardModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--line)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCard}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#D6B45C] hover:bg-[#C9A34A] text-white font-semibold"
                >
                  {savingCard && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Card</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Live Preview Modal for The Wedding Edit */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-6xl rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h3 className="font-serif text-lg font-bold text-[var(--text-heading)]">
                Live Storefront Preview — The Wedding Edit
              </h3>
              <button type="button" onClick={() => setPreviewOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <WeddingEditSection
              section={{
                ...(sectionDraft || {}),
                isEnabled: true,
                cards: weddingCards,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
