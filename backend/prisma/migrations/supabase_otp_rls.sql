-- Optional Supabase Postgres RLS reference migration for otp_challenges & auth_audit_logs
-- Never expose plaintext OTPs or allow anon/authenticated client access (service_role only).

create table if not exists public.otp_challenges (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('WHATSAPP', 'EMAIL')),
  purpose text not null check (purpose in ('LOGIN', 'REGISTER', 'PASSWORD_RESET', 'LINK_PHONE')),
  identifier text not null,
  otp_hash text not null,
  attempt_count integer not null default 0,
  max_attempts integer not null default 5,
  expires_at timestamptz not null,
  verified_at timestamptz,
  consumed_at timestamptz,
  reset_used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.otp_challenges enable row level security;

-- Deny all direct client access; backend service_role bypasses RLS securely
drop policy if exists "deny_all_client_otp_challenges" on public.otp_challenges;
create policy "deny_all_client_otp_challenges"
  on public.otp_challenges
  for all
  to anon, authenticated
  using (false)
  with check (false);
