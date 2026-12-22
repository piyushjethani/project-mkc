'use client';

import AdminDashboardLayout from './dashboard/layout';
import AdminDashboardPage from './dashboard/page';

export default function AdminRootPage() {
  return (
    <AdminDashboardLayout>
      <AdminDashboardPage />
    </AdminDashboardLayout>
  );
}
