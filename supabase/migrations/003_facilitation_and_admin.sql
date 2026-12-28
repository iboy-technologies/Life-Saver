-- Life-Saver v3 Migration:
-- Donor circumstances intake, custom facilitation items, patient approval,
-- payment clearance tracking, and admin country management grants.

alter table public.donor_facilitations
  add column if not exists donor_location text,
  add column if not exists transport_mode text default 'road',
  add column if not exists companion_needed boolean not null default false,
  add column if not exists custom_items jsonb not null default '[]'::jsonb,
  add column if not exists patient_approved boolean not null default false,
  add column if not exists patient_approved_at timestamptz,
  add column if not exists payment_method text,
  add column if not exists payment_reference text,
  add column if not exists paid_by_name text,
  add column if not exists cleared_at timestamptz;

-- Allow Admin to insert/update/delete supported_countries
grant insert, update, delete on public.supported_countries to authenticated;

-- Allow involved donors to insert/update their facilitation circumstances & special-care items
create policy "Donors can insert facilitation intake for their match"
  on public.donor_facilitations for insert
  with check (
    exists (select 1 from public.donors d where d.id = donor_id and d.profile_id = auth.uid())
  );

create policy "Donors can update facilitation intake for their match"
  on public.donor_facilitations for update
  using (
    exists (select 1 from public.donors d where d.id = donor_id and d.profile_id = auth.uid())
  );
