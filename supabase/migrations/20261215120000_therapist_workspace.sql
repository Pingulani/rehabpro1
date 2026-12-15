create table if not exists public.therapist_checkups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  session_id uuid references public.therapy_sessions(id) on delete set null,
  checked_by uuid not null,
  check_date date not null,
  chief_complaint text,
  vital_signs text,
  observations text,
  mobility_status text,
  pain_level integer check (pain_level between 0 and 10),
  assessment_summary text,
  created_at timestamptz not null default now(),
  foreign key (checked_by, organization_id)
    references public.profiles(id, organization_id)
);

create table if not exists public.therapist_diagnoses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  checkup_id uuid references public.therapist_checkups(id) on delete set null,
  diagnosed_by uuid not null,
  diagnosis_date date not null,
  diagnosis_type text not null check (diagnosis_type in ('Preliminary', 'Working', 'Confirmed')),
  diagnosis text not null,
  clinical_findings text,
  recommendations text,
  created_at timestamptz not null default now(),
  foreign key (diagnosed_by, organization_id)
    references public.profiles(id, organization_id)
);

create table if not exists public.therapist_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  diagnosis_id uuid references public.therapist_diagnoses(id) on delete set null,
  prepared_by uuid not null,
  report_date date not null,
  report_type text not null check (report_type in ('Assessment Report', 'Progress Report', 'Session Report', 'Discharge Report')),
  title text not null,
  findings text,
  treatment_summary text,
  progress_summary text,
  next_steps text,
  status text not null default 'draft' check (status in ('draft', 'final')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (prepared_by, organization_id)
    references public.profiles(id, organization_id)
);

create index if not exists therapist_checkups_org_date_idx
  on public.therapist_checkups (organization_id, check_date desc);
create index if not exists therapist_diagnoses_org_date_idx
  on public.therapist_diagnoses (organization_id, diagnosis_date desc);
create index if not exists therapist_reports_org_date_idx
  on public.therapist_reports (organization_id, report_date desc);

alter table public.therapist_checkups enable row level security;
alter table public.therapist_diagnoses enable row level security;
alter table public.therapist_reports enable row level security;

grant select, insert, update on public.therapist_checkups to authenticated;
grant select, insert, update on public.therapist_diagnoses to authenticated;
grant select, insert, update on public.therapist_reports to authenticated;

create policy "Therapists can read organization checkups"
  on public.therapist_checkups for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role in ('centre_admin', 'therapist')
    )
  );

create policy "Therapists can record checkups"
  on public.therapist_checkups for insert to authenticated
  with check (
    checked_by = (select auth.uid())
    and organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role in ('centre_admin', 'therapist')
    )
  );

create policy "Therapists can read organization diagnoses"
  on public.therapist_diagnoses for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role in ('centre_admin', 'therapist')
    )
  );

create policy "Therapists can record diagnoses"
  on public.therapist_diagnoses for insert to authenticated
  with check (
    diagnosed_by = (select auth.uid())
    and organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role in ('centre_admin', 'therapist')
    )
  );

create policy "Therapists can read organization reports"
  on public.therapist_reports for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role in ('centre_admin', 'therapist')
    )
  );

create policy "Therapists can manage reports"
  on public.therapist_reports for all to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role in ('centre_admin', 'therapist')
    )
  )
  with check (
    prepared_by = (select auth.uid())
    and organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
        and p.role in ('centre_admin', 'therapist')
    )
  );
