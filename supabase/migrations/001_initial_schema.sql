-- Life-Saver Initial Database Schema & Row-Level Security
-- Run this in your Supabase SQL Editor

create extension if not exists "pgcrypto";

-- 1. Supported Countries (Global with configurable eligibility)
create table if not exists public.supported_countries (
  code char(2) primary key,
  name text not null,
  is_active boolean not null default true,
  min_donor_age integer not null default 18,
  allows_living_donation boolean not null default true,
  allows_deceased_donation boolean not null default true,
  notes text,
  created_at timestamptz not null default now()
);

-- 2. User Profiles (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('donor', 'patient', 'hospital', 'admin')),
  full_name text not null,
  email text not null,
  phone text,
  country_code char(2) not null references public.supported_countries(code),
  city text not null,
  created_at timestamptz not null default now()
);

-- 3. Hospitals (must be verified by Admin before accessing matching)
create table if not exists public.hospitals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  name text not null,
  license_number text not null,
  country_code char(2) not null references public.supported_countries(code),
  city text not null,
  address text not null,
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'rejected')),
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- 4. Donors
create table if not exists public.donors (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  blood_type text not null check (blood_type in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  organs_pledged text[] not null default '{}',
  donation_type text not null check (donation_type in ('living', 'deceased', 'both')),
  date_of_birth date not null,
  is_available boolean not null default true,
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'rejected')),
  verified_by_hospital_id uuid references public.hospitals(id),
  medical_notes text,
  created_at timestamptz not null default now()
);

-- 5. Patients (Recipients)
create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  hospital_id uuid references public.hospitals(id),
  blood_type text not null check (blood_type in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  organ_needed text not null,
  urgency_level text not null default 'medium' check (urgency_level in ('low', 'medium', 'high', 'critical')),
  waitlist_status text not null default 'waiting' check (waitlist_status in ('waiting', 'matched', 'transplanted', 'inactive')),
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'rejected')),
  clinical_notes text,
  created_at timestamptz not null default now()
);

-- 6. Organ Matches
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null references public.donors(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  hospital_id uuid not null references public.hospitals(id) on delete cascade,
  organ text not null,
  compatibility_score integer not null check (compatibility_score between 0 and 100),
  status text not null default 'proposed' check (status in ('proposed', 'accepted', 'in_transit', 'completed', 'declined')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Audit Logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Helper functions for RLS
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_verified_hospital()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.hospitals
    where owner_id = auth.uid() and verification_status = 'verified'
  );
$$;

-- Enable RLS on all tables
alter table public.supported_countries enable row level security;
alter table public.profiles enable row level security;
alter table public.hospitals enable row level security;
alter table public.donors enable row level security;
alter table public.patients enable row level security;
alter table public.matches enable row level security;
alter table public.audit_logs enable row level security;

-- RLS Policies: supported_countries
create policy "Anyone can read supported countries"
  on public.supported_countries for select
  using (true);

create policy "Admins can manage supported countries"
  on public.supported_countries for all
  using (public.is_admin())
  with check (public.is_admin());

-- RLS Policies: profiles
create policy "Users can view own profile"
  on public.profiles for select
  using (id = auth.uid() or public.is_admin() or public.is_verified_hospital());

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (id = auth.uid() and role in ('donor', 'patient', 'hospital'));

create policy "Users can update own profile"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- RLS Policies: hospitals
create policy "Hospitals can view own record and verified hospitals are visible"
  on public.hospitals for select
  using (owner_id = auth.uid() or verification_status = 'verified' or public.is_admin());

create policy "Hospital owners can register pending hospital"
  on public.hospitals for insert
  with check (owner_id = auth.uid() and verification_status = 'pending');

create policy "Hospital owners can update own details without self-verifying"
  on public.hospitals for update
  using (owner_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (owner_id = auth.uid() and verification_status = (select h.verification_status from public.hospitals h where h.id = hospitals.id))
  );

-- RLS Policies: donors
create policy "Donors, verified hospitals, and admins can view donors"
  on public.donors for select
  using (profile_id = auth.uid() or public.is_verified_hospital() or public.is_admin());

create policy "Donors can register themselves"
  on public.donors for insert
  with check (profile_id = auth.uid() and verification_status = 'pending');

create policy "Donors can update own profile; verified hospitals can verify"
  on public.donors for update
  using (profile_id = auth.uid() or public.is_verified_hospital() or public.is_admin())
  with check (
    public.is_verified_hospital()
    or public.is_admin()
    or (profile_id = auth.uid() and verification_status = (select d.verification_status from public.donors d where d.id = donors.id))
  );

-- RLS Policies: patients
create policy "Patients, verified hospitals, and admins can view patients"
  on public.patients for select
  using (profile_id = auth.uid() or public.is_verified_hospital() or public.is_admin());

create policy "Patients can register themselves"
  on public.patients for insert
  with check (profile_id = auth.uid() and verification_status = 'pending');

create policy "Patients can update own profile; verified hospitals can verify"
  on public.patients for update
  using (profile_id = auth.uid() or public.is_verified_hospital() or public.is_admin())
  with check (
    public.is_verified_hospital()
    or public.is_admin()
    or (profile_id = auth.uid() and verification_status = (select p.verification_status from public.patients p where p.id = patients.id))
  );

-- RLS Policies: matches
create policy "Match participants, verified hospitals, and admins can view matches"
  on public.matches for select
  using (
    public.is_verified_hospital()
    or public.is_admin()
    or exists (select 1 from public.donors d where d.id = donor_id and d.profile_id = auth.uid())
    or exists (select 1 from public.patients p where p.id = patient_id and p.profile_id = auth.uid())
  );

create policy "Verified hospitals and admins can create matches"
  on public.matches for insert
  with check (public.is_verified_hospital() or public.is_admin());

create policy "Verified hospitals and admins can update matches"
  on public.matches for update
  using (public.is_verified_hospital() or public.is_admin())
  with check (public.is_verified_hospital() or public.is_admin());

-- RLS Policies: audit_logs
create policy "Authenticated users can insert audit logs"
  on public.audit_logs for insert
  with check (actor_id = auth.uid());

create policy "Admins can read audit logs"
  on public.audit_logs for select
  using (public.is_admin());

-- Table-level grants for Supabase anon and authenticated roles
grant usage on schema public to anon, authenticated;
grant select on public.supported_countries to anon, authenticated;
grant select, insert, update on public.profiles, public.hospitals, public.donors, public.patients, public.matches to authenticated;
grant insert, select on public.audit_logs to authenticated;
