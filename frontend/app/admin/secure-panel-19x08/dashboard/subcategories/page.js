'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function SubcategoriesRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/admin/secure-panel-19x08/dashboard/categories');
  }, [router]);
  return <div className="p-8 text-center text-xs text-[var(--text-muted)]">Redirecting to Categories...</div>;
}
