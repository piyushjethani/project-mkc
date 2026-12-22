'use client';

import { useState } from 'react';
import { Share2, Check, Copy } from 'lucide-react';
import { toast } from 'sonner';

export default function BlogShareButtons({ title = '', url = '' }) {
  const [copied, setCopied] = useState(false);

  const shareUrl =
    url || (typeof window !== 'undefined' ? window.location.href : 'https://muskancollection.in/blogs');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Article link copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy link');
    }
  };

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTitle = encodeURIComponent(title);

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.16em] text-[var(--text-muted)] mr-1">
        <Share2 className="w-3.5 h-3.5 text-[var(--gold-text)]" />
        Share
      </span>

      <a
        href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-heading)] hover:border-[var(--gold)] transition-colors"
      >
        WhatsApp
      </a>

      <a
        href={`https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-heading)] hover:border-[var(--gold)] transition-colors"
      >
        X / Twitter
      </a>

      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-heading)] hover:border-[var(--gold)] transition-colors"
      >
        Facebook
      </a>

      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--surface-raised)] border border-[var(--border)] text-[var(--text-heading)] hover:border-[var(--gold)] transition-colors"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 text-[var(--success-text)]" />
            Copied
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5 text-[var(--gold-text)]" />
            Copy Link
          </>
        )}
      </button>
    </div>
  );
}
