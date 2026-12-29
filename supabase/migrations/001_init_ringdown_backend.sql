-- Supabase Free-Tier Schema for Ringdown Source Factors & ringdown-sbi
-- Run in Supabase SQL Editor or via `supabase db push`

create extension if not exists pgcrypto;

-- 1. Shareable explorer view snapshots (powers "Share view" button)
create table if not exists public.shared_snapshots (
  id uuid primary key default gen_random_uuid(),
  short_code text not null unique default substring(encode(gen_random_bytes(6), 'hex') from 1 for 8),
  title text not null check (char_length(title) between 1 and 120),
  state jsonb not null check (pg_column_size(state) <= 4096),
  created_at timestamptz not null default now()
);

create index if not exists idx_shared_snapshots_created_at
  on public.shared_snapshots (created_at desc);

-- 2. SXS catalog ringdown fit summaries (BBH:0305 + 589-sim sweep / D:\.sxs future)
create table if not exists public.sxs_catalog_fits (
  sim_id text primary key,
  catalog_version text not null default 'v2_thesis_sweep',
  mass_ratio_q double precision,
  chi_eff double precision,
  chi_f double precision not null,
  m_f double precision not null,
  t0_over_m double precision not null default 0.0,
  n_overtones integer not null default 7,
  mismatch_n7 double precision,
  peak_overtone_n integer,
  memory_removed boolean not null default false,
  c_ratios jsonb,
  e_ratios jsonb,
  t_ratios jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_sxs_catalog_fits_chi_f
  on public.sxs_catalog_fits (chi_f);

-- 3. Neural SBI / DINGO-IS posterior benchmark runs (from Project B: ringdown-sbi)
create table if not exists public.sbi_posterior_runs (
  run_id text primary key,
  event_label text not null,
  phase text not null,
  model_arch text not null,
  optimal_snr double precision,
  n_proposals integer,
  ess double precision,
  efficiency_pct double precision,
  log_z_is double precision,
  log_z_err double precision,
  ln_b_221_vs_220 double precision,
  summary jsonb not null,
  created_at timestamptz not null default now()
);

-- Strict Row-Level Security (RLS)
alter table public.shared_snapshots enable row level security;
alter table public.sxs_catalog_fits enable row level security;
alter table public.sbi_posterior_runs enable row level security;

-- Public read-only access for research catalog & snapshots
create policy "Public read shared_snapshots"
  on public.shared_snapshots for select
  to anon, authenticated
  using (true);

create policy "Public insert bounded shared_snapshots"
  on public.shared_snapshots for insert
  to anon, authenticated
  with check (
    char_length(title) between 1 and 120
    and pg_column_size(state) <= 4096
    and jsonb_typeof(state) = 'object'
  );

create policy "Public read sxs_catalog_fits"
  on public.sxs_catalog_fits for select
  to anon, authenticated
  using (true);

create policy "Public read sbi_posterior_runs"
  on public.sbi_posterior_runs for select
  to anon, authenticated
  using (true);
