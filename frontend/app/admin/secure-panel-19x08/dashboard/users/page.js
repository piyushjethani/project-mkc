'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Shield,
  User as UserIcon,
  Loader2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { getAdminUsers, updateAdminUserRole } from '@/services/supabaseAuth.service';
import { toast } from 'sonner';

export default function AdminUsersDirectoryPage() {
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [updatingId, setUpdatingId] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminUsers({
        page,
        limit: 20,
        search: search.trim() || undefined,
        role: roleFilter === 'ALL' ? undefined : roleFilter,
      });
      setUsers(res?.data?.users || []);
      setMeta(res?.meta || { total: 0, page: 1, limit: 20, totalPages: 1 });
    } catch (err) {
      toast.error(err?.message || 'Failed to load registered users');
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleRoleToggle = async (u) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    setUpdatingId(u.id);
    try {
      await updateAdminUserRole(u.id, nextRole);
      toast.success(`${u.email} role updated to ${nextRole}`);
      loadUsers();
    } catch (err) {
      toast.error(err?.message || 'Could not update user role');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-rose-light p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-rose-gold">
            Access Control &amp; Supabase Sync
          </span>
          <h1 className="font-serif text-2xl font-bold text-burgundy mt-0.5">
            Registered Users &amp; Roles
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Mirrored from Supabase Auth into MySQL (`users`). Promote trusted staff to{' '}
            <strong className="text-burgundy">admin</strong> or revoke privileges at any time.
          </p>
        </div>

        <button
          type="button"
          onClick={loadUsers}
          disabled={loading}
          className="px-4 py-2 rounded-xl border border-rose-light text-xs font-semibold text-burgundy hover:bg-blush/30 inline-flex items-center gap-1.5 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh ({meta.total})</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-rose-light p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          {['ALL', 'admin', 'user'].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRoleFilter(r);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider transition-colors ${
                roleFilter === r
                  ? 'bg-burgundy text-white'
                  : 'bg-blush/30 text-[var(--text-secondary)] hover:bg-rose-light'
              }`}
            >
              {r === 'ALL' ? 'All Accounts' : `${r}s`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by full name or email..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full pl-10 pr-4 py-2 text-xs rounded-xl"
          />
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-rose-light shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-burgundy mx-auto mb-2" />
            <p className="text-xs text-[var(--text-secondary)]">Loading MySQL user directory...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <UserIcon className="w-10 h-10 text-[var(--text-muted)] mx-auto" />
            <h3 className="font-serif text-base font-bold text-burgundy">No Users Found</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Users registering via `/register` automatically sync here with default role `user`.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-blush/30 border-b border-rose-light text-[var(--text-secondary)] uppercase font-semibold tracking-wider">
                <tr>
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Supabase UID</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-light/40">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-blush/15 transition-colors">
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">#{u.id}</td>
                    <td className="py-3 px-4 font-bold text-ink">{u.fullName}</td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">
                      <div>{u.email}</div>
                      {u.phone && (
                        <div className="text-xs text-[var(--text-muted)] font-mono">+91 {u.phone}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[var(--text-muted)]">
                      {u.supabaseUid ? `${u.supabaseUid.slice(0, 12)}...` : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                          u.role === 'admin'
                            ? 'bg-emerald-500/15 text-emerald-600'
                            : 'bg-blush text-burgundy border border-rose-light'
                        }`}
                      >
                        {u.role === 'admin' ? (
                          <Shield className="w-3 h-3" />
                        ) : (
                          <UserIcon className="w-3 h-3" />
                        )}
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">
                      {new Date(u.createdAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={updatingId === u.id}
                        onClick={() => handleRoleToggle(u)}
                        className="px-3 py-1.5 rounded-lg border border-[var(--adm-border)] text-xs font-semibold text-[var(--adm-text)] hover:bg-[var(--adm-gold)] hover:text-white dark:hover:text-[#151515] hover:border-[var(--adm-gold)] transition-colors disabled:opacity-50"
                      >
                        {updatingId === u.id
                          ? 'Updating...'
                          : u.role === 'admin'
                          ? 'Demote to User'
                          : 'Make Admin'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {meta.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-rose-light flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">
              Page {meta.page} of {meta.totalPages} ({meta.total} accounts)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-rose-light disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-rose-light disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
