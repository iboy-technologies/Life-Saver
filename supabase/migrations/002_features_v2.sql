-- Life-Saver v2 Migration:
-- Notifications, Hospital-Donor Messaging, Donor Facilitation,
-- Recovery Stories, Team Members, Partners & Public Media Storage

-- 1. Notifications (System alerts + Admin broadcasts)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid references public.profiles(id) on delete cascade,
  target_role text check (target_role in ('all', 'donor', 'patient', 'hospital', 'admin')),
  sender_id uuid references public.profiles(id) on delete set null,
  category text not null default 'update' check (category in ('urgent', 'match_update', 'policy', 'hospital_message', 'update')),
  title text not null,
  body text not null,
  read_by uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

-- 2. Direct Messages (Hospital <-> Donor)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid references public.matches(id) on delete set null,
  body text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3. Donor Facilitation (Hospital-audited expense & welfare support)
create table if not exists public.donor_facilitations (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches(id) on delete cascade,
  donor_id uuid not null references public.donors(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  hospital_id uuid not null references public.hospitals(id) on delete cascade,
  facilitator_type text not null default 'patient' check (facilitator_type in ('patient', 'hospital')),
  currency char(3) not null default 'USD',
  distance_km numeric not null default 0,
  transport_rate_per_km numeric not null default 0.5,
  transport_cost numeric not null default 0,
  hospital_stay_days integer not null default 3,
  daily_lodging_meal_rate numeric not null default 40,
  accommodation_cost numeric not null default 0,
  recovery_days integer not null default 14,
  daily_welfare_stipend numeric not null default 25,
  recovery_support_cost numeric not null default 0,
  medical_followup_cost numeric not null default 100,
  contingency_pct numeric not null default 10,
  total_amount numeric not null default 0,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'funded', 'settled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Recovery Stories (Home feed managed by Admin)
create table if not exists public.recovery_stories (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  patient_display_name text not null,
  organ text not null,
  country_code char(2) references public.supported_countries(code),
  story_text text not null,
  photo_urls text[] not null default '{}',
  video_url text,
  consent_confirmed boolean not null default false,
  is_published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 5. Team Members (Managed by Admin)
create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  role_title text not null,
  bio text not null,
  photo_url text,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. Partners, Collaborators & Supporters (Managed by Admin)
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (category in ('ministry', 'hospital', 'ngo', 'supporter')),
  country_code char(2) references public.supported_countries(code),
  description text,
  logo_url text,
  website_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Enable RLS
alter table public.notifications enable row level security;
alter table public.messages enable row level security;
alter table public.donor_facilitations enable row level security;
alter table public.recovery_stories enable row level security;
alter table public.team_members enable row level security;
alter table public.partners enable row level security;

-- RLS: notifications
create policy "Users can view own or role-targeted notifications"
  on public.notifications for select
  using (
    public.is_admin()
    or recipient_id = auth.uid()
    or target_role = 'all'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = notifications.target_role
    )
  );

create policy "Authenticated users can insert notifications"
  on public.notifications for insert
  with check (auth.uid() is not null);

create policy "Users can mark notifications read"
  on public.notifications for update
  using (
    public.is_admin()
    or recipient_id = auth.uid()
    or target_role = 'all'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = notifications.target_role
    )
  );

-- RLS: messages
create policy "Sender and recipient can view messages"
  on public.messages for select
  using (sender_id = auth.uid() or recipient_id = auth.uid() or public.is_admin());

create policy "Authenticated users can send messages"
  on public.messages for insert
  with check (sender_id = auth.uid());

create policy "Recipient can mark messages read"
  on public.messages for update
  using (recipient_id = auth.uid() or public.is_admin());

-- RLS: donor_facilitations
create policy "Participants, verified hospitals, and admins can view facilitations"
  on public.donor_facilitations for select
  using (
    public.is_verified_hospital()
    or public.is_admin()
    or exists (select 1 from public.donors d where d.id = donor_id and d.profile_id = auth.uid())
    or exists (select 1 from public.patients p where p.id = patient_id and p.profile_id = auth.uid())
  );

create policy "Verified hospitals and patients can create/update facilitations"
  on public.donor_facilitations for insert
  with check (
    public.is_verified_hospital()
    or public.is_admin()
    or exists (select 1 from public.patients p where p.id = patient_id and p.profile_id = auth.uid())
  );

create policy "Verified hospitals, admins, and involved patients can update facilitations"
  on public.donor_facilitations for update
  using (
    public.is_verified_hospital()
    or public.is_admin()
    or exists (select 1 from public.patients p where p.id = patient_id and p.profile_id = auth.uid())
  );

-- RLS: recovery_stories
create policy "Anyone can view published recovery stories"
  on public.recovery_stories for select
  using (is_published = true or public.is_admin());

create policy "Admins can manage recovery stories"
  on public.recovery_stories for all
  using (public.is_admin())
  with check (public.is_admin());

-- RLS: team_members
create policy "Anyone can view active team members"
  on public.team_members for select
  using (is_active = true or public.is_admin());

create policy "Admins can manage team members"
  on public.team_members for all
  using (public.is_admin())
  with check (public.is_admin());

-- RLS: partners
create policy "Anyone can view active partners"
  on public.partners for select
  using (is_active = true or public.is_admin());

create policy "Admins can manage partners"
  on public.partners for all
  using (public.is_admin())
  with check (public.is_admin());

-- Grants
grant select, insert, update on public.notifications, public.messages, public.donor_facilitations to authenticated;
grant select on public.recovery_stories, public.team_members, public.partners to anon, authenticated;
grant insert, update, delete on public.recovery_stories, public.team_members, public.partners to authenticated;

-- Public media storage bucket for story photos/videos, team photos, and partner logos
insert into storage.buckets (id, name, public)
values ('public-media', 'public-media', true)
on conflict (id) do nothing;

create policy "Public read access for public-media"
  on storage.objects for select
  using (bucket_id = 'public-media');

create policy "Admins can upload to public-media"
  on storage.objects for insert
  with check (bucket_id = 'public-media' and public.is_admin());

create policy "Admins can delete from public-media"
  on storage.objects for delete
  using (bucket_id = 'public-media' and public.is_admin());
