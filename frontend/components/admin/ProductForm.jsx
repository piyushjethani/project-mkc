'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Sparkles,
  Upload,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  ArrowRight,
  Star,
  ExternalLink,
  Layers,
  Palette,
  Tag,
  DollarSign,
  Info,
  Film,
  Check,
  X,
  Boxes,
  Image as ImageIcon,
  RefreshCw,
  Truck,
} from 'lucide-react';
import {
  getAdminCategories,
  getAdminColors,
  createAdminColor,
  getAdminSizes,
  createAdminSize,
  getAdminFestivals,
  createAdminFestival,
  getAdminOccasions,
  createAdminOccasion,
  getAdminCoupons,
  createAdminProduct,
  updateAdminProduct,
  uploadToCloudinary,
  getCloudinaryStatus,
} from '@/services/admin.service';
import { formatINR, getCloudinaryVideoThumbnailUrl, getOptimizedCloudinaryUrl } from '@/lib/utils';
import { getSettings } from '@/services/settings.service';
import {
  getAdminShippingSettings,
  updateAdminShippingSettings,
} from '@/services/shipment.service';
import { computeProductPricing } from '@/components/store/product/ProductPriceBlock';
import { toast } from 'sonner';

const MAX_IMAGES = 25;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
  'image/avif',
]);
const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|jfif|png|webp|avif)$/i;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25MB

function formatFileSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function getFilenameFromUrl(url, index = 0) {
  try {
    const clean = String(url || '').split('?')[0].split('#')[0];
    const parts = clean.split('/').filter(Boolean);
    const last = parts[parts.length - 1];
    return last ? decodeURIComponent(last) : `product-image-${index + 1}.jpg`;
  } catch {
    return `product-image-${index + 1}.jpg`;
  }
}

function createClientImageId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `img_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

const INPUT_BLUE_CLS =
  'bg-[var(--adm-input-bg)] text-[var(--adm-text)] placeholder:text-[var(--adm-text-muted)] border border-[var(--adm-border)] focus:border-[var(--adm-gold)] focus:outline-none focus:ring-2 focus:ring-amber-500/20 transition-colors rounded-xl';

function buildVariantSku(baseSku, colorName, sizeName) {
  const cleanBase = String(baseSku || 'MC-PROD')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-');
  const colCode = String(colorName || 'CLR')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 3) || 'CLR';
  const szCode = String(sizeName || 'SZ')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 6) || 'SZ';
  return `${cleanBase}-${colCode}-${szCode}`;
}

export default function ProductForm({ initialData = null, isEdit = false }) {
  const router = useRouter();

  // Reference metadata
  const [categories, setCategories] = useState([]);
  const [colors, setColors] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [festivals, setFestivals] = useState([]);
  const [occasions, setOccasions] = useState([]);
  const [showAddOccasion, setShowAddOccasion] = useState(false);
  const [newOccasionName, setNewOccasionName] = useState('');
  const [addingOccasion, setAddingOccasion] = useState(false);
  const [showAddFestival, setShowAddFestival] = useState(false);
  const [newFestivalName, setNewFestivalName] = useState('');
  const [addingFestival, setAddingFestival] = useState(false);

  const handleQuickAddOccasion = async () => {
    const trimmed = newOccasionName.trim();
    if (!trimmed || addingOccasion) return;
    const existing = occasions.find(
      (o) => String(o.name || '').trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      setSelectedOccasionIds((prev) =>
        prev.includes(existing.id) ? prev : [...prev, existing.id]
      );
      setShowAddOccasion(false);
      setNewOccasionName('');
      toast.info(`"${existing.name}" already exists and has been selected.`);
      return;
    }
    setAddingOccasion(true);
    try {
      const created = await createAdminOccasion({ name: trimmed, isActive: true });
      if (created?.id) {
        setOccasions((prev) => [...prev, created]);
        setSelectedOccasionIds((prev) =>
          prev.includes(created.id) ? prev : [...prev, created.id]
        );
        setShowAddOccasion(false);
        setNewOccasionName('');
        toast.success(`Occasion "${created.name}" added and selected.`);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to add occasion.');
    } finally {
      setAddingOccasion(false);
    }
  };

  const handleQuickAddFestival = async () => {
    const trimmed = newFestivalName.trim();
    if (!trimmed || addingFestival) return;
    const existing = festivals.find(
      (f) => String(f.name || '').trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      setSelectedFestivalIds((prev) =>
        prev.includes(existing.id) ? prev : [...prev, existing.id]
      );
      setShowAddFestival(false);
      setNewFestivalName('');
      toast.info(`"${existing.name}" already exists and has been selected.`);
      return;
    }
    setAddingFestival(true);
    try {
      const created = await createAdminFestival({ name: trimmed, isActive: true });
      if (created?.id) {
        setFestivals((prev) => [...prev, created]);
        setSelectedFestivalIds((prev) =>
          prev.includes(created.id) ? prev : [...prev, created.id]
        );
        setShowAddFestival(false);
        setNewFestivalName('');
        toast.success(`Festival / Season "${created.name}" added and selected.`);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to add festival / season.');
    } finally {
      setAddingFestival(false);
    }
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadTargetColorId, setUploadTargetColorId] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef(null);
  const dragCounterRef = useRef(0);
  const objectUrlsRef = useRef(new Set());
  const uploadControllersRef = useRef(new Map());
  const pendingFilesRef = useRef(new Map());

  // Section 1 & 2: Basic Product Information, Description & Pricing
  const [name, setName] = useState(initialData?.name || '');
  const [slug, setSlug] = useState(initialData?.slug || '');
  const [sku, setSku] = useState(initialData?.sku || '');
  const [categoryId, setCategoryId] = useState(initialData?.categoryId || '');
  const [subcategoryId, setSubcategoryId] = useState(initialData?.subcategoryId || '');
  const [shortDescription, setShortDescription] = useState(initialData?.shortDescription || '');
  const [description, setDescription] = useState(initialData?.description || '');

  const [fabric, setFabric] = useState(initialData?.fabric || '');
  const [embroidery, setEmbroidery] = useState(initialData?.embroidery || '');
  const [careInstructions, setCareInstructions] = useState(
    initialData?.careInstructions || 'Dry clean only. Store in protective muslin.'
  );
  const [selectedOccasionIds, setSelectedOccasionIds] = useState(
    initialData?.occasions?.map((o) => o.occasionId || o.occasion?.id).filter(Boolean) || []
  );
  const [selectedFestivalIds, setSelectedFestivalIds] = useState(
    initialData?.festivals?.map((f) => f.festivalId || f.festival?.id).filter(Boolean) || []
  );

  const initialPricing = initialData?.basePrice
    ? computeProductPricing(
      initialData.basePrice,
      initialData.discountType,
      initialData.discountValue
    )
    : null;

  const [basePrice, setBasePrice] = useState(
    initialPricing?.hasDiscount
      ? String(initialPricing.finalPrice)
      : initialData?.basePrice || ''
  );
  const [mrp, setMrp] = useState(
    initialPricing?.hasDiscount ? String(initialPricing.mrp) : initialData?.mrp || ''
  );
  const [discountPct, setDiscountPct] = useState(
    initialPricing?.hasDiscount && initialPricing.percentOff > 0
      ? String(initialPricing.percentOff)
      : ''
  );

  const sellingPriceNum = parseFloat(basePrice) || 0;
  const mrpNum = parseFloat(mrp) || 0;
  const hasCardDiscount = sellingPriceNum > 0 && mrpNum > sellingPriceNum;
  const cardPercentOff = hasCardDiscount
    ? Math.round(((mrpNum - sellingPriceNum) / mrpNum) * 100)
    : 0;

  const handleSellingPriceChange = (val) => {
    setBasePrice(val);
    const nextSell = parseFloat(val) || 0;
    if (nextSell > 0 && mrpNum > nextSell) {
      setDiscountPct(String(Math.round(((mrpNum - nextSell) / mrpNum) * 100)));
    } else {
      setDiscountPct('');
    }
  };

  const handleMrpChange = (val) => {
    setMrp(val);
    const nextMrp = parseFloat(val) || 0;
    if (sellingPriceNum > 0 && nextMrp > sellingPriceNum) {
      setDiscountPct(String(Math.round(((nextMrp - sellingPriceNum) / nextMrp) * 100)));
    } else {
      setDiscountPct('');
    }
  };

  const handleDiscountPercentChange = (val) => {
    setDiscountPct(val);
    const pct = parseFloat(val);
    if (!isNaN(pct) && pct > 0 && pct < 100) {
      if (mrpNum > 0) {
        setBasePrice(String(Math.max(1, Math.round(mrpNum * (1 - pct / 100)))));
      } else if (sellingPriceNum > 0) {
        setMrp(String(Math.max(sellingPriceNum + 1, Math.round(sellingPriceNum / (1 - pct / 100)))));
      }
    } else if (val === '' || pct === 0) {
      setMrp('');
    }
  };
  const [hsnCode, setHsnCode] = useState(initialData?.hsnCode || '6204');
  const [gstRate, setGstRate] = useState(
    initialData?.gstRate !== undefined && initialData?.gstRate !== null ? String(initialData.gstRate) : '5'
  );
  const [weightGrams, setWeightGrams] = useState(String(initialData?.weightGrams || 800));
  const [lengthCm, setLengthCm] = useState(String(initialData?.lengthCm || 35));
  const [breadthCm, setBreadthCm] = useState(String(initialData?.breadthCm || 25));
  const [heightCm, setHeightCm] = useState(String(initialData?.heightCm || 5));
  const [freeDelivery, setFreeDelivery] = useState(Boolean(initialData?.freeDelivery));
  const [applyDeliveryCharge, setApplyDeliveryCharge] = useState(
    initialData?.freeDelivery
      ? false
      : initialData?.applyDeliveryCharge !== undefined
        ? Boolean(initialData.applyDeliveryCharge)
        : true
  );
  const [storeDefaultDeliveryCharge, setStoreDefaultDeliveryCharge] = useState(null);
  const [editingDefaultCharge, setEditingDefaultCharge] = useState(false);
  const [manualDefaultChargeInput, setManualDefaultChargeInput] = useState('');
  const [savingDefaultCharge, setSavingDefaultCharge] = useState(false);
  const [showDiscountOnScreen, setShowDiscountOnScreen] = useState(
    initialData?.showDiscountOnScreen !== false
  );
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [offerCouponCode, setOfferCouponCode] = useState(initialData?.offerCouponCode || '');
  const [offerStripText, setOfferStripText] = useState(initialData?.offerStripText || '');
  const [status, setStatus] = useState(initialData?.status || 'PUBLISHED');
  const [isNew, setIsNew] = useState(
    isEdit ? Boolean(initialData?.isNew || initialData?.isNewArrival) : true
  );
  const [isTrending, setIsTrending] = useState(Boolean(initialData?.isTrending));
  const [isBestSeller, setIsBestSeller] = useState(Boolean(initialData?.isBestSeller));
  const [isFeatured, setIsFeatured] = useState(Boolean(initialData?.isFeatured));

  // Section 3: Media (Images + 1 Video)
  const [images, setImages] = useState(() =>
    (initialData?.images || []).slice(0, MAX_IMAGES).map((img, idx) => ({
      id: img.id || `existing_${idx}_${String(img.url || '').slice(-12)}`,
      url: img.url,
      previewUrl: '',
      fileName: img.fileName || getFilenameFromUrl(img.url, idx),
      fileSize: img.size ?? null,
      fileSignature: '',
      status: 'uploaded',
      progress: 100,
      errorMessage: '',
      provider: 'existing',
      publicId: img.publicId || null,
      altText: img.altText || '',
      colorId: img.colorId || '',
      isPrimary: Boolean(img.isPrimary),
      displayOrder: img.displayOrder ?? idx,
    }))
  );
  const imagesRef = useRef(images);
  imagesRef.current = images;

  const uploadingImages = useMemo(() => images.filter((img) => img.status === 'uploading'), [images]);
  const isUploading = uploadingImages.length > 0;
  const uploadProgress = useMemo(() => {
    if (uploadingImages.length === 0) return 0;
    return Math.round(
      uploadingImages.reduce((sum, img) => sum + (img.progress || 0), 0) / uploadingImages.length
    );
  }, [uploadingImages]);

  const [manualImageUrl, setManualImageUrl] = useState('');

  const [productVideo, setProductVideo] = useState(
    initialData?.videos?.[0]
      ? {
        url: initialData.videos[0].url,
        publicId: initialData.videos[0].publicId || null,
        thumbnail:
          initialData.videos[0].thumbnail ||
          getCloudinaryVideoThumbnailUrl(initialData.videos[0].url) ||
          '',
        title: initialData.videos[0].title || '',
      }
      : null
  );
  const [manualVideoUrl, setManualVideoUrl] = useState('');
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const replaceInputRef = useRef(null);
  const replaceTargetIndexRef = useRef(null);

  // Section 4 & 5: Colors, Color-Wise Info/Images, Custom Size & Multi-Variant Sizing Matrix
  const [selectedColorIds, setSelectedColorIds] = useState(() => {
    const fromColorVars = (initialData?.colorVariants || []).map((cv) => cv.colorId).filter(Boolean);
    const fromVariants = (initialData?.variants || []).map((v) => v.colorId).filter(Boolean);
    return Array.from(new Set([...fromColorVars, ...fromVariants]));
  });
  const [colorDetails, setColorDetails] = useState(() => {
    const initialMap = {};
    (initialData?.colorVariants || []).forEach((cv) => {
      if (cv?.colorId) {
        initialMap[cv.colorId] = {
          title: cv.title || '',
          shortDescription: cv.shortDescription || '',
          slug: cv.slug || '',
        };
      }
    });
    return initialMap;
  });
  const [colorDragOverId, setColorDragOverId] = useState(null);
  const colorFileInputRefs = useRef({});
  const [pendingSizeRemoval, setPendingSizeRemoval] = useState(null);
  const [colorToAdd, setColorToAdd] = useState('');
  const [customSizeName, setCustomSizeName] = useState('');
  const [isCreatingSize, setIsCreatingSize] = useState(false);

  const [isAddColorModalOpen, setIsAddColorModalOpen] = useState(false);
  const [targetVariantIndex, setTargetVariantIndex] = useState(null);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#008080');
  const [isCreatingColor, setIsCreatingColor] = useState(false);

  const [variants, setVariants] = useState(
    initialData?.variants?.map((v) => ({
      sku: v.sku || '',
      colorId: v.colorId || '',
      sizeId: v.sizeId || '',
      stock: v.stock !== undefined && v.stock !== null ? Number(v.stock) : 5,
      priceOverride: v.priceOverride !== undefined && v.priceOverride !== null ? String(v.priceOverride) : '',
    })) || []
  );

  // Load Metadata
  useEffect(() => {
    getSettings()
      .then((s) => {
        if (s && s.defaultDeliveryCharge !== undefined) {
          setStoreDefaultDeliveryCharge(Number(s.defaultDeliveryCharge));
        }
      })
      .catch(() => { });

    getAdminCoupons()
      .then((list) => {
        setAvailableCoupons(Array.isArray(list) ? list : []);
      })
      .catch(() => { });

    async function fetchMeta() {
      try {
        const [cats, cols, szs, fsts, occs] = await Promise.all([
          getAdminCategories(),
          getAdminColors(),
          getAdminSizes(),
          getAdminFestivals(),
          getAdminOccasions(),
        ]);
        setCategories(cats || []);
        setColors(cols || []);
        setSizes(szs || []);
        setFestivals(fsts || []);
        setOccasions(occs || []);

        if (!categoryId && cats && cats.length > 0) {
          setCategoryId(cats[0].id);
        }

        // Default initial color/size on brand-new product if none configured yet
        if (!isEdit && cols?.length > 0 && szs?.length > 0) {
          setSelectedColorIds((prev) => (prev.length > 0 ? prev : [cols[0].id]));
          setVariants((prev) => {
            if (prev.length > 0) return prev;
            const defaultSize = szs.find((s) => s.name === 'M') || szs[0];
            return [
              {
                sku: buildVariantSku(sku || 'MC-PROD', cols[0].name, defaultSize.name),
                colorId: cols[0].id,
                sizeId: defaultSize.id,
                stock: 10,
                priceOverride: '',
              },
            ];
          });
        }

        if (!isEdit && typeof window !== 'undefined') {
          const urlFestivalId = new URLSearchParams(window.location.search).get('festivalId');
          if (urlFestivalId) {
            setSelectedFestivalIds((prev) =>
              prev.includes(urlFestivalId) ? prev : [...prev, urlFestivalId]
            );
          }
        }
      } catch (err) {
        console.error('Failed to load catalog metadata:', err);
      }
      try {
        const cldStatus = await getCloudinaryStatus();
        if (cldStatus && cldStatus.ok === false && cldStatus.message) {
          setUploadError(cldStatus.message);
        }
      } catch { }
    }
    fetchMeta();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep selectedColorIds synced when variants manually pick an additional color
  useEffect(() => {
    const variantColorIds = variants.map((v) => v.colorId).filter(Boolean);
    const missing = variantColorIds.filter((cid) => !selectedColorIds.includes(cid));
    if (missing.length > 0) {
      setSelectedColorIds((prev) => Array.from(new Set([...prev, ...missing])));
    }
  }, [variants, selectedColorIds]);

  const scrollToSection = (id) => {
    if (typeof document === 'undefined') return;
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Clean up object URLs & abort in-flight uploads on unmount, plus prevent browser from opening dropped files
  useEffect(() => {
    const preventBrowserFileDrop = (e) => {
      if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files')) {
        e.preventDefault();
      }
    };
    window.addEventListener('dragover', preventBrowserFileDrop);
    window.addEventListener('drop', preventBrowserFileDrop);

    const controllersMap = uploadControllersRef.current;
    const urlsSet = objectUrlsRef.current;
    const filesMap = pendingFilesRef.current;

    return () => {
      window.removeEventListener('dragover', preventBrowserFileDrop);
      window.removeEventListener('drop', preventBrowserFileDrop);
      controllersMap.forEach((ctrl) => {
        try {
          ctrl.abort();
        } catch { }
      });
      controllersMap.clear();
      urlsSet.forEach((blobUrl) => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch { }
      });
      urlsSet.clear();
      filesMap.clear();
    };
  }, []);

  const uploadSingleImageEntry = useCallback(async (entryId, file) => {
    const controller = new AbortController();
    uploadControllersRef.current.set(entryId, controller);
    let lastReportedPct = 5;

    try {
      const res = await uploadToCloudinary(
        file,
        (pct) => {
          if (pct - lastReportedPct < 5 && pct < 100) return;
          lastReportedPct = pct;
          setImages((prev) =>
            prev.map((item) =>
              item.id === entryId && item.status === 'uploading'
                ? { ...item, progress: pct }
                : item
            )
          );
        },
        { signal: controller.signal, folder: 'muskancollection' }
      );

      uploadControllersRef.current.delete(entryId);
      pendingFilesRef.current.delete(entryId);

      setImages((prev) =>
        prev.map((item) =>
          item.id === entryId
            ? {
              ...item,
              url: res.url,
              publicId: res.publicId || null,
              provider: res.provider || 'cloudinary',
              status: 'uploaded',
              progress: 100,
              errorMessage: '',
            }
            : item
        )
      );
      return { ok: true, provider: res.provider };
    } catch (err) {
      uploadControllersRef.current.delete(entryId);
      if (err?.isCanceled || controller.signal.aborted) {
        return { ok: false, canceled: true };
      }
      const message = err?.message || 'Upload failed. Please retry or remove this image.';
      setImages((prev) =>
        prev.map((item) =>
          item.id === entryId
            ? {
              ...item,
              status: 'error',
              progress: 0,
              errorMessage: message,
            }
            : item
        )
      );
      return { ok: false, error: message };
    }
  }, []);

  const processSelectedFiles = useCallback(
    async (rawFiles, explicitColorId = undefined) => {
      const files = Array.from(rawFiles || []);
      if (files.length === 0) return;

      setUploadError('');
      const targetColorId = explicitColorId !== undefined ? explicitColorId : uploadTargetColorId;

      const currentImages = imagesRef.current;
      if (currentImages.length >= MAX_IMAGES) {
        const msg = `Maximum ${MAX_IMAGES} images allowed per product. Remove an existing image to upload another.`;
        setUploadError(msg);
        toast.warning(msg);
        return;
      }

      const existingSignatures = new Set(
        currentImages.map((img) => img.fileSignature).filter(Boolean)
      );
      const batchSignatures = new Set();
      const validFiles = [];
      const issues = [];

      for (const f of files) {
        const mime = String(f.type || '').toLowerCase();
        const fileName = String(f.name || 'image');
        const mimeOk = ALLOWED_IMAGE_TYPES.has(mime);
        const extOk = ALLOWED_IMAGE_EXT_RE.test(fileName);
        if (!mimeOk && !extOk) {
          issues.push(`"${fileName}": invalid format (only JPG, JPEG, PNG, WebP, or AVIF allowed)`);
          continue;
        }
        if (f.size <= 0) {
          issues.push(`"${fileName}": file appears empty`);
          continue;
        }
        if (f.size > MAX_IMAGE_BYTES) {
          issues.push(`"${fileName}": exceeds 25 MB limit (${formatFileSize(f.size)})`);
          continue;
        }
        const sig = `${fileName}::${f.size}::${f.lastModified || 0}`;
        if (existingSignatures.has(sig) || batchSignatures.has(sig)) {
          issues.push(`"${fileName}": duplicate image already selected`);
          continue;
        }
        batchSignatures.add(sig);
        validFiles.push({ file: f, sig });
      }

      const remainingSlots = Math.max(0, MAX_IMAGES - currentImages.length);
      let filesToProcess = validFiles;
      if (validFiles.length > remainingSlots) {
        issues.push(
          `Only ${remainingSlots} more image(s) allowed (maximum ${MAX_IMAGES} per product); extra files skipped`
        );
        filesToProcess = validFiles.slice(0, remainingSlots);
      }

      if (issues.length > 0) {
        const summaryMsg = issues.slice(0, 3).join('; ') + (issues.length > 3 ? ` (+${issues.length - 3} more)` : '');
        setUploadError(summaryMsg);
        toast.error(summaryMsg, { duration: 5000 });
      }

      if (filesToProcess.length === 0) return;

      const assignedColorObj = colors.find((c) => c.id === targetColorId);
      const hasPrimaryForScope = targetColorId
        ? currentImages.some((img) => img.isPrimary && img.colorId === targetColorId)
        : currentImages.some((img) => img.isPrimary);

      const newEntries = filesToProcess.map(({ file, sig }, idx) => {
        const id = createClientImageId();
        const previewUrl = URL.createObjectURL(file);
        objectUrlsRef.current.add(previewUrl);
        pendingFilesRef.current.set(id, file);
        return {
          id,
          url: '',
          previewUrl,
          fileName: file.name,
          fileSize: file.size,
          fileSignature: sig,
          status: 'uploading',
          progress: 5,
          errorMessage: '',
          provider: '',
          publicId: null,
          altText: assignedColorObj
            ? `${name || 'Product'} - ${assignedColorObj.name} view`
            : `${name || 'Product'} view`,
          colorId: targetColorId || '',
          isPrimary: !hasPrimaryForScope && idx === 0,
          displayOrder: currentImages.length + idx,
        };
      });

      setImages((prev) => [...prev, ...newEntries].slice(0, MAX_IMAGES));

      // Upload up to 3 files concurrently for fast feedback without overwhelming the browser
      const queue = filesToProcess.map(({ file }, idx) => ({
        entryId: newEntries[idx].id,
        file,
      }));
      const results = [];
      const concurrency = Math.min(3, queue.length);
      let cursor = 0;

      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (cursor < queue.length) {
            const next = queue[cursor++];
            if (!next) break;
            const res = await uploadSingleImageEntry(next.entryId, next.file);
            results.push(res);
          }
        })
      );

      const succeeded = results.filter((r) => r.ok).length;
      const failed = results.filter((r) => !r.ok && !r.canceled);
      if (failed.length > 0) {
        const firstErr = failed[0].error || 'Some images failed to upload.';
        setUploadError((prev) => (prev ? `${prev}; ${firstErr}` : firstErr));
        toast.error(`${failed.length} image(s) failed to upload: ${firstErr}`, { duration: 5000 });
      }
      if (succeeded > 0) {
        toast.success(`Uploaded ${succeeded} image(s) successfully!`);
      }
    },
    [colors, name, uploadTargetColorId, uploadSingleImageEntry]
  );

  // File input change handler
  const handleFileUpload = (e) => {
    const selected = Array.from(e.target.files || []);
    // Reset immediately so picking the exact same file again still triggers onChange
    e.target.value = '';
    if (selected.length === 0) return;
    processSelectedFiles(selected);
  };

  const handleRetryImage = async (index) => {
    const target = images[index];
    if (!target) return;
    const file = pendingFilesRef.current.get(target.id);
    if (!file) {
      toast.error('Original file is no longer in memory. Please remove and select it again.');
      return;
    }
    setUploadError('');
    setImages((prev) =>
      prev.map((img) =>
        img.id === target.id
          ? { ...img, status: 'uploading', progress: 5, errorMessage: '' }
          : img
      )
    );
    const res = await uploadSingleImageEntry(target.id, file);
    if (res.ok) {
      toast.success(`Uploaded "${target.fileName}" successfully!`);
    } else if (!res.canceled) {
      setUploadError(res.error || 'Retry upload failed.');
      toast.error(res.error || 'Retry upload failed.');
    }
  };

  // Drag & Drop handlers on dropzone
  const handleDropzoneDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (imagesRef.current.length < MAX_IMAGES) {
      setIsDragging(true);
    }
  };

  const handleDropzoneDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = imagesRef.current.length >= MAX_IMAGES ? 'none' : 'copy';
    }
  };

  const handleDropzoneDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDropzoneDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer?.files || []);
    if (droppedFiles.length === 0) return;
    processSelectedFiles(droppedFiles);
  };

  const handleAddManualImage = () => {
    const cleanUrl = manualImageUrl.trim();
    if (!cleanUrl) return;
    if (images.length >= MAX_IMAGES) {
      toast.warning(`Maximum ${MAX_IMAGES} images allowed per product.`);
      return;
    }
    if (!/^(\/|https?:\/\/)/i.test(cleanUrl)) {
      toast.error('Enter a valid image URL starting with https://, http://, or /uploads/');
      return;
    }
    const assignedColorObj = colors.find((c) => c.id === uploadTargetColorId);
    setImages((prev) =>
      [
        ...prev,
        {
          id: createClientImageId(),
          url: cleanUrl,
          previewUrl: '',
          fileName: getFilenameFromUrl(cleanUrl, prev.length),
          fileSize: null,
          fileSignature: `url::${cleanUrl}`,
          status: 'uploaded',
          progress: 100,
          errorMessage: '',
          provider: 'url',
          publicId: null,
          altText: assignedColorObj
            ? `${name || 'Product'} - ${assignedColorObj.name} view`
            : `${name || 'Product'} view`,
          colorId: uploadTargetColorId || '',
          isPrimary: prev.length === 0,
          displayOrder: prev.length,
        },
      ].slice(0, MAX_IMAGES)
    );
    setManualImageUrl('');
    toast.info('Image added to gallery');
  };

  const handleSetPrimaryImage = (index) => {
    setImages((prev) => {
      const targetColorId = prev[index]?.colorId || '';
      return prev.map((img, i) => {
        const imgColorId = img.colorId || '';
        if (targetColorId) {
          // Per-color primary isolation: updating Blue primary never unsets Olive primary
          return imgColorId === targetColorId ? { ...img, isPrimary: i === index } : img;
        }
        return !imgColorId ? { ...img, isPrimary: i === index } : img;
      });
    });
  };

  const handleMoveImageWithinGroup = (targetId, direction, groupColorId = '') => {
    setImages((prev) => {
      const next = [...prev];
      const groupIndices = [];
      next.forEach((img, i) => {
        if ((img.colorId || '') === (groupColorId || '')) groupIndices.push(i);
      });
      const currentPosInGroup = groupIndices.findIndex((i) => next[i].id === targetId);
      const swapPosInGroup = currentPosInGroup + direction;
      if (currentPosInGroup < 0 || swapPosInGroup < 0 || swapPosInGroup >= groupIndices.length) {
        return prev;
      }
      const idxA = groupIndices[currentPosInGroup];
      const idxB = groupIndices[swapPosInGroup];
      const temp = next[idxA];
      next[idxA] = next[idxB];
      next[idxB] = temp;
      return next.map((img, i) => ({ ...img, displayOrder: i }));
    });
  };

  const handleUpdateImageColor = (index, colorId) => {
    setImages((prev) =>
      prev.map((img, i) => (i === index ? { ...img, colorId } : img))
    );
  };

  const handleMoveImage = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next.map((img, i) => ({ ...img, displayOrder: i }));
    });
  };

  const handleRemoveImage = (index) => {
    const target = images[index];
    if (target) {
      const controller = uploadControllersRef.current.get(target.id);
      if (controller) {
        try {
          controller.abort();
        } catch { }
        uploadControllersRef.current.delete(target.id);
      }
      pendingFilesRef.current.delete(target.id);
      if (target.previewUrl && objectUrlsRef.current.has(target.previewUrl)) {
        try {
          URL.revokeObjectURL(target.previewUrl);
        } catch { }
        objectUrlsRef.current.delete(target.previewUrl);
      }
    }

    const normalizedOption = {};
    // Ensure remaining color images still keep one primary image per color if needed
    setImages((prev) => {
      const updated = prev.filter((_, i) => i !== index);
      if (updated.length > 0 && !updated.some((img) => img.isPrimary)) {
        updated[0] = { ...updated[0], isPrimary: true };
      }
      if (target?.colorId) {
        const hasColorPrimary = updated.some(
          (img) => img.colorId === target.colorId && img.isPrimary
        );
        if (!hasColorPrimary) {
          const firstForColorIdx = updated.findIndex((img) => img.colorId === target.colorId);
          if (firstForColorIdx >= 0) {
            updated[firstForColorIdx] = { ...updated[firstForColorIdx], isPrimary: true };
          }
        }
      }
      void normalizedOption;
      return updated.map((img, i) => ({ ...img, displayOrder: i }));
    });
  };

  // Replace a single existing/uploaded image in place (preserving slot, primary flag & color mapping)
  const handleTriggerReplaceImage = (index) => {
    replaceTargetIndexRef.current = index;
    replaceInputRef.current?.click();
  };

  const handleReplaceImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const idx = replaceTargetIndexRef.current;
    replaceTargetIndexRef.current = null;
    if (!file || idx === null || idx === undefined || !imagesRef.current[idx]) return;

    const mime = String(file.type || '').toLowerCase();
    const fileName = String(file.name || 'image');
    if (!ALLOWED_IMAGE_TYPES.has(mime) && !ALLOWED_IMAGE_EXT_RE.test(fileName)) {
      toast.error(`"${fileName}": only JPG, JPEG, PNG, WebP, or AVIF images are allowed.`);
      return;
    }
    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      toast.error(`"${fileName}": image must be between 1 B and 25 MB.`);
      return;
    }

    const targetItem = imagesRef.current[idx];
    const newPreviewUrl = URL.createObjectURL(file);
    objectUrlsRef.current.add(newPreviewUrl);
    if (targetItem.previewUrl && objectUrlsRef.current.has(targetItem.previewUrl)) {
      try {
        URL.revokeObjectURL(targetItem.previewUrl);
      } catch { }
      objectUrlsRef.current.delete(targetItem.previewUrl);
    }

    setImages((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
            ...item,
            previewUrl: newPreviewUrl,
            fileName: file.name,
            fileSize: file.size,
            fileSignature: `${file.name}::${file.size}::${file.lastModified || 0}`,
            status: 'uploading',
            progress: 5,
            errorMessage: '',
          }
          : item
      )
    );
    pendingFilesRef.current.set(targetItem.id, file);
    const res = await uploadSingleImageEntry(targetItem.id, file);
    if (res.ok) {
      toast.success(`Replaced image #${idx + 1} via Cloudinary!`);
    } else if (!res.canceled) {
      toast.error(res.error || 'Failed to replace image.');
    }
  };

  // Video Handlers (Cloudinary MP4 / MOV / WebM up to 100 MB)
  const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v']);
  const ALLOWED_VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v)$/i;
  const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

  const handleVideoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const mime = String(file.type || '').toLowerCase();
    const fileName = String(file.name || 'video');
    if (!ALLOWED_VIDEO_TYPES.has(mime) && !ALLOWED_VIDEO_EXT_RE.test(fileName)) {
      toast.error('Unsupported video format. Please upload MP4, MOV, or WebM.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_VIDEO_BYTES) {
      toast.error('Product video size must be under 100 MB.');
      return;
    }

    const tempVideoUrl = URL.createObjectURL(file);
    objectUrlsRef.current.add(tempVideoUrl);
    setProductVideo({
      url: tempVideoUrl,
      previewUrl: tempVideoUrl,
      publicId: null,
      thumbnail: '',
      title: `${name || 'Product'} Video`,
      fileName: file.name,
      fileSize: file.size,
      isUploading: true,
    });

    setIsUploadingVideo(true);
    setVideoUploadProgress(5);
    try {
      const res = await uploadToCloudinary(file, (pct) => setVideoUploadProgress(pct), {
        folder: 'muskancollection/videos',
      });
      if (objectUrlsRef.current.has(tempVideoUrl)) {
        try {
          URL.revokeObjectURL(tempVideoUrl);
        } catch { }
        objectUrlsRef.current.delete(tempVideoUrl);
      }
      setProductVideo({
        url: res.url,
        publicId: res.publicId || null,
        thumbnail: res.thumbnailUrl || getCloudinaryVideoThumbnailUrl(res.url) || '',
        title: `${name || 'Product'} Video`,
        fileName: file.name,
        fileSize: file.size,
        isUploading: false,
      });
      toast.success('Product video uploaded to Cloudinary!');
    } catch (err) {
      console.error('Video upload error:', err);
      setProductVideo(null);
      if (objectUrlsRef.current.has(tempVideoUrl)) {
        try {
          URL.revokeObjectURL(tempVideoUrl);
        } catch { }
        objectUrlsRef.current.delete(tempVideoUrl);
      }
      toast.error(err?.message || 'Video upload failed. Please try again or paste a video URL.');
    } finally {
      setIsUploadingVideo(false);
      setVideoUploadProgress(0);
    }
  };

  const handleAddManualVideo = () => {
    const clean = manualVideoUrl.trim();
    if (!clean) return;
    setProductVideo({
      url: clean,
      publicId: null,
      thumbnail: getCloudinaryVideoThumbnailUrl(clean) || '',
      title: `${name || 'Product'} Video`,
    });
    setManualVideoUrl('');
    toast.info('Product video link attached');
  };

  const handleRemoveVideo = () => {
    if (productVideo?.previewUrl && objectUrlsRef.current.has(productVideo.previewUrl)) {
      try {
        URL.revokeObjectURL(productVideo.previewUrl);
      } catch { }
      objectUrlsRef.current.delete(productVideo.previewUrl);
    }
    setProductVideo(null);
    toast.info('Product video removed');
  };

  const handleUpdateColorDetail = (colorId, field, value) => {
    setColorDetails((prev) => ({
      ...prev,
      [colorId]: {
        title: prev[colorId]?.title ?? '',
        shortDescription: prev[colorId]?.shortDescription ?? '',
        slug: prev[colorId]?.slug ?? '',
        [field]: value,
      },
    }));
  };

  // Color Management Handlers
  const handleAddExistingColorToProduct = (cid) => {
    if (!cid) return;
    if (selectedColorIds.includes(cid)) {
      toast.info('This color is already added to the product.');
      setColorToAdd('');
      return;
    }
    const colorObj = colors.find((c) => c.id === cid);
    setSelectedColorIds((prev) => [...prev, cid]);
    setColorDetails((prev) => ({
      ...prev,
      [cid]: prev[cid] || {
        title: name.trim() && colorObj?.name ? `${name.trim()} – ${colorObj.name}` : '',
        shortDescription: '',
        slug: '',
      },
    }));
    setColorToAdd('');

    // Auto-seed default M or first size variant row for newly added color if it has none yet
    if (sizes.length > 0 && !variants.some((v) => v.colorId === cid)) {
      const defaultSize = sizes.find((s) => s.name === 'M') || sizes[0];
      setVariants((prev) => [
        ...prev,
        {
          sku: buildVariantSku(sku || 'MC-PROD', colorObj?.name, defaultSize.name),
          colorId: cid,
          sizeId: defaultSize.id,
          stock: 10,
          priceOverride: '',
        },
      ]);
    }
  };

  const handleRemoveColorFromProduct = (cid) => {
    setSelectedColorIds((prev) => prev.filter((id) => id !== cid));
    setVariants((prev) => prev.filter((v) => v.colorId !== cid));
    setColorDetails((prev) => {
      const next = { ...prev };
      delete next[cid];
      return next;
    });
    setImages((prev) => prev.map((img) => (img.colorId === cid ? { ...img, colorId: '' } : img)));
    if (uploadTargetColorId === cid) setUploadTargetColorId('');
  };

  // Add a size to one color independently
  const handleAddSizeForColor = (colorObj, sizeObj) => {
    const exists = variants.some((v) => v.colorId === colorObj.id && v.sizeId === sizeObj.id);
    if (exists) return;
    setVariants((prev) => [
      ...prev,
      {
        sku: buildVariantSku(sku || 'MC-PROD', colorObj.name, sizeObj.name),
        colorId: colorObj.id,
        sizeId: sizeObj.id,
        stock: 10,
        priceOverride: '',
      },
    ]);
  };

  // Remove a size from ONLY that specific color (confirm first if stock > 0)
  const executeRemoveSizeForColor = (colorId, sizeId) => {
    setVariants((prev) => prev.filter((v) => !(v.colorId === colorId && v.sizeId === sizeId)));
    setPendingSizeRemoval(null);
  };

  const handleRemoveSizeForColor = (colorObj, sizeObj) => {
    const existing = variants.find(
      (v) => v.colorId === colorObj.id && v.sizeId === sizeObj.id
    );
    if (!existing) return;

    const currentStock = Number(existing.stock) || 0;
    if (currentStock > 0) {
      setPendingSizeRemoval({ colorObj, sizeObj, stock: currentStock });
      return;
    }

    executeRemoveSizeForColor(colorObj.id, sizeObj.id);
  };

  // Add custom size to MySQL metadata
  const handleCreateCustomSize = async (e) => {
    if (e) e.preventDefault();
    const clean = customSizeName.trim();
    if (!clean) {
      toast.error('Enter a size name (e.g. 6XL, 28, Petite)');
      return;
    }
    setIsCreatingSize(true);
    try {
      const created = await createAdminSize({ name: clean });
      setSizes((prev) => {
        if (prev.some((s) => s.id === created.id)) return prev;
        return [...prev, created];
      });
      setCustomSizeName('');
      toast.success(`Size "${created.name}" ready to select for any color!`);
    } catch (err) {
      console.error('Failed to create custom size:', err);
      toast.error(err?.message || 'Could not add custom size.');
    } finally {
      setIsCreatingSize(false);
    }
  };

  // Matrix row handlers
  const handleAddVariantRow = () => {
    const defaultColor =
      colors.find((c) => selectedColorIds.includes(c.id)) || colors[0] || { id: '', name: 'CLR' };
    const usedForColor = new Set(
      variants.filter((v) => v.colorId === defaultColor.id).map((v) => v.sizeId)
    );
    const unusedSize = sizes.find((s) => !usedForColor.has(s.id)) || sizes[0] || { id: '', name: 'SZ' };
    setVariants((prev) => [
      ...prev,
      {
        sku: buildVariantSku(sku || 'MC-PROD', defaultColor.name, unusedSize.name),
        colorId: defaultColor.id,
        sizeId: unusedSize.id,
        stock: 5,
        priceOverride: '',
      },
    ]);
  };

  const handleUpdateVariant = (index, field, value) => {
    setVariants((prev) => {
      const next = [...prev];
      const current = { ...next[index], [field]: value };
      // Regenerate auto-SKU cleanly if user hasn't customized away or when color/size changes and SKU matches old auto pattern
      if ((field === 'colorId' || field === 'sizeId') && (!current.sku || current.sku.startsWith((sku || 'MC-PROD').toUpperCase()))) {
        const colName = colors.find((c) => c.id === current.colorId)?.name;
        const szName = sizes.find((s) => s.id === current.sizeId)?.name;
        if (colName && szName) {
          current.sku = buildVariantSku(sku || 'MC-PROD', colName, szName);
        }
      }
      next[index] = current;
      return next;
    });
  };

  const handleRemoveVariant = (index) => {
    if (variants.length <= 1) {
      toast.warning('At least one variant row is required.');
      return;
    }
    setVariants((prev) => prev.filter((_, i) => i !== index));
  };

  // Create new color modal handler
  const handleCreateColor = async (e) => {
    if (e) e.preventDefault();
    if (!newColorName.trim()) {
      toast.error('Please enter a color name (e.g. Salmon Pink, Navy Blue)');
      return;
    }

    let formattedHex = newColorHex.trim();
    if (!formattedHex.startsWith('#')) formattedHex = '#' + formattedHex;
    if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(formattedHex)) {
      toast.error('Please enter a valid hex color code (e.g. #FA8072 or #000000)');
      return;
    }

    setIsCreatingColor(true);
    try {
      const created = await createAdminColor({
        name: newColorName.trim(),
        hex: formattedHex,
      });

      toast.success(`Color "${created.name}" ready!`);
      setColors((prev) => {
        if (prev.some((c) => c.id === created.id)) return prev;
        return [...prev, created];
      });

      if (targetVariantIndex !== null && targetVariantIndex >= 0 && targetVariantIndex < variants.length) {
        handleUpdateVariant(targetVariantIndex, 'colorId', created.id);
      } else {
        setSelectedColorIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
        setColorDetails((prev) => ({
          ...prev,
          [created.id]: prev[created.id] || {
            title: name.trim() ? `${name.trim()} – ${created.name}` : '',
            shortDescription: '',
            slug: '',
          },
        }));
        if (sizes.length > 0 && !variants.some((v) => v.colorId === created.id)) {
          const defaultSize = sizes.find((s) => s.name === 'M') || sizes[0];
          setVariants((prev) => [
            ...prev,
            {
              sku: buildVariantSku(sku || 'MC-PROD', created.name, defaultSize.name),
              colorId: created.id,
              sizeId: defaultSize.id,
              stock: 10,
              priceOverride: '',
            },
          ]);
        }
      }

      setIsAddColorModalOpen(false);
      setNewColorName('');
      setNewColorHex('#008080');
      setTargetVariantIndex(null);
    } catch (err) {
      console.error('Failed to create color:', err);
      toast.error(err?.message || 'Failed to create color');
    } finally {
      setIsCreatingColor(false);
    }
  };

  // Duplicate checks & Inventory Summary metrics
  const duplicateRowIndices = useMemo(() => {
    const comboCounts = new Map();
    const skuCounts = new Map();
    variants.forEach((v) => {
      if (v.colorId && v.sizeId) {
        const ck = `${v.colorId}::${v.sizeId}`;
        comboCounts.set(ck, (comboCounts.get(ck) || 0) + 1);
      }
      const cleanSku = String(v.sku || '').trim().toUpperCase();
      if (cleanSku) {
        skuCounts.set(cleanSku, (skuCounts.get(cleanSku) || 0) + 1);
      }
    });

    const dupes = new Set();
    variants.forEach((v, idx) => {
      const ck = v.colorId && v.sizeId ? `${v.colorId}::${v.sizeId}` : '';
      const cleanSku = String(v.sku || '').trim().toUpperCase();
      if ((ck && comboCounts.get(ck) > 1) || (cleanSku && skuCounts.get(cleanSku) > 1)) {
        dupes.add(idx);
      }
    });
    return dupes;
  }, [variants]);

  const inventorySummary = useMemo(() => {
    const totalUnits = variants.reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0);
    const outCount = variants.filter((v) => (Number(v.stock) || 0) === 0).length;
    const lowCount = variants.filter((v) => {
      const st = Number(v.stock) || 0;
      return st > 0 && st <= 5;
    }).length;
    const uniqueSizes = new Set(variants.map((v) => v.sizeId).filter(Boolean));
    const perColor = selectedColorIds.map((cid) => {
      const col = colors.find((c) => c.id === cid);
      const colVars = variants.filter((v) => v.colorId === cid);
      return {
        id: cid,
        name: col?.name || 'Color',
        hex: col?.hex || '#111111',
        variantCount: colVars.length,
        stockUnits: colVars.reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0),
        imageCount: images.filter((img) => img.colorId === cid).length,
      };
    });
    return {
      totalVariants: variants.length,
      totalColors: selectedColorIds.length,
      totalSizes: uniqueSizes.size,
      totalUnits,
      outCount,
      lowCount,
      perColor,
    };
  }, [variants, selectedColorIds, colors, images]);

  // Submit Product
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error('Please enter a product name');
      scrollToSection('sec-basic');
      return;
    }
    if (!sku.trim()) {
      toast.error('Please enter a unique base SKU code');
      scrollToSection('sec-basic');
      return;
    }
    if (!categoryId) {
      toast.error('Please select a category');
      scrollToSection('sec-basic');
      return;
    }
    if (!basePrice || isNaN(basePrice) || parseFloat(basePrice) <= 0) {
      toast.error('Please enter a valid selling price');
      scrollToSection('sec-pricing');
      return;
    }
    if (mrp !== '' && !isNaN(parseFloat(mrp)) && parseFloat(mrp) > 0 && parseFloat(mrp) < parseFloat(basePrice)) {
      toast.error('MRP / Comparative Price must be greater than or equal to Base Selling Price');
      scrollToSection('sec-pricing');
      return;
    }
    if (isUploadingVideo || productVideo?.isUploading) {
      toast.error('Please wait for the product video upload to finish before saving.');
      scrollToSection('sec-images');
      return;
    }
    if (images.some((img) => img.status === 'uploading')) {
      toast.error('Please wait for image uploads to finish before saving.');
      scrollToSection('sec-images');
      return;
    }
    if (images.some((img) => img.status === 'error')) {
      toast.error('Some images failed to upload. Retry or remove failed images before saving.');
      scrollToSection('sec-images');
      return;
    }
    const readyImages = images.filter(
      (img) => img.status === 'uploaded' && img.url && !String(img.url).startsWith('blob:')
    );
    if (readyImages.length === 0) {
      toast.error('Please upload or add at least one product image');
      scrollToSection('sec-images');
      return;
    }
    if (variants.length === 0) {
      toast.error('Please add at least one Color + Size variant in the matrix');
      scrollToSection('sec-matrix');
      return;
    }
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      if (!v.colorId || !v.sizeId) {
        toast.error(`Variant row #${i + 1} must select both a Color and a Size.`);
        scrollToSection('sec-matrix');
        return;
      }
      const st = Number(v.stock);
      if (!Number.isInteger(st) || st < 0) {
        toast.error(`Variant row #${i + 1} stock must be a non-negative whole number.`);
        scrollToSection('sec-matrix');
        return;
      }
    }
    if (duplicateRowIndices.size > 0) {
      toast.error('Remove duplicate Color + Size combinations or duplicate Variant SKUs before saving.');
      scrollToSection('sec-matrix');
      return;
    }

    setIsSubmitting(true);
    try {
      const sellPriceVal = parseFloat(basePrice);
      const mrpVal = parseFloat(mrp);
      const hasMrpDiscount = !isNaN(mrpVal) && mrpVal > sellPriceVal;

      const payload = {
        name: name.trim(),
        slug: slug.trim() || undefined,
        sku: sku.trim().toUpperCase(),
        categoryId,
        subcategoryId: subcategoryId || null,
        shortDescription: shortDescription.trim() || null,
        description: description.trim() || null,
        fabric: fabric.trim() || null,
        embroidery: embroidery.trim() || null,
        careInstructions: careInstructions.trim() || null,
        basePrice: hasMrpDiscount ? mrpVal : sellPriceVal,
        discountType: hasMrpDiscount ? 'FIXED' : 'NONE',
        discountValue: hasMrpDiscount ? Number((mrpVal - sellPriceVal).toFixed(2)) : 0,
        showDiscountOnScreen: Boolean(showDiscountOnScreen),
        offerCouponCode: offerCouponCode.trim() ? offerCouponCode.trim().toUpperCase() : null,
        offerStripText: offerStripText.trim() || null,
        hsnCode: hsnCode.trim() || '6204',
        gstRate: parseFloat(gstRate) || 0,
        applyDeliveryCharge: freeDelivery ? false : Boolean(applyDeliveryCharge),
        freeDelivery: Boolean(freeDelivery),
        weightGrams: parseInt(weightGrams, 10) || 800,
        lengthCm: parseFloat(lengthCm) || 35,
        breadthCm: parseFloat(breadthCm) || 25,
        heightCm: parseFloat(heightCm) || 5,
        status,
        isNew: Boolean(isNew),
        isTrending: Boolean(isTrending),
        isBestSeller: Boolean(isBestSeller),
        isFeatured: Boolean(isFeatured),
        images: readyImages.slice(0, MAX_IMAGES).map((img, i) => ({
          url: img.url,
          publicId: img.publicId || null,
          altText: img.altText || `${name.trim()} view`,
          colorId: img.colorId || null,
          isPrimary: Boolean(img.isPrimary),
          displayOrder: i,
        })),
        videos: productVideo && !String(productVideo.url || '').startsWith('blob:')
          ? [
            {
              url: productVideo.url,
              publicId: productVideo.publicId || null,
              thumbnail:
                productVideo.thumbnail || getCloudinaryVideoThumbnailUrl(productVideo.url) || null,
              title: productVideo.title || `${name.trim()} Video`,
              displayOrder: 0,
            },
          ]
          : [],
        videoUrl:
          productVideo && !String(productVideo.url || '').startsWith('blob:')
            ? productVideo.url
            : null,
        variants: variants.map((v, i) => ({
          sku: (() => {
            const base = sku.trim().toUpperCase();
            const rawVarSku = String(v.sku || '').trim().toUpperCase();
            if (!rawVarSku || (base && base !== 'MC-PROD' && rawVarSku.startsWith('MC-PROD-'))) {
              const colObj = colors.find((c) => c.id === v.colorId);
              const szObj = sizes.find((s) => s.id === v.sizeId);
              return buildVariantSku(base, colObj?.name, szObj?.name);
            }
            return rawVarSku;
          })(),
          colorId: v.colorId,
          sizeId: v.sizeId,
          stock: parseInt(v.stock, 10) || 0,
          priceOverride: v.priceOverride ? parseFloat(v.priceOverride) : null,
        })),
        colorDetails: selectedColorIds.map((cid, idx) => {
          const colObj = colors.find((c) => c.id === cid);
          const detail = colorDetails[cid] || {};
          return {
            colorId: cid,
            title:
              detail.title?.trim() ||
              (colObj?.name ? `${name.trim()} – ${colObj.name}` : name.trim()),
            shortDescription: detail.shortDescription?.trim() || null,
            slug: detail.slug?.trim() || undefined,
            displayOrder: idx,
          };
        }),
        occasionIds: selectedOccasionIds,
        festivalIds: selectedFestivalIds,
      };

      if (isEdit && initialData?.id) {
        await updateAdminProduct(initialData.id, payload);
        toast.success(`Product "${name}" updated successfully!`);
      } else {
        const createdRes = await createAdminProduct(payload);
        const summary = createdRes?.data?.notificationSummary || createdRes?.notificationSummary || null;
        toast.success(`Product "${name}" created successfully!`);
        if (summary && !summary.skipped) {
          toast.info(
            `New Product Notification Triggered: ${summary.totalEligible || 0} eligible (Email: ${summary.eligibleEmailCount || 0}, WhatsApp: ${summary.eligibleWhatsappCount || 0}), ${summary.excludedCount || 0} excluded.`
          );
        } else if (summary?.skipped && summary.reason === 'NO_ELIGIBLE_RECIPIENTS') {
          toast.warning('New Product created, but 0 customers have opted in for New Product notifications yet.');
        } else if (summary?.skipped && summary.reason === 'MASTER_OFF') {
          toast.warning('Product created. Automatic marketing notifications are currently paused by Master Switch.');
        } else if (summary?.skipped && summary.reason === 'TRIGGER_ERROR') {
          toast.error(`Product created, but notification trigger failed: ${summary.error || 'Unknown error'}`);
        }
      }

      router.push('/admin/secure-panel-19x08/dashboard/products');
    } catch (err) {
      console.error('Failed to save product:', err);
      toast.error(err?.message || 'Failed to save product');
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedColorsObjects = colors.filter((c) => selectedColorIds.includes(c.id));

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6 rounded-2xl">
      {/* Top Sticky Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-[var(--line)]">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/secure-panel-19x08/dashboard/products"
            className="p-2 rounded-xl bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200 dark:border-[var(--line)] text-slate-600 dark:text-[var(--text-secondary)] hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-serif text-2xl font-bold text-slate-900 dark:text-[var(--text-primary)]">
              {isEdit ? `Edit: ${name || 'Product'}` : 'Add New Luxury Product'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-[var(--text-secondary)]">
              Multi-color imagery, independent size-wise stock matrix &amp; live inventory controls.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isEdit && initialData?.slug && (
            <Link
              href={`/product/${initialData.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-[#FFFFFF] text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View on Store</span>
            </Link>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-all shadow-sm"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Product...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#ffffff]" />
                <span>{isEdit ? 'Update Product' : 'Save & Publish Product'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Quick Section Navigator */}
      <div className="flex overflow-x-auto gap-2 p-2 bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200 dark:border-[var(--line)] rounded-2xl shadow-sm">
        {[
          { id: 'sec-basic', label: '1. Basic Info', icon: Info },
          { id: 'sec-pricing', label: '2. Description & Pricing', icon: DollarSign },
          { id: 'sec-images', label: `3. Images (${images.length})`, icon: ImageIcon },
          { id: 'sec-colors', label: `4. Colors (${selectedColorIds.length})`, icon: Palette },
          { id: 'sec-matrix', label: `5. Size & Stock Matrix (${variants.length})`, icon: Layers },
          { id: 'sec-summary', label: '6. Inventory Summary', icon: Boxes },
        ].map((nav) => {
          const Icon = nav.icon;
          return (
            <button
              key={nav.id}
              type="button"
              onClick={() => scrollToSection(nav.id)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--adm-text)] hover:bg-[var(--adm-active-bg)] hover:text-[var(--adm-gold-ink)] transition-colors whitespace-nowrap"
            >
              <Icon className="w-3.5 h-3.5 text-[var(--adm-gold-ink)]" />
              <span>{nav.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: Basic Product Information */}
      <section
        id="sec-basic"
        className="bg-[#FFFFFF] dark:bg-[var(--surface)] p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-[var(--line)] shadow-sm space-y-6"
      >
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-[var(--line)]">
          <span className="w-7 h-7 rounded-lg bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] text-xs font-bold flex items-center justify-center">
            1
          </span>
          <div>
            <h2 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)]">
              Basic Product Information
            </h2>
            <p className="text-xs text-slate-500 dark:text-[var(--text-muted)]">
              Title, unique SKU, category classification, fabric &amp; curation links.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Product Title / Ensemble Name <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!isEdit && !slug) {
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/(^-|-$)+/g, '')
                  );
                }
              }}
              placeholder="e.g. Royal Salmon Silk Bridal Lehenga"
              required
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Base SKU Code <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={sku}
              onChange={(e) => {
                const nextBase = e.target.value.toUpperCase();
                const prevBase = (sku || 'MC-PROD').trim().toUpperCase();
                setSku(nextBase);
                setVariants((prev) =>
                  prev.map((v) => {
                    const curSku = String(v.sku || '').trim().toUpperCase();
                    if (!curSku || curSku.startsWith('MC-PROD-') || (prevBase && curSku.startsWith(`${prevBase}-`))) {
                      const colObj = colors.find((c) => c.id === v.colorId);
                      const szObj = sizes.find((s) => s.id === v.sizeId);
                      return {
                        ...v,
                        sku: buildVariantSku(nextBase.trim() || 'MC-PROD', colObj?.name, szObj?.name),
                      };
                    }
                    return v;
                  })
                );
              }}
              placeholder="e.g. MC-LEH-001"
              required
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm font-mono uppercase`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              URL Slug <span className="text-slate-400">(auto-generated)</span>
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="royal-salmon-silk-bridal-lehenga"
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Boutique Category <span className="text-rose-600">*</span>
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm font-medium`}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Subcategory <span className="text-slate-400">(Optional)</span>
            </label>
            <select
              value={subcategoryId}
              onChange={(e) => setSubcategoryId(e.target.value)}
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm`}
            >
              <option value="">None / General</option>
              {categories
                .find((c) => c.id === categoryId)
                ?.subcategories?.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Primary Fabric Material
            </label>
            <input
              type="text"
              value={fabric}
              onChange={(e) => setFabric(e.target.value)}
              placeholder="e.g. Pure Silk Velvet / Organza"
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Needlework &amp; Embroidery
            </label>
            <input
              type="text"
              value={embroidery}
              onChange={(e) => setEmbroidery(e.target.value)}
              placeholder="e.g. Hand Zardozi &amp; Dabka Work"
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm`}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Care Instructions
            </label>
            <input
              type="text"
              value={careInstructions}
              onChange={(e) => setCareInstructions(e.target.value)}
              placeholder="e.g. Dry clean only."
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm`}
            />
          </div>

          {/* Occasion & Festival Links */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)]">
                Occasion Wear Links
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowAddOccasion((v) => !v);
                  setNewOccasionName('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--adm-border)] bg-[var(--adm-card-bg)] hover:border-[var(--adm-gold)] text-[11px] font-semibold text-[var(--adm-text)] transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Add Occasion</span>
              </button>
            </div>
            {showAddOccasion && (
              <div className="flex flex-wrap items-center gap-2 mb-2.5">
                <input
                  type="text"
                  value={newOccasionName}
                  onChange={(e) => setNewOccasionName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleQuickAddOccasion();
                    }
                  }}
                  placeholder="e.g. Haldi, Mehndi, Cocktail"
                  className={`${INPUT_BLUE_CLS} flex-1 min-w-[180px] px-3 py-1.5 text-xs`}
                />
                <button
                  type="button"
                  disabled={addingOccasion || !newOccasionName.trim()}
                  onClick={handleQuickAddOccasion}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--adm-gold)] text-white dark:text-[#151515] text-xs font-semibold hover:opacity-90 disabled:opacity-60"
                >
                  {addingOccasion && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Add</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddOccasion(false);
                    setNewOccasionName('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--adm-border)] text-xs text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]"
                >
                  Cancel
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {occasions.map((occ) => {
                const isSelected = selectedOccasionIds.includes(occ.id);
                return (
                  <button
                    key={occ.id}
                    type="button"
                    onClick={() =>
                      setSelectedOccasionIds((prev) =>
                        isSelected ? prev.filter((id) => id !== occ.id) : [...prev, occ.id]
                      )
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${isSelected
                      ? 'bg-[var(--adm-gold)] text-white dark:text-[#151515] font-semibold'
                      : 'bg-[var(--adm-card-alt)] text-[var(--adm-text)] hover:bg-[var(--adm-active-bg)]'
                      }`}
                  >
                    {occ.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)]">
                Festival Special Links
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowAddFestival((v) => !v);
                  setNewFestivalName('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--adm-border)] bg-[var(--adm-card-bg)] hover:border-[var(--adm-gold)] text-[11px] font-semibold text-[var(--adm-text)] transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Add Festival / Season</span>
              </button>
            </div>
            {showAddFestival && (
              <div className="flex flex-wrap items-center gap-2 mb-2.5">
                <input
                  type="text"
                  value={newFestivalName}
                  onChange={(e) => setNewFestivalName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleQuickAddFestival();
                    }
                  }}
                  placeholder="e.g. Karwa Chauth, Summer Edit"
                  className={`${INPUT_BLUE_CLS} flex-1 min-w-[180px] px-3 py-1.5 text-xs`}
                />
                <button
                  type="button"
                  disabled={addingFestival || !newFestivalName.trim()}
                  onClick={handleQuickAddFestival}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--adm-gold)] text-white dark:text-[#151515] text-xs font-semibold hover:opacity-90 disabled:opacity-60"
                >
                  {addingFestival && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Add</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddFestival(false);
                    setNewFestivalName('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--adm-border)] text-xs text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]"
                >
                  Cancel
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {festivals.map((fest) => {
                const isSelected = selectedFestivalIds.includes(fest.id);
                return (
                  <button
                    key={fest.id}
                    type="button"
                    onClick={() =>
                      setSelectedFestivalIds((prev) =>
                        isSelected ? prev.filter((id) => id !== fest.id) : [...prev, fest.id]
                      )
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${isSelected
                      ? 'bg-[var(--adm-gold)] text-white dark:text-[#151515] font-semibold'
                      : 'bg-[var(--adm-card-alt)] text-[var(--adm-text)] hover:bg-[var(--adm-active-bg)]'
                      }`}
                  >
                    {fest.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Product Description and Pricing */}
      <section
        id="sec-pricing"
        className="bg-[#FFFFFF] dark:bg-[var(--surface)] p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-[var(--line)] shadow-sm space-y-6"
      >
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-[var(--line)]">
          <span className="w-7 h-7 rounded-lg bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] text-xs font-bold flex items-center justify-center">
            2
          </span>
          <div>
            <h2 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)]">
              Product Description &amp; Pricing
            </h2>
            <p className="text-xs text-slate-500 dark:text-[var(--text-muted)]">
              Storytelling copy, INR pricing, GST tax slab, shipping dimensions &amp; badges.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Short Teaser Description
            </label>
            <input
              type="text"
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              placeholder="e.g. Exquisite hand-embroidered silk bridal lehenga with matching dupatta"
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm`}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Full Ensemble Description &amp; Craft Story
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detail the handloom craftsmanship, zardozi needlework, border finishing, and royal inspiration..."
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm resize-y`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Base Selling Price (₹ INR · Inclusive of GST) <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-700">
                ₹
              </span>
              <input
                type="number"
                min={1}
                value={basePrice}
                onChange={(e) => handleSellingPriceChange(e.target.value)}
                placeholder="6499"
                required
                className={`${INPUT_BLUE_CLS} w-full pl-8 pr-4 py-2.5 text-xs sm:text-sm font-semibold`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              MRP / Comparative Price (₹ INR)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-700">
                ₹
              </span>
              <input
                type="number"
                min={0}
                value={mrp}
                onChange={(e) => handleMrpChange(e.target.value)}
                placeholder="9999"
                className={`${INPUT_BLUE_CLS} w-full pl-8 pr-4 py-2.5 text-xs sm:text-sm`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Discount (% OFF)
            </label>
            <div className="relative">
              <input
                type="number"
                min={0}
                max={99}
                value={discountPct}
                onChange={(e) => handleDiscountPercentChange(e.target.value)}
                placeholder="35"
                className={`${INPUT_BLUE_CLS} w-full pl-4 pr-9 py-2.5 text-xs sm:text-sm font-semibold`}
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                %
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1.5">
              Publication Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={`${INPUT_BLUE_CLS} w-full px-4 py-2.5 text-xs sm:text-sm font-semibold`}
            >
              <option value="PUBLISHED">Published (Visible on Storefront)</option>
              <option value="DRAFT">Draft (Hidden in Admin Only)</option>
            </select>
          </div>
        </div>

        {/* Toggle: Show or Hide Discount & Offer Strip on Storefront Screen */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-card-alt)] px-4 py-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-slate-800 dark:text-[var(--text-primary)]">
              Show Discount &amp; Offer Strip on Screen
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[var(--text-muted)]">
              {showDiscountOnScreen
                ? 'ON — Discount % badge, strikethrough MRP, and coupon offer strip are visible on the product page.'
                : 'OFF — Discount % badge, strikethrough MRP, and coupon offer strip are hidden from customers.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showDiscountOnScreen}
            aria-label="Show discount and offer strip on screen"
            onClick={() => setShowDiscountOnScreen((prev) => !prev)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-black/20 ${
              showDiscountOnScreen
                ? 'bg-[#8C1D40] border-[#8C1D40]'
                : 'bg-slate-300 dark:bg-slate-700 border-slate-300 dark:border-slate-600'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                showDiscountOnScreen ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Per-Product Offer Coupon / Ticket Banner Override */}
        {showDiscountOnScreen && (
          <div className="rounded-xl border border-[var(--adm-border)] bg-[var(--adm-card-alt)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-[var(--text-primary)]">
                  Product Offer Banner (Coupon Strip)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[var(--text-muted)]">
                  Choose which coupon code or custom offer text appears in the cream ticket strip on this product&apos;s page. Leave blank to use the store&apos;s default active coupon automatically.
                </p>
              </div>
              <Link
                href="/admin/secure-panel-19x08/dashboard/coupons"
                className="text-[11px] font-semibold text-[#8C1D40] dark:text-[var(--gold-text)] hover:underline shrink-0"
              >
                Manage Coupons →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1">
                  Coupon Code for This Product
                </label>
                <select
                  value={offerCouponCode}
                  onChange={(e) => setOfferCouponCode(e.target.value)}
                  className={`${INPUT_BLUE_CLS} w-full px-3 py-2 text-xs font-medium`}
                >
                  <option value="">Auto (Use default active store coupon)</option>
                  {availableCoupons.map((c) => (
                    <option key={c.id || c.code} value={c.code}>
                      {c.code} —{' '}
                      {c.discountType === 'PERCENT'
                        ? `${Number(c.discountValue)}% OFF`
                        : `${formatINR(Number(c.discountValue))} OFF`}
                      {Number(c.minOrderAmount) > 0
                        ? ` (Min. ${formatINR(Number(c.minOrderAmount))})`
                        : ''}
                      {!c.isActive ? ' [Inactive]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1">
                  Custom Offer Text (Optional Override)
                </label>
                <input
                  type="text"
                  maxLength={255}
                  value={offerStripText}
                  onChange={(e) => setOfferStripText(e.target.value)}
                  placeholder="e.g. Get EXTRA 10% OFF. Code: BRIDAL10"
                  className={`${INPUT_BLUE_CLS} w-full px-3 py-2 text-xs`}
                />
              </div>
            </div>

            {/* Live Ticket Strip Preview */}
            {(offerStripText.trim() || offerCouponCode) && (
              <div className="rounded-lg bg-[#FBF1D4] dark:bg-[#2F2516] px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-[#1F1D1A] dark:text-[#F8E9C4]">
                <span className="font-semibold">
                  {offerStripText.trim()
                    ? offerStripText.trim()
                    : (() => {
                        const matched = availableCoupons.find((c) => c.code === offerCouponCode);
                        if (!matched) return `Exclusive Offer · Code: ${offerCouponCode}`;
                        const discLabel =
                          matched.discountType === 'PERCENT'
                            ? `${Number(matched.discountValue)}% OFF`
                            : `${formatINR(Number(matched.discountValue))} OFF`;
                        return `Get EXTRA ${discLabel}. Code: ${matched.code}${
                          Number(matched.minOrderAmount) > 0
                            ? ` (Min. order ${formatINR(Number(matched.minOrderAmount))})`
                            : ''
                        }`;
                      })()}
                </span>
                {offerCouponCode && (
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B5426] dark:text-[#E8C97A] shrink-0">
                    COPY
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {sellingPriceNum > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-card-alt)] px-4 py-2.5 text-xs">
            <span className="font-medium text-[var(--adm-text-muted)]">
              Storefront Card Price Preview:
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-semibold text-sm text-[var(--adm-text)]">
                {formatINR(sellingPriceNum)}
              </span>
              {hasCardDiscount && showDiscountOnScreen && (
                <>
                  <span className="text-xs text-[var(--adm-text-muted)] line-through">
                    {formatINR(mrpNum)}
                  </span>
                  {cardPercentOff > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5E6EC] dark:bg-[#C2185B]/18 text-[#7C2D49] dark:text-[#F48FB1] text-[11px] font-semibold tracking-wide">
                      <Tag className="w-3 h-3 shrink-0 stroke-[2]" />
                      <span>{cardPercentOff}% OFF</span>
                    </span>
                  )}
                </>
              )}
              {hasCardDiscount && !showDiscountOnScreen && (
                <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                  (Discount hidden on screen)
                </span>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-4 pt-3 border-t border-slate-100 dark:border-[var(--line)]">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1">
              HSN Code
            </label>
            <input
              type="text"
              maxLength={12}
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value)}
              className={`${INPUT_BLUE_CLS} w-full px-3 py-2 text-xs font-mono`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1">
              GST %
            </label>
            <select
              value={gstRate}
              onChange={(e) => setGstRate(e.target.value)}
              className={`${INPUT_BLUE_CLS} w-full px-3 py-2 text-xs font-semibold`}
            >
              <option value="0">0% GST</option>
              <option value="5">5% GST</option>
              <option value="12">12% GST</option>
              <option value="18">18% GST</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1">
              Weight (g)
            </label>
            <input
              type="number"
              min={100}
              value={weightGrams}
              onChange={(e) => setWeightGrams(e.target.value)}
              className={`${INPUT_BLUE_CLS} w-full px-3 py-2 text-xs`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1">
              Length (cm)
            </label>
            <input
              type="number"
              min={1}
              value={lengthCm}
              onChange={(e) => setLengthCm(e.target.value)}
              className={`${INPUT_BLUE_CLS} w-full px-3 py-2 text-xs`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1">
              Breadth (cm)
            </label>
            <input
              type="number"
              min={1}
              value={breadthCm}
              onChange={(e) => setBreadthCm(e.target.value)}
              className={`${INPUT_BLUE_CLS} w-full px-3 py-2 text-xs`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1">
              Height (cm)
            </label>
            <input
              type="number"
              min={1}
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className={`${INPUT_BLUE_CLS} w-full px-3 py-2 text-xs`}
            />
          </div>
        </div>

        {/* Product-Level Shipping / Delivery Charge Controls */}
        <div className="pt-3 border-t border-slate-100 dark:border-[var(--line)] space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[var(--adm-text-muted)] flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[var(--gold-text)]" />
              <span>Delivery Charge Control</span>
            </p>
            <div className="flex items-center flex-wrap gap-2">
              {!editingDefaultCharge ? (
                <>
                  {storeDefaultDeliveryCharge !== null && (
                    <span className="text-[11px] text-[var(--adm-text-muted)]">
                      Store default charge:{' '}
                      <strong className="text-[var(--adm-text)]">
                        {formatINR(storeDefaultDeliveryCharge)}
                      </strong>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setManualDefaultChargeInput(
                        storeDefaultDeliveryCharge !== null ? String(storeDefaultDeliveryCharge) : ''
                      );
                      setEditingDefaultCharge(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-card-bg)] hover:border-[var(--adm-gold)] text-[11px] font-semibold text-[var(--adm-text)] transition-colors"
                  >
                    <span>Update Delivery Charge</span>
                  </button>
                </>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={manualDefaultChargeInput}
                    onChange={(e) => setManualDefaultChargeInput(e.target.value)}
                    placeholder="₹ e.g. 80"
                    aria-label="Manual default delivery charge"
                    className="w-24 px-2 py-1 rounded-lg border border-[#000000] bg-[#FFFFFF] text-[#0F172A] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-black/20"
                  />
                  <button
                    type="button"
                    disabled={savingDefaultCharge}
                    onClick={async () => {
                      const parsed = Number(manualDefaultChargeInput);
                      if (manualDefaultChargeInput === '' || Number.isNaN(parsed) || parsed < 0) {
                        toast.error('Enter a valid non-negative delivery charge.');
                        return;
                      }
                      setSavingDefaultCharge(true);
                      try {
                        const latest = await getAdminShippingSettings();
                        const res = await updateAdminShippingSettings({
                          defaultDeliveryCharge: parsed,
                          freeShippingEnabled: Boolean(latest?.freeShippingEnabled ?? true),
                          freeShippingThreshold: Number(latest?.freeShippingThreshold ?? 25000),
                          shippingChargeMode: latest?.shippingChargeMode || 'PER_UNIT',
                        });
                        const nextCharge = Number(res?.data?.defaultDeliveryCharge ?? parsed);
                        setStoreDefaultDeliveryCharge(nextCharge);
                        setEditingDefaultCharge(false);
                        toast.success(`Default delivery charge updated to ${formatINR(nextCharge)}.`);
                      } catch (err) {
                        toast.error(err?.message || 'Failed to update delivery charge.');
                      } finally {
                        setSavingDefaultCharge(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--adm-btn-bg)] text-white text-[11px] font-semibold hover:opacity-90 disabled:opacity-60"
                  >
                    {savingDefaultCharge && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingDefaultCharge(false)}
                    className="px-2 py-1 rounded-lg border border-[var(--adm-border)] text-[11px] text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <label
              className={`flex items-start gap-2.5 text-xs font-medium cursor-pointer px-3.5 py-2.5 rounded-xl border transition-colors ${applyDeliveryCharge && !freeDelivery
                ? 'bg-[var(--adm-active-bg)] border-[var(--adm-gold)] text-[var(--adm-text)]'
                : 'bg-[var(--adm-card-alt)] border-[var(--adm-border)] text-[var(--adm-text-muted)]'
                }`}
            >
              <input
                type="checkbox"
                checked={applyDeliveryCharge && !freeDelivery}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setApplyDeliveryCharge(checked);
                  if (checked) setFreeDelivery(false);
                }}
                className="mt-0.5 accent-[#8C1D40]"
              />
              <span>
                <strong className="block text-[var(--adm-text)]">Apply Delivery Charges</strong>
                <span className="text-[11px] font-normal text-[var(--adm-text-muted)]">
                  Charge the configured default delivery fee{storeDefaultDeliveryCharge !== null ? ` (${formatINR(storeDefaultDeliveryCharge)})` : ''}.
                </span>
              </span>
            </label>

            <label
              className={`flex items-start gap-2.5 text-xs font-medium cursor-pointer px-3.5 py-2.5 rounded-xl border transition-colors ${freeDelivery
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400 text-[var(--adm-text)]'
                : 'bg-[var(--adm-card-alt)] border-[var(--adm-border)] text-[var(--adm-text-muted)]'
                }`}
            >
              <input
                type="checkbox"
                checked={freeDelivery}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setFreeDelivery(checked);
                  if (checked) setApplyDeliveryCharge(false);
                }}
                className="mt-0.5 accent-emerald-600"
              />
              <span>
                <strong className="block text-[var(--adm-text)]">Free Delivery</strong>
                <span className="text-[11px] font-normal text-[var(--adm-text-muted)]">
                  Always ships free (₹0 delivery charge). Automatically disables Apply Delivery Charges.
                </span>
              </span>
            </label>
          </div>
          {!applyDeliveryCharge && !freeDelivery && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              Delivery charges are disabled for this product (₹0 shipping contribution).
            </p>
          )}
        </div>

        {/* Badges & Homepage Display Settings */}
        <div className="pt-2 space-y-2.5">
          <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[var(--adm-text-muted)]">
            Homepage Display Settings &amp; Product Badges
          </p>
          <div className="flex flex-wrap gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--adm-text)] cursor-pointer bg-[var(--adm-card-alt)] px-3.5 py-2 rounded-xl border border-[var(--adm-border)]">
              <input type="checkbox" checked={isTrending} onChange={(e) => setIsTrending(e.target.checked)} />
              <span>Show in Trending Now</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--adm-text)] cursor-pointer bg-[var(--adm-card-alt)] px-3.5 py-2 rounded-xl border border-[#C6A04A]/60">
              <input type="checkbox" checked={isBestSeller} onChange={(e) => setIsBestSeller(e.target.checked)} />
              <span>Mark as Bestseller</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--adm-text)] cursor-pointer bg-[var(--adm-card-alt)] px-3.5 py-2 rounded-xl border border-[var(--adm-border)]">
              <input type="checkbox" checked={isNew} onChange={(e) => setIsNew(e.target.checked)} />
              <span>&quot;New Arrival&quot; Ribbon</span>
            </label>
          </div>
        </div>
      </section>

      {/* SECTION 3: Product Image Upload (General & Color-Wise Images + Video) */}
      <section
        id="sec-images"
        className="bg-[#FFFFFF] dark:bg-[var(--surface)] p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-[var(--line)] shadow-sm space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[var(--line)]">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] text-xs font-bold flex items-center justify-center">
              3
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)]">
                Product Image Upload (General &amp; Color-Wise)
              </h2>
              <p className="text-xs text-slate-500 dark:text-[var(--text-muted)]">
                Upload JPG, JPEG, PNG, WebP, or AVIF photos, assign each photo to a specific color, reorder, and set primary image.
              </p>
            </div>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] border border-[var(--adm-gold)] self-start sm:self-auto">
            {images.length} / {MAX_IMAGES} Images
          </span>
        </div>

        {/* Upload Destination Color Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-[var(--line)]">
          <label className="text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] shrink-0">
            Assign Next Uploaded Image(s) to Color:
          </label>
          <select
            value={uploadTargetColorId}
            onChange={(e) => setUploadTargetColorId(e.target.value)}
            className={`${INPUT_BLUE_CLS} px-3.5 py-2 text-xs font-semibold sm:w-64`}
          >
            <option value="">All Colors (General Product Gallery)</option>
            {selectedColorsObjects.length > 0 ? (
              <>
                <optgroup label="Selected Product Colors">
                  {selectedColorsObjects.map((c) => (
                    <option key={`sel-${c.id}`} value={c.id}>
                      {c.name} ({c.hex})
                    </option>
                  ))}
                </optgroup>
                {colors.some((c) => !selectedColorIds.includes(c.id)) && (
                  <optgroup label="Other Palette Colors">
                    {colors
                      .filter((c) => !selectedColorIds.includes(c.id))
                      .map((c) => (
                        <option key={`pal-${c.id}`} value={c.id}>
                          {c.name} ({c.hex})
                        </option>
                      ))}
                  </optgroup>
                )}
              </>
            ) : (
              colors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.hex})
                </option>
              ))
            )}
          </select>
          <span className="text-xs text-slate-500 dark:text-[var(--text-muted)]">
            Customers see color-matched images automatically when selecting a color swatch.
          </span>
        </div>

        {/* Image Dropzone */}
        {images.length >= MAX_IMAGES ? (
          <div className="rounded-2xl p-4 bg-[var(--adm-card-alt)] border border-[var(--adm-border)] text-center text-xs text-[var(--adm-text)]">
            Maximum {MAX_IMAGES} images reached. Remove an image below to upload another.
          </div>
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              id="file-upload"
              multiple
              accept="image/*,.jpg,.jpeg,.jfif,.png,.webp,.avif"
              onClick={(e) => e.stopPropagation()}
              onChange={handleFileUpload}
              className="sr-only"
              disabled={images.length >= MAX_IMAGES}
            />
            <div
              role="button"
              tabIndex={0}
              data-testid="product-image-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragEnter={handleDropzoneDragEnter}
              onDragOver={handleDropzoneDragOver}
              onDragLeave={handleDropzoneDragLeave}
              onDrop={handleDropzoneDrop}
              className={`cursor-pointer border-2 border-dashed rounded-2xl p-6 text-center transition-all select-none ${isDragging
                ? 'border-[var(--adm-gold)] ring-4 ring-amber-500/20 bg-[var(--adm-active-bg)]'
                : 'border-[var(--adm-gold)] hover:bg-[var(--adm-hover-bg)] bg-[var(--adm-card-alt)]'
                }`}
            >
              <div className="flex flex-col items-center justify-center gap-2 pointer-events-none">
                <div className="w-12 h-12 rounded-full bg-[var(--adm-active-bg)] flex items-center justify-center text-[var(--adm-gold-ink)] shadow-xs">
                  {isUploading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
                </div>
                <span className="text-xs font-bold text-slate-900 dark:text-[var(--text-primary)]">
                  {isDragging
                    ? 'Drop Images Here to Upload'
                    : isUploading
                      ? `Uploading Image(s)... ${uploadProgress}%`
                      : `Click to Upload Images (${MAX_IMAGES - images.length} slots remaining)`}
                </span>
                <span className="text-xs text-slate-500 dark:text-[var(--text-muted)]">
                  Drag &amp; drop or browse files • Supports JPG, JPEG, PNG, WebP, AVIF (Max 25 MB per image)
                </span>
              </div>

              {isUploading && (
                <div className="max-w-xs mx-auto mt-3 w-full h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-[var(--adm-gold)] transition-all duration-200"
                    style={{ width: `${Math.max(8, uploadProgress)}%` }}
                  />
                </div>
              )}
            </div>
          </>
        )}

        {/* Upload Validation / Error Feedback */}
        {uploadError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words">{uploadError}</span>
            </div>
            <button
              type="button"
              onClick={() => setUploadError('')}
              className="p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-500/20 shrink-0"
              aria-label="Dismiss upload error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* URL Fallback */}
        <div className="flex gap-2">
          <input
            type="text"
            disabled={images.length >= MAX_IMAGES}
            value={manualImageUrl}
            onChange={(e) => setManualImageUrl(e.target.value)}
            placeholder="Or paste image URL (e.g. /uploads/... or https://...)"
            className={`${INPUT_BLUE_CLS} flex-1 px-4 py-2 text-xs`}
          />
          <button
            type="button"
            disabled={images.length >= MAX_IMAGES}
            onClick={handleAddManualImage}
            className="px-4 py-2 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs font-semibold transition-colors disabled:opacity-50"
          >
            Add Image URL
          </button>
        </div>

        {/* Uploaded Images Preview Grid with Reorder + Color Selector */}
        {images.length > 0 && (
          <div
            data-testid="uploaded-images-grid"
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 pt-2"
          >
            {images.map((img, idx) => {
              const assignedCol = colors.find((c) => c.id === img.colorId);
              const displaySrc =
                img.status === 'uploaded' && img.url
                  ? img.url
                  : img.previewUrl || img.url || '';
              return (
                <div
                  key={img.id}
                  data-testid="uploaded-image-card"
                  className={`rounded-xl overflow-hidden border-2 bg-[var(--adm-card-bg)] flex flex-col ${img.status === 'error'
                    ? 'border-rose-400 dark:border-rose-500'
                    : img.isPrimary
                      ? 'border-[var(--adm-gold)] shadow-md ring-2 ring-amber-500/20'
                      : 'border-[var(--adm-border)]'
                    }`}
                >
                  <div className="relative aspect-[3/4] bg-[var(--adm-card-alt)] group overflow-hidden">
                    {displaySrc ? (
                      <img
                        src={
                          img.status === 'uploaded' && img.url
                            ? getOptimizedCloudinaryUrl(img.url, { width: 600 })
                            : displaySrc
                        }
                        loading="lazy"
                        alt={img.altText || img.fileName || `Product view ${idx + 1}`}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          if (img.previewUrl && e.currentTarget.src !== img.previewUrl) {
                            e.currentTarget.src = img.previewUrl;
                          }
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <ImageIcon className="w-8 h-8" />
                      </div>
                    )}

                    <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 z-10 pointer-events-none">
                      <div className="flex items-center gap-1">
                        <span className="bg-black/75 text-white text-[11px] font-bold px-1.5 py-0.5 rounded-md">
                          #{idx + 1}
                        </span>
                        {img.isPrimary && (
                          <span className="bg-[#111111] text-[#D4AF37] text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                            Primary
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        className="pointer-events-auto p-1 rounded-full bg-black/70 text-white hover:bg-red-600 transition-colors shadow-xs"
                        title={img.status === 'uploading' ? 'Cancel & Remove' : 'Remove Image'}
                        aria-label={`Remove ${img.fileName || `image ${idx + 1}`}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Uploading Progress Overlay */}
                    {img.status === 'uploading' && (
                      <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center p-3 gap-2 z-[5]">
                        <Loader2 className="w-5 h-5 text-white animate-spin" />
                        <span className="text-[11px] font-semibold text-white">
                          Uploading {img.progress || 0}%
                        </span>
                        <div className="w-full max-w-[140px] h-1.5 rounded-full bg-white/25 overflow-hidden">
                          <div
                            className="h-full bg-[#D6B45C] transition-all duration-150"
                            style={{ width: `${Math.max(8, img.progress || 0)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Error Retry Overlay */}
                    {img.status === 'error' && (
                      <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center p-3 gap-2 text-center z-[5]">
                        <AlertCircle className="w-5 h-5 text-rose-400" />
                        <span className="text-[11px] font-medium text-white line-clamp-2">
                          {img.errorMessage || 'Upload failed'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {pendingFilesRef.current.has(img.id) && (
                            <button
                              type="button"
                              onClick={() => handleRetryImage(idx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-[11px] font-semibold"
                            >
                              <RefreshCw className="w-3 h-3" /> Retry
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold"
                          >
                            <Trash2 className="w-3 h-3" /> Remove
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Hover Actions: Reorder, Primary, Delete (when uploaded) */}
                    {img.status === 'uploaded' && (
                      <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 z-[6]">
                        <button
                          type="button"
                          onClick={() => handleMoveImage(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-full bg-white text-slate-800 hover:bg-[var(--adm-active-bg)] disabled:opacity-40"
                          title="Move Left"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryImage(idx)}
                          className="p-1.5 rounded-full bg-white text-amber-600 hover:bg-amber-100"
                          title="Set as Primary Image"
                        >
                          <Star className="w-3.5 h-3.5 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveImage(idx, 1)}
                          disabled={idx === images.length - 1}
                          className="p-1.5 rounded-full bg-white text-slate-800 hover:bg-[var(--adm-active-bg)] disabled:opacity-40"
                          title="Move Right"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTriggerReplaceImage(idx)}
                          className="p-1.5 rounded-full bg-white text-sky-700 hover:bg-sky-50"
                          title="Replace Image"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          className="p-1.5 rounded-full bg-white text-red-600 hover:bg-red-600 hover:text-white"
                          title="Remove Image"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Metadata + Per-image Color Link Selector */}
                  <div className="p-2.5 border-t border-[var(--adm-border)] space-y-2">
                    <div className="space-y-1">
                      <p
                        className="text-[11px] font-semibold text-[var(--adm-text)] truncate"
                        title={img.fileName || `Product image ${idx + 1}`}
                      >
                        {img.fileName || `Product image ${idx + 1}`}
                      </p>
                      <div className="flex items-center justify-between gap-1.5 text-[10px]">
                        <span className="text-[var(--adm-text-muted)]">
                          {img.fileSize ? formatFileSize(img.fileSize) : 'Saved Asset'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full font-semibold ${img.status === 'uploaded'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : img.status === 'uploading'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                        >
                          {img.status === 'uploaded'
                            ? 'Uploaded'
                            : img.status === 'uploading'
                              ? `${img.progress || 0}%`
                              : 'Failed'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {assignedCol && (
                        <span
                          className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                          style={{ backgroundColor: assignedCol.hex }}
                          title={assignedCol.name}
                        />
                      )}
                      <select
                        value={img.colorId || ''}
                        onChange={(e) => handleUpdateImageColor(idx, e.target.value)}
                        className={`${INPUT_BLUE_CLS} w-full px-2 py-1 text-xs font-medium`}
                        aria-label={`Assign color for image ${idx + 1}`}
                      >
                        <option value="">All Colors (General)</option>
                        {colors.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Hidden Replace File Input */}
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/*,.jpg,.jpeg,.jfif,.png,.webp,.avif"
          onChange={handleReplaceImageFileChange}
          className="sr-only"
        />

        {/* Product Video (Optional 1 Clip) */}
        <div className="pt-5 border-t border-slate-100 dark:border-[var(--line)] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-[var(--text-secondary)] flex items-center gap-1.5">
              <Film className="w-4 h-4 text-[var(--adm-gold-ink)]" />
              Optional Product Video (MP4 / MOV / WebM, max 100 MB)
            </span>
          </div>

          {productVideo ? (
            <div className="flex flex-col sm:flex-row items-start gap-4 p-3.5 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-card-alt)]">
              <div className="relative w-full sm:w-60 aspect-video rounded-lg overflow-hidden bg-black shrink-0">
                <video
                  src={productVideo.url}
                  poster={productVideo.thumbnail || undefined}
                  controls
                  className="w-full h-full object-cover"
                />
                {productVideo.isUploading && (
                  <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center gap-2 p-3">
                    <Loader2 className="w-5 h-5 text-white animate-spin" />
                    <span className="text-[11px] font-semibold text-white">
                      Uploading to Cloudinary... {videoUploadProgress}%
                    </span>
                    <div className="w-full max-w-[140px] h-1.5 rounded-full bg-white/25 overflow-hidden">
                      <div
                        className="h-full bg-[#D6B45C] transition-all duration-150"
                        style={{ width: `${Math.max(8, videoUploadProgress)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                {productVideo.fileName && (
                  <p className="text-xs font-semibold text-[var(--adm-text)] truncate">
                    {productVideo.fileName}
                    {productVideo.fileSize ? ` (${formatFileSize(productVideo.fileSize)})` : ''}
                  </p>
                )}
                {!productVideo.isUploading && (
                  <p className="text-xs font-mono text-[var(--adm-text-muted)] break-all">
                    {productVideo.url}
                  </p>
                )}
                {productVideo.publicId && (
                  <p className="text-[11px] font-mono text-[var(--adm-gold-ink)]">
                    Cloudinary ID: {productVideo.publicId}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-card-bg)] text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)] text-xs font-semibold cursor-pointer">
                    <RefreshCw className="w-3.5 h-3.5" /> Replace Video
                    <input
                      type="file"
                      accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
                      onChange={handleVideoUpload}
                      className="sr-only"
                      disabled={isUploadingVideo}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleRemoveVideo}
                    disabled={isUploadingVideo}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove Video
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-card-alt)] hover:bg-[var(--adm-active-bg)] text-[var(--adm-text)] text-xs font-semibold cursor-pointer shrink-0">
                {isUploadingVideo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{isUploadingVideo ? `Uploading Video... ${videoUploadProgress}%` : 'Upload Video'}</span>
                <input
                  type="file"
                  accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
                  onChange={handleVideoUpload}
                  className="sr-only"
                  disabled={isUploadingVideo}
                />
              </label>
              <input
                type="text"
                value={manualVideoUrl}
                onChange={(e) => setManualVideoUrl(e.target.value)}
                placeholder="Or paste video URL..."
                className={`${INPUT_BLUE_CLS} flex-1 px-3.5 py-2 text-xs`}
              />
              <button
                type="button"
                onClick={handleAddManualVideo}
                className="px-4 py-2 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs font-semibold"
              >
                Attach
              </button>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 4: Color Management & Per-Color Multi-Size Selection */}
      <section
        id="sec-colors"
        className="bg-[#FFFFFF] dark:bg-[var(--surface)] p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-[var(--line)] shadow-sm space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[var(--line)]">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] text-xs font-bold flex items-center justify-center">
              4
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)]">
                Color Management &amp; Sizes Per Color
              </h2>
              <p className="text-xs text-slate-500 dark:text-[var(--text-muted)]">
                Add multiple colors and choose independent sizes for each color (each selection updates the Stock Matrix below).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setTargetVariantIndex(null);
              setIsAddColorModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--adm-active-bg)] hover:border-[var(--adm-gold)] border border-[var(--adm-gold)] text-[var(--adm-gold-ink)] text-xs font-semibold transition-colors self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Create New Color</span>
          </button>
        </div>

        {/* Add Existing Color & Custom Size Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex gap-2 items-center">
            <select
              value={colorToAdd}
              onChange={(e) => handleAddExistingColorToProduct(e.target.value)}
              className={`${INPUT_BLUE_CLS} flex-1 px-3.5 py-2.5 text-xs font-medium`}
            >
              <option value="">+ Add Existing Color to Product...</option>
              {colors
                .filter((c) => !selectedColorIds.includes(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.hex})
                  </option>
                ))}
            </select>
          </div>

          <div className="flex gap-2 items-center">
            <input
              type="text"
              value={customSizeName}
              onChange={(e) => setCustomSizeName(e.target.value)}
              placeholder="Add custom size (e.g. 6XL, 28, Petite)"
              className={`${INPUT_BLUE_CLS} flex-1 px-3.5 py-2.5 text-xs`}
            />
            <button
              type="button"
              onClick={handleCreateCustomSize}
              disabled={isCreatingSize}
              className="px-4 py-2.5 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              {isCreatingSize ? 'Adding...' : '+ Add Size'}
            </button>
          </div>
        </div>

        {/* Selected Color Cards: Independent Title, Description, Sizes (with × removal) & Color-Wise Image Upload */}
        {selectedColorsObjects.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
            Select an existing color above or click &quot;+ Create New Color&quot; to begin configuring colors, titles, images &amp; sizes.
          </div>
        ) : (
          <div className="space-y-5">
            {selectedColorsObjects.map((col) => {
              const colorVariants = variants.filter((v) => v.colorId === col.id);
              const colorImages = images.filter((img) => img.colorId === col.id);
              const colDetail = colorDetails[col.id] || {};
              const activeSizes = sizes.filter((s) =>
                colorVariants.some((v) => v.sizeId === s.id)
              );
              const availableToAddSizes = sizes.filter(
                (s) => !colorVariants.some((v) => v.sizeId === s.id)
              );
              const isColorDropActive = colorDragOverId === col.id;
              const defaultColorTitlePlaceholder = `${name.trim() || 'Royal Silk Bridal Lehenga'} – ${col.name}`;

              return (
                <div
                  key={col.id}
                  data-testid={`color-card-${col.id}`}
                  className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-[var(--line)] bg-slate-50/60 dark:bg-white/[0.02] space-y-4"
                >
                  {/* Color Header Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-[var(--line)]">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className="w-6 h-6 rounded-full border border-black/20 shadow-xs shrink-0"
                        style={{ backgroundColor: col.hex }}
                      />
                      <span className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)]">
                        {col.name}
                      </span>
                      <span className="text-xs font-mono text-slate-500">{col.hex}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] text-xs font-semibold">
                        {colorVariants.length} {colorVariants.length === 1 ? 'size' : 'sizes'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-[var(--surface)] border border-slate-200 dark:border-[var(--line)] text-slate-700 dark:text-[var(--text-secondary)] text-xs font-medium">
                        {colorImages.length} {colorImages.length === 1 ? 'photo' : 'photos'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveColorFromProduct(col.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" /> Remove Color
                    </button>
                  </div>

                  {/* Independent Color-Wise Title & Short Description */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1">
                        {col.name} Product Title
                      </label>
                      <input
                        type="text"
                        value={colDetail.title ?? ''}
                        onChange={(e) => handleUpdateColorDetail(col.id, 'title', e.target.value)}
                        placeholder={defaultColorTitlePlaceholder}
                        className={`${INPUT_BLUE_CLS} w-full px-3.5 py-2 text-xs sm:text-sm`}
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        Shown as the standalone listing title on the storefront for {col.name}.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] mb-1">
                        {col.name} Short Description
                      </label>
                      <input
                        type="text"
                        value={colDetail.shortDescription ?? ''}
                        onChange={(e) =>
                          handleUpdateColorDetail(col.id, 'shortDescription', e.target.value)
                        }
                        placeholder={
                          shortDescription ||
                          `Highlight unique details for the ${col.name} shade...`
                        }
                        className={`${INPUT_BLUE_CLS} w-full px-3.5 py-2 text-xs sm:text-sm`}
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        Displayed when customers browse or open the {col.name} color variant.
                      </p>
                    </div>
                  </div>

                  {/* Independent Sizes Per Color with Individual Cross (×) Removal */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-600 dark:text-[var(--text-secondary)] mr-1">
                        Selected Sizes ({activeSizes.length}):
                      </span>
                      {activeSizes.length === 0 ? (
                        <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                          No sizes selected for {col.name} — click a size below to add.
                        </span>
                      ) : (
                        activeSizes.map((s) => (
                          <span
                            key={`${col.id}-active-${s.id}`}
                            className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-lg text-xs font-bold bg-[var(--adm-gold)] text-white dark:text-[#151515] border border-[var(--adm-gold)] shadow-xs"
                          >
                            <span>{s.name}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSizeForColor(col, s)}
                              aria-label={`Remove size ${s.name} from ${col.name}`}
                              title={`Remove ${s.name} from ${col.name}`}
                              className="w-4 h-4 rounded-full inline-flex items-center justify-center hover:bg-black/20 transition-colors"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))
                      )}
                    </div>

                    {availableToAddSizes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium text-slate-500 mr-1">
                          Add Size:
                        </span>
                        {availableToAddSizes.map((s) => (
                          <button
                            key={`${col.id}-add-${s.id}`}
                            type="button"
                            onClick={() => handleAddSizeForColor(col, s)}
                            aria-label={`Add size ${s.name} to ${col.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--adm-card-bg)] text-[var(--adm-text)] border border-[var(--adm-border)] hover:bg-[var(--adm-active-bg)] hover:border-[var(--adm-gold)] transition-all"
                          >
                            <Plus className="w-3 h-3 text-[var(--adm-gold-ink)]" />
                            <span>{s.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Dedicated Color-Wise Cloudinary Image Uploader & Preview Grid */}
                  <div className="pt-3 border-t border-slate-200/80 dark:border-[var(--line)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-[var(--text-secondary)] flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-[var(--adm-gold-ink)]" />
                        <span>{col.name} Product Photos</span>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Uploaded to Cloudinary exclusively for {col.name}
                      </span>
                    </div>

                    <input
                      ref={(el) => {
                        if (el) colorFileInputRefs.current[col.id] = el;
                      }}
                      type="file"
                      multiple
                      accept="image/*,.jpg,.jpeg,.jfif,.png,.webp,.avif"
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const selected = Array.from(e.target.files || []);
                        e.target.value = '';
                        if (selected.length > 0) processSelectedFiles(selected, col.id);
                      }}
                      className="sr-only"
                      disabled={images.length >= MAX_IMAGES}
                    />

                    <div
                      role="button"
                      tabIndex={0}
                      data-testid={`color-image-dropzone-${col.id}`}
                      onClick={() => colorFileInputRefs.current[col.id]?.click()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          colorFileInputRefs.current[col.id]?.click();
                        }
                      }}
                      onDragEnter={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (imagesRef.current.length < MAX_IMAGES) setColorDragOverId(col.id);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setColorDragOverId((prev) => (prev === col.id ? null : prev));
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setColorDragOverId(null);
                        const dropped = Array.from(e.dataTransfer?.files || []);
                        if (dropped.length > 0) processSelectedFiles(dropped, col.id);
                      }}
                      className={`cursor-pointer border border-dashed rounded-xl px-4 py-3 text-center transition-all select-none ${isColorDropActive
                        ? 'border-[var(--adm-gold)] ring-2 ring-amber-500/20 bg-[var(--adm-active-bg)]'
                        : 'border-[var(--adm-gold)]/70 hover:bg-[var(--adm-active-bg)]/50 bg-white dark:bg-[var(--surface)]'
                        }`}
                    >
                      <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 dark:text-[var(--text-primary)] pointer-events-none">
                        <Upload className="w-4 h-4 text-[var(--adm-gold-ink)]" />
                        <span>
                          Click or Drag &amp; Drop {col.name} Images ({MAX_IMAGES - images.length} product slots remaining)
                        </span>
                      </div>
                    </div>

                    {colorImages.length > 0 && (
                      <div
                        data-testid={`color-images-grid-${col.id}`}
                        className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3"
                      >
                        {colorImages.map((img, cIdx) => {
                          const globalIdx = images.findIndex((item) => item.id === img.id);
                          const displaySrc =
                            img.status === 'uploaded' && img.url
                              ? getOptimizedCloudinaryUrl(img.url, { width: 500 })
                              : img.previewUrl || img.url || '';

                          return (
                            <div
                              key={img.id}
                              className={`rounded-xl overflow-hidden border bg-white dark:bg-[var(--surface)] flex flex-col ${img.status === 'error'
                                ? 'border-rose-400'
                                : img.isPrimary
                                  ? 'border-[var(--adm-gold)] ring-2 ring-amber-500/20'
                                  : 'border-slate-200 dark:border-[var(--line)]'
                                }`}
                            >
                              <div className="relative aspect-[3/4] bg-slate-100 dark:bg-white/5 group overflow-hidden">
                                {displaySrc ? (
                                  <img
                                    src={displaySrc}
                                    loading="lazy"
                                    alt={img.altText || `${col.name} view ${cIdx + 1}`}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                                    <ImageIcon className="w-6 h-6" />
                                  </div>
                                )}

                                <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 z-10 pointer-events-none">
                                  {img.isPrimary ? (
                                    <span className="bg-[#111111] text-[#D4AF37] text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                                      Primary
                                    </span>
                                  ) : (
                                    <span className="bg-black/70 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-md">
                                      #{cIdx + 1}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveImage(globalIdx)}
                                    className="pointer-events-auto p-1 rounded-full bg-black/70 text-white hover:bg-red-600 transition-colors"
                                    aria-label={`Remove ${col.name} image ${cIdx + 1}`}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>

                                {img.status === 'uploading' && (
                                  <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center p-2 gap-1.5 z-[5]">
                                    <Loader2 className="w-4 h-4 text-white animate-spin" />
                                    <span className="text-[10px] font-semibold text-white">
                                      {img.progress || 0}%
                                    </span>
                                  </div>
                                )}

                                {img.status === 'uploaded' && (
                                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1 z-[6]">
                                    <button
                                      type="button"
                                      onClick={() => handleMoveImageWithinGroup(img.id, -1, col.id)}
                                      disabled={cIdx === 0}
                                      className="p-1.5 rounded-full bg-white text-slate-800 hover:bg-[var(--adm-active-bg)] disabled:opacity-40"
                                      title="Move Left"
                                    >
                                      <ArrowLeft className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSetPrimaryImage(globalIdx)}
                                      className="p-1.5 rounded-full bg-white text-amber-600 hover:bg-amber-100"
                                      title={`Set Primary for ${col.name}`}
                                    >
                                      <Star className="w-3 h-3 fill-current" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveImageWithinGroup(img.id, 1, col.id)}
                                      disabled={cIdx === colorImages.length - 1}
                                      className="p-1.5 rounded-full bg-white text-slate-800 hover:bg-[var(--adm-active-bg)] disabled:opacity-40"
                                      title="Move Right"
                                    >
                                      <ArrowRight className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleTriggerReplaceImage(globalIdx)}
                                      className="p-1.5 rounded-full bg-white text-sky-700 hover:bg-sky-50"
                                      title="Replace Image"
                                    >
                                      <RefreshCw className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </div>

                              <div className="px-2 py-1.5 border-t border-slate-100 dark:border-[var(--line)] flex items-center justify-between gap-1">
                                <span
                                  className="text-[10px] font-medium text-slate-600 dark:text-[var(--text-muted)] truncate"
                                  title={img.fileName}
                                >
                                  {img.fileName || `${col.name} #${cIdx + 1}`}
                                </span>
                                {img.status === 'error' && pendingFilesRef.current.has(img.id) && (
                                  <button
                                    type="button"
                                    onClick={() => handleRetryImage(globalIdx)}
                                    className="text-[10px] font-semibold text-rose-600 hover:underline shrink-0"
                                  >
                                    Retry
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 5: Multi-Variant Sizing & Stock Matrix */}
      <section
        id="sec-matrix"
        className="bg-[#FFFFFF] dark:bg-[var(--surface)] p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-[var(--line)] shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[var(--line)]">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] text-xs font-bold flex items-center justify-center">
              5
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)]">
                Multi-Variant Sizing &amp; Stock Matrix
              </h2>
              <p className="text-xs text-slate-500 dark:text-[var(--text-muted)]">
                Every Color + Size row maintains its own unique SKU and independent stock quantity.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddVariantRow}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs font-semibold shadow-xs self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" /> Add Variant Row
          </button>
        </div>

        {duplicateRowIndices.size > 0 && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Duplicate Color + Size combination or duplicate Variant SKU highlighted below. Every variant must be unique.
            </span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                <th className="py-2.5 px-3">Color</th>
                <th className="py-2.5 px-3">Size</th>
                <th className="py-2.5 px-3">Variant SKU</th>
                <th className="py-2.5 px-3">Stock Quantity</th>
                <th className="py-2.5 px-3">Price Override (₹)</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {variants.map((v, idx) => {
                const isDupe = duplicateRowIndices.has(idx);
                const matchedCol = colors.find((c) => c.id === v.colorId);

                return (
                  <tr
                    key={idx}
                    className={isDupe ? 'bg-rose-50/70' : 'hover:bg-slate-50/60 dark:hover:bg-white/[0.02]'}
                  >
                    <td className="py-2.5 px-3">
                      <div className="relative flex items-center">
                        {matchedCol && (
                          <span
                            className="absolute left-2.5 w-3.5 h-3.5 rounded-full border border-black/25 pointer-events-none z-10"
                            style={{ backgroundColor: matchedCol.hex }}
                          />
                        )}
                        <select
                          value={v.colorId}
                          onChange={(e) => {
                            if (e.target.value === '__ADD_NEW__') {
                              setTargetVariantIndex(idx);
                              setIsAddColorModalOpen(true);
                            } else {
                              handleUpdateVariant(idx, 'colorId', e.target.value);
                            }
                          }}
                          className={`${INPUT_BLUE_CLS} w-full py-1.5 text-xs font-medium ${matchedCol ? 'pl-8 pr-2.5' : 'px-2.5'
                            }`}
                        >
                          <option value="">Select Color</option>
                          {colors.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                          <option value="__ADD_NEW__">+ Create New Color...</option>
                        </select>
                      </div>
                    </td>

                    <td className="py-2.5 px-3">
                      <select
                        value={v.sizeId}
                        onChange={(e) => handleUpdateVariant(idx, 'sizeId', e.target.value)}
                        className={`${INPUT_BLUE_CLS} w-full px-2.5 py-1.5 text-xs font-bold`}
                      >
                        <option value="">Select Size</option>
                        {sizes.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={v.sku}
                        onChange={(e) => handleUpdateVariant(idx, 'sku', e.target.value.toUpperCase())}
                        placeholder="e.g. MC-LEH-001-SAL-S"
                        className={`${INPUT_BLUE_CLS} w-full px-2.5 py-1.5 text-xs font-mono uppercase`}
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={v.stock}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          handleUpdateVariant(idx, 'stock', Number.isNaN(parsed) || parsed < 0 ? 0 : parsed);
                        }}
                        className={`${INPUT_BLUE_CLS} w-24 px-2.5 py-1.5 text-xs font-bold`}
                      />
                    </td>

                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        value={v.priceOverride}
                        onChange={(e) => handleUpdateVariant(idx, 'priceOverride', e.target.value)}
                        placeholder={basePrice ? String(basePrice) : 'Base price'}
                        className={`${INPUT_BLUE_CLS} w-28 px-2.5 py-1.5 text-xs`}
                      />
                    </td>

                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveVariant(idx)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors"
                        title="Remove variant row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 6: Inventory Summary */}
      <section
        id="sec-summary"
        className="bg-[#FFFFFF] dark:bg-[var(--surface)] p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-[var(--line)] shadow-sm space-y-5"
      >
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-[var(--line)]">
          <span className="w-7 h-7 rounded-lg bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] text-xs font-bold flex items-center justify-center">
            6
          </span>
          <div>
            <h2 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)]">
              Inventory Summary
            </h2>
            <p className="text-xs text-slate-500 dark:text-[var(--text-muted)]">
              Live overview across colors, size combinations, and total available units.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs text-slate-500 font-medium">Colors</span>
            <p className="font-serif text-2xl font-bold text-slate-900 mt-0.5">
              {inventorySummary.totalColors}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs text-slate-500 font-medium">Total Variants</span>
            <p className="font-serif text-2xl font-bold text-slate-900 mt-0.5">
              {inventorySummary.totalVariants}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[var(--adm-active-bg)] border border-[var(--adm-gold)]">
            <span className="text-xs text-[var(--adm-gold-ink)] font-medium">Total Stock Units</span>
            <p className="font-serif text-2xl font-bold text-[var(--adm-text)] mt-0.5">
              {inventorySummary.totalUnits.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs text-slate-500 font-medium">Low / Out Alerts</span>
            <p className="font-serif text-2xl font-bold text-slate-900 mt-0.5">
              {inventorySummary.lowCount} low · {inventorySummary.outCount} out
            </p>
          </div>
        </div>

        {inventorySummary.perColor.length > 0 && (
          <div className="flex flex-wrap gap-2.5">
            {inventorySummary.perColor.map((pc) => (
              <div
                key={pc.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs"
              >
                <span
                  className="w-3 h-3 rounded-full border border-black/20"
                  style={{ backgroundColor: pc.hex }}
                />
                <span className="font-bold text-slate-800">{pc.name}:</span>
                <span className="text-slate-600">
                  {pc.variantCount} sizes · {pc.stockUnits} units · {pc.imageCount} photos
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECTION 7: Save Product Bar */}
      <section
        id="sec-save"
        className="bg-[#FFFFFF] dark:bg-[var(--surface)] p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-[var(--line)] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <p className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)]">
            {isEdit ? 'Ready to save product updates?' : 'Ready to publish product to Muskan Collection?'}
          </p>
          <p className="text-xs text-slate-500 dark:text-[var(--text-muted)]">
            {basePrice ? `Base Price: ${formatINR(Number(basePrice))} · ` : ''}
            {images.length} image(s) · {variants.length} variant(s) · {inventorySummary.totalUnits} total stock units
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/secure-panel-19x08/dashboard/products"
            className="px-5 py-2.5 rounded-full border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-semibold transition-colors"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-7 py-2.5 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-all shadow-sm"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Product...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#ffffff]" />
                <span>{isEdit ? 'Update Product' : 'Save & Publish Product'}</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Modal: Confirm Size Removal when Stock > 0 */}
      {pendingSizeRemoval && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-[var(--surface)] rounded-2xl border border-slate-200 dark:border-[var(--line)] shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)]">
                  Remove Size {pendingSizeRemoval.sizeObj.name}?
                </h4>
                <p className="text-xs text-slate-600 dark:text-[var(--text-secondary)] mt-1 leading-relaxed">
                  <strong>
                    {pendingSizeRemoval.colorObj.name} · Size {pendingSizeRemoval.sizeObj.name}
                  </strong>{' '}
                  currently has <strong>{pendingSizeRemoval.stock} units</strong> in stock. Removing
                  this size will delete its stock row for{' '}
                  <strong>{pendingSizeRemoval.colorObj.name}</strong> only (other colors will not be
                  affected).
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-[var(--line)]">
              <button
                type="button"
                onClick={() => setPendingSizeRemoval(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[var(--line)] hover:bg-slate-50 text-slate-700 dark:text-[var(--text-primary)] text-xs font-semibold"
              >
                Keep Size
              </button>
              <button
                type="button"
                onClick={() =>
                  executeRemoveSizeForColor(
                    pendingSizeRemoval.colorObj.id,
                    pendingSizeRemoval.sizeObj.id
                  )
                }
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                Remove Size &amp; Stock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add New Color Type Manually */}
      {isAddColorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[var(--adm-active-bg)] flex items-center justify-center text-[var(--adm-gold-ink)]">
                  <Palette className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-serif text-lg font-bold text-slate-900">
                    Create New Color
                  </h4>
                  <p className="text-xs text-slate-500">
                    Add a custom swatch name &amp; shade to your catalog.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddColorModalOpen(false);
                  setTargetVariantIndex(null);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Color Name *
                </label>
                <input
                  type="text"
                  value={newColorName}
                  onChange={(e) => setNewColorName(e.target.value)}
                  placeholder="e.g. Salmon Pink, Navy Blue, Crimson"
                  className={`${INPUT_BLUE_CLS} w-full px-3.5 py-2 text-xs`}
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Color Shade (Hex Code) *
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    value={newColorHex.startsWith('#') && newColorHex.length === 7 ? newColorHex : '#008080'}
                    onChange={(e) => setNewColorHex(e.target.value.toUpperCase())}
                    className="w-10 h-10 rounded-xl cursor-pointer border border-slate-300 p-0.5 bg-white shrink-0"
                  />
                  <input
                    type="text"
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value.toUpperCase())}
                    placeholder="#FA8072"
                    maxLength={7}
                    className={`${INPUT_BLUE_CLS} flex-1 px-3.5 py-2 text-xs font-mono uppercase`}
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-600 mb-1.5">
                  Quick Presets:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { name: 'Salmon Pink', hex: '#FA8072' },
                    { name: 'Black', hex: '#111111' },
                    { name: 'White', hex: '#FFFFFF' },
                    { name: 'Navy Blue', hex: '#1E3A8A' },
                    { name: 'Maroon', hex: '#800000' },
                    { name: 'Champagne Gold', hex: '#D4AF37' },
                    { name: 'Emerald Green', hex: '#047857' },
                    { name: 'Peach', hex: '#FFE5B4' },
                  ].map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        setNewColorName(preset.name);
                        setNewColorHex(preset.hex);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--adm-border)] bg-[var(--adm-card-bg)] hover:bg-[var(--adm-hover-bg)] text-xs font-medium"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/20"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsAddColorModalOpen(false);
                  setTargetVariantIndex(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                disabled={isCreatingColor}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateColor}
                disabled={isCreatingColor}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs font-semibold shadow-xs disabled:opacity-50"
              >
                {isCreatingColor ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Creating...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Save &amp; Add Color</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
