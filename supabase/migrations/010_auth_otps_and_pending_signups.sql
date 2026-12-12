-- ==============================================================================
-- TutorBuddy AI — Step 10: Secure Backend OTP, Pending Signups & Rate Limiting
-- Safe & Idempotent: Run this in Supabase Dashboard -> SQL Editor -> New Query
-- ==============================================================================

create extension if not exists "pgcrypto";

-- 1. Pending Signups (account is NOT created in auth.users until OTP is verified)
create table if not exists public.pending_signups (
  email text primary key,
  display_name text not null,
  password_ciphertext text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pending_signups_expires_at
  on public.pending_signups(expires_at);

-- 2. Hashed OTP Challenges (strictly bound to normalized email + purpose)
create table if not exists public.auth_otps (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null check (purpose in ('signup', 'password_reset')),
  otp_hash text not null,
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts > 0),
  is_locked boolean not null default false,
  is_used boolean not null default false,
  expires_at timestamptz not null,
  last_sent_at timestamptz not null default now(),
  request_ip text,
  reset_token_hash text,
  reset_expires_at timestamptz,
  reset_used boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_auth_otps_email_purpose_created
  on public.auth_otps(email, purpose, created_at desc);

create index if not exists idx_auth_otps_reset_lookup
  on public.auth_otps(email, purpose, reset_used)
  where reset_token_hash is not null;

-- 3. Persistent OTP Send / Resend Rate-Limit Audit Log (per email & per IP)
create table if not exists public.auth_rate_limit_events (
  id uuid primary key default gen_random_uuid(),
  rate_key text not null,
  purpose text not null check (purpose in ('signup', 'password_reset')),
  created_at timestamptz not null default now()
);

create index if not exists idx_auth_rate_limit_events_key_created
  on public.auth_rate_limit_events(rate_key, created_at desc);

-- 4. Lock down tables via RLS: ONLY service_role (backend) may access them
alter table public.pending_signups enable row level security;
alter table public.auth_otps enable row level security;
alter table public.auth_rate_limit_events enable row level security;

revoke all on table public.pending_signups from public, anon, authenticated;
revoke all on table public.auth_otps from public, anon, authenticated;
revoke all on table public.auth_rate_limit_events from public, anon, authenticated;

-- 5. Case-insensitive auth.users lookup helper (service_role only)
create or replace function public.find_auth_user_by_email(target_email text)
returns table (
  id uuid,
  email text,
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb
)
language sql
security definer
set search_path = auth, public
as $$
  select
    u.id,
    u.email::text,
    u.email_confirmed_at,
    u.raw_user_meta_data
  from auth.users u
  where lower(trim(u.email)) = lower(trim(target_email))
  limit 1;
$$;

revoke all on function public.find_auth_user_by_email(text) from public, anon, authenticated;
grant execute on function public.find_auth_user_by_email(text) to service_role;

notify pgrst, 'reload schema';
