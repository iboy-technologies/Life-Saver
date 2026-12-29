-- Life-Saver v5 Migration:
-- Financial donations from visitors/sponsors via PayPal

create table if not exists public.financial_donations (
  id uuid primary key default gen_random_uuid(),
  donor_name text not null default 'Anonymous Supporter',
  donor_email text,
  cause text not null default 'general_welfare' check (cause in ('general_welfare', 'donor_travel', 'patient_support', 'medical_equipment')),
  amount_usd numeric not null check (amount_usd >= 1),
  message text,
  payment_reference text,
  status text not null default 'pending' check (status in ('pending', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table public.financial_donations enable row level security;

create policy "Admins can view all financial donations"
  on public.financial_donations for select
  using (public.is_admin());

grant all on public.financial_donations to service_role;
grant select on public.financial_donations to authenticated;
