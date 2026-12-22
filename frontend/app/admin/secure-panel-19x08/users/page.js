'use client';

import AdminDashboardLayout from '../dashboard/layout';
import AdminUsersDirectoryPage from '../dashboard/users/page';

export default function AdminUsersPage() {
  return (
    <AdminDashboardLayout>
      <AdminUsersDirectoryPage />
    </AdminDashboardLayout>
  );
}
