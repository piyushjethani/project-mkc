'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2, ArrowLeft } from 'lucide-react';
import BlogForm from '@/components/admin/BlogForm';
import { getAdminBlogById } from '@/services/blog.service';

export default function EditAdminBlogPage() {
  const { id } = useParams();
  const [blog, setBlog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getAdminBlogById(id)
      .then((data) => {
        if (!data) {
          setError('Blog article not found.');
        } else {
          setBlog(data);
        }
      })
      .catch((err) => setError(err?.message || 'Could not load blog article.'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
        <Loader2 className="w-7 h-7 animate-spin text-[var(--gold-text)]" />
        <p className="text-xs uppercase tracking-widest">Loading Blog Editor...</p>
      </div>
    );
  }

  if (error || !blog) {
    return (
      <div className="py-16 text-center space-y-4">
        <p className="text-sm text-[var(--danger-text)]">{error || 'Blog not found'}</p>
        <Link
          href="/admin/secure-panel-19x08/dashboard/blogs"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-[var(--border)] bg-[var(--surface)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Blog Management
        </Link>
      </div>
    );
  }

  return <BlogForm initialBlog={blog} isEdit />;
}
