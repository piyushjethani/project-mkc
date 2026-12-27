'use client';

import { useState } from 'react';
import { CheckCircle2, ImagePlus, Loader2, Star, Trash2, X } from 'lucide-react';
import { submitPrivateReview, uploadReviewImage } from '@/services/customer-account.service';
import { toast } from 'sonner';

export default function WriteReviewModal({
  isOpen,
  onClose,
  order,
  item,
  onSubmitted,
}) {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !order || !item) return null;

  const handleImageSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = 5 - images.length;
    if (remaining <= 0) {
      toast.error('You can upload up to 5 images per review.');
      return;
    }

    const batch = files.slice(0, remaining);
    setUploading(true);
    setErrorMsg('');
    try {
      const uploadedUrls = [];
      for (const file of batch) {
        if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
          throw new Error('Only JPG, PNG, and WebP images are allowed.');
        }
        if (file.size > 5 * 1024 * 1024) {
          throw new Error('Each image must be 5 MB or smaller.');
        }
        const res = await uploadReviewImage(file);
        if (res?.data?.url || res?.url) {
          uploadedUrls.push(res.data?.url || res.url);
        }
      }
      setImages((prev) => [...prev, ...uploadedUrls].slice(0, 5));
    } catch (err) {
      const msg = err?.message || 'Unable to upload image.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const cleanComment = comment.trim();
    if (cleanComment.length < 3) {
      setErrorMsg('Please share at least a few words of feedback.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPrivateReview({
        orderId: order.id,
        productId: item.productId,
        rating,
        comment: cleanComment,
        images,
      });
      setSubmitted(true);
      toast.success(res?.message || 'Thank you! Your private feedback has been submitted.');
      if (typeof onSubmitted === 'function') {
        onSubmitted({
          orderId: order.id,
          productId: item.productId,
          rating,
          status: 'NEW',
        });
      }
    } catch (err) {
      const msg = err?.message || 'Unable to submit review right now.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const displayStar = hoverRating || rating;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Write private product review"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--line)]">
          <div>
            <span className="text-[10px] uppercase tracking-[0.2em] text-[#B69A69] font-semibold">
              Private Boutique Feedback
            </span>
            <h3 className="font-serif text-xl text-[var(--ink)] mt-0.5">
              Write a Review
            </h3>
            <p className="text-xs text-[var(--mute)] mt-0.5">
              Order #{order.orderNumber} · {item.productName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review modal"
            className="p-1.5 rounded-full hover:bg-[var(--bg2)] text-[var(--mute)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 mx-auto grid place-items-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="font-serif text-xl text-[var(--ink)]">Feedback Received</h4>
              <p className="text-xs text-[var(--mute)] max-w-sm mx-auto leading-relaxed">
                Thank you for sharing your experience with Muskan Collection. Your feedback is private and goes directly to our concierge &amp; quality team.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-[var(--btn)] text-white text-xs font-semibold uppercase tracking-[0.14em]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 font-medium">
                {errorMsg}
              </div>
            )}

            {/* Star Rating */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink)]">
                Your Rating
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                    className="p-1 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`w-7 h-7 ${
                        star <= displayStar
                          ? 'fill-[#D4AF37] text-[#D4AF37]'
                          : 'text-neutral-300 dark:text-neutral-600'
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs font-semibold text-[var(--mute)]">
                  {rating} / 5
                </span>
              </div>
            </div>

            {/* Written Feedback */}
            <div className="space-y-1.5">
              <label
                htmlFor="private-review-comment"
                className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink)]"
              >
                Your Feedback
              </label>
              <textarea
                id="private-review-comment"
                rows={4}
                required
                maxLength={2000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share your thoughts on fabric quality, fit, embroidery, or delivery experience..."
                className="w-full rounded-xl border border-[#000000] bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-black/15"
              />
            </div>

            {/* Optional Product Images */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-[var(--ink)]">
                  Product Photos (Optional, up to 5)
                </label>
                <span className="text-[11px] text-[var(--mute)]">{images.length} / 5</span>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative w-16 h-16 rounded-lg border border-[var(--line)] overflow-hidden bg-[var(--bg2)]"
                  >
                    <img src={url} alt={`Review upload ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove image"
                      className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/70 text-white"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}

                {images.length < 5 && (
                  <label className="w-16 h-16 rounded-lg border border-dashed border-[var(--line)] hover:border-[#B69A69] flex flex-col items-center justify-center cursor-pointer text-[var(--mute)] hover:text-[#B69A69] transition-colors">
                    {uploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <ImagePlus className="w-4 h-4" />
                        <span className="text-[9px] mt-0.5">Add</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={uploading}
                      onChange={handleImageSelect}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[var(--line)] hover:bg-[var(--bg2)] text-xs font-semibold text-[var(--ink)] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uploading}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#78172F] hover:bg-[#5E1124] text-white text-xs font-semibold uppercase tracking-[0.12em] shadow-sm transition-colors disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Submit Review</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
