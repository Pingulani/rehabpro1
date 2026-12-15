alter table public.profiles
  add column if not exists annual_leave_allowance numeric(5, 2) not null default 21
    check (annual_leave_allowance >= 0),
  add column if not exists sick_leave_allowance numeric(5, 2) not null default 14
    check (sick_leave_allowance >= 0);

create unique index profiles_id_organization_idx
  on public.profiles (id, organization_id);

create unique index iep_goals_id_organization_idx
  on public.iep_goals (id, organization_id);

create table public.iep_goal_progress_updates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  goal_id uuid not null,
  recorded_by uuid not null,
  progress_percent integer not null check (progress_percent between 0 and 100),
  status text not null check (status in ('not_started', 'in_progress', 'achieved', 'revised')),
  note text,
  created_at timestamptz not null default now(),
  foreign key (goal_id, organization_id)
    references public.iep_goals(id, organization_id) on delete cascade,
  foreign key (recorded_by, organization_id)
    references public.profiles(id, organization_id)
);

create index iep_goal_progress_updates_goal_created_idx
  on public.iep_goal_progress_updates (goal_id, created_at desc);

create or replace function public.record_iep_goal_progress(
  p_goal_id uuid,
  p_organization_id uuid,
  p_progress_percent integer,
  p_status text,
  p_note text
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  goal_iep_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
      from public.profiles p
     where p.id = auth.uid()
       and p.organization_id = p_organization_id
       and p.status = 'active'
       and p.role in ('centre_admin', 'therapist')
  ) then
    raise exception 'Clinical role required';
  end if;

  if p_progress_percent < 0 or p_progress_percent > 100 then
    raise exception 'Progress must be between 0 and 100';
  end if;

  if length(p_note) > 2000 then
    raise exception 'Progress note is too long';
  end if;

  if p_status not in ('not_started', 'in_progress', 'achieved', 'revised') then
    raise exception 'Invalid goal status';
  end if;

  select g.iep_id
    into goal_iep_id
    from public.iep_goals g
   where g.id = p_goal_id
     and g.organization_id = p_organization_id
   for update;

  if goal_iep_id is null then
    raise exception 'Goal not found';
  end if;

  update public.iep_goals
     set progress_percent = p_progress_percent,
         status = p_status,
         latest_progress_note = p_note,
         updated_at = now()
   where id = p_goal_id;

  insert into public.iep_goal_progress_updates (
    organization_id,
    goal_id,
    recorded_by,
    progress_percent,
    status,
    note
  )
  values (
    p_organization_id,
    p_goal_id,
    auth.uid(),
    p_progress_percent,
    p_status,
    p_note
  );
end;
$$;

grant execute on function public.record_iep_goal_progress(uuid, uuid, integer, text, text)
  to authenticated;

create table public.employee_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  staff_id uuid not null,
  address text,
  emergency_contact_name text,
  emergency_contact_phone text,
  contract_end_date date,
  manager_id uuid,
  qualifications text,
  professional_development_notes text,
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_id),
  foreign key (staff_id, organization_id)
    references public.profiles(id, organization_id) on delete cascade,
  foreign key (manager_id, organization_id)
    references public.profiles(id, organization_id)
);

create table public.requisitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  requested_by uuid not null,
  title text not null,
  request_type text not null,
  purpose text not null,
  quantity numeric(10, 2) not null default 1 check (quantity > 0),
  estimated_cost numeric(12, 2) not null default 0 check (estimated_cost >= 0),
  currency_code text not null default 'MWK',
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'fulfilled')),
  reviewer_note text,
  supplier_name text,
  actual_cost numeric(12, 2) check (actual_cost >= 0),
  reviewed_by uuid,
  reviewed_at timestamptz,
  fulfilled_by uuid,
  fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (requested_by, organization_id)
    references public.profiles(id, organization_id),
  foreign key (reviewed_by, organization_id)
    references public.profiles(id, organization_id),
  foreign key (fulfilled_by, organization_id)
    references public.profiles(id, organization_id)
);

create index requisitions_org_created_idx
  on public.requisitions (organization_id, created_at desc);

create table public.centre_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  event_type text not null,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  venue text,
  coordinator_id uuid not null,
  budget_amount numeric(12, 2) not null default 0 check (budget_amount >= 0),
  actual_amount numeric(12, 2) check (actual_amount >= 0),
  currency_code text not null default 'MWK',
  attendance_count integer check (attendance_count >= 0),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'completed', 'cancelled')),
  outcome_notes text,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (id, organization_id),
  foreign key (coordinator_id, organization_id)
    references public.profiles(id, organization_id),
  foreign key (created_by, organization_id)
    references public.profiles(id, organization_id)
);

create index centre_events_org_starts_idx
  on public.centre_events (organization_id, starts_at);

create table public.centre_event_participants (
  event_id uuid not null,
  staff_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  primary key (event_id, staff_id),
  foreign key (event_id, organization_id)
    references public.centre_events(id, organization_id) on delete cascade,
  foreign key (staff_id, organization_id)
    references public.profiles(id, organization_id) on delete cascade
);

create or replace function public.create_centre_event(
  p_title text,
  p_event_type text,
  p_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_venue text,
  p_coordinator_id uuid,
  p_budget_amount numeric,
  p_currency_code text,
  p_participant_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  admin_organization_id uuid;
  created_event_id uuid;
  selected_participant_ids uuid[];
  valid_participant_count integer;
begin
  select p.organization_id
    into admin_organization_id
    from public.profiles p
   where p.id = auth.uid()
     and p.role = 'centre_admin'
     and p.status = 'active';

  if admin_organization_id is null then
    raise exception 'Active Centre Admin access required';
  end if;

  if p_title is null or length(trim(p_title)) = 0 or length(p_title) > 160
     or p_event_type is null
     or p_event_type not in (
       'Meeting', 'Workshop', 'Training', 'Rehabilitation Activity', 'Outreach', 'Other'
     )
     or p_starts_at is null
     or p_ends_at is null
     or p_ends_at <= p_starts_at
     or p_budget_amount is null
     or p_budget_amount < 0
     or p_currency_code is null
     or p_currency_code not in ('MWK', 'USD') then
    raise exception 'Invalid event details';
  end if;
  if length(p_description) > 3000 or length(p_venue) > 200 then
    raise exception 'Event description or venue is too long';
  end if;

  perform pg_advisory_xact_lock(hashtext(admin_organization_id::text), 0);

  selected_participant_ids := array(
    select distinct participant_id
      from unnest(
        coalesce(p_participant_ids, '{}'::uuid[]) || p_coordinator_id
      ) as supplied(participant_id)
  );

  select count(*)
    into valid_participant_count
    from public.profiles p
   where p.organization_id = admin_organization_id
     and p.status = 'active'
     and p.id = any(selected_participant_ids);

  if p_coordinator_id is null
     or valid_participant_count <> cardinality(selected_participant_ids) then
    raise exception 'Choose only active staff from your centre';
  end if;

  if exists (
    select 1
      from public.centre_events e
     where e.organization_id = admin_organization_id
       and e.status = 'scheduled'
       and e.starts_at < p_ends_at
       and e.ends_at > p_starts_at
  ) then
    raise exception 'The event time conflicts with another scheduled event';
  end if;

  insert into public.centre_events (
    organization_id,
    title,
    event_type,
    description,
    starts_at,
    ends_at,
    venue,
    coordinator_id,
    budget_amount,
    currency_code,
    status,
    created_by
  )
  values (
    admin_organization_id,
    trim(p_title),
    p_event_type,
    p_description,
    p_starts_at,
    p_ends_at,
    p_venue,
    p_coordinator_id,
    p_budget_amount,
    p_currency_code,
    'scheduled',
    auth.uid()
  )
  returning id into created_event_id;

  insert into public.centre_event_participants (
    event_id,
    staff_id,
    organization_id
  )
  select created_event_id, participant_id, admin_organization_id
    from unnest(selected_participant_ids) as selected(participant_id);

  return created_event_id;
end;
$$;

grant execute on function public.create_centre_event(
  text, text, text, timestamptz, timestamptz, text, uuid, numeric, text, uuid[]
) to authenticated;

alter table public.iep_goal_progress_updates enable row level security;
alter table public.employee_records enable row level security;
alter table public.requisitions enable row level security;
alter table public.centre_events enable row level security;
alter table public.centre_event_participants enable row level security;

grant select, insert on public.iep_goal_progress_updates to authenticated;
grant select, insert, update on public.employee_records to authenticated;
grant select, insert, update on public.requisitions to authenticated;
grant select, insert, update on public.centre_events to authenticated;
grant select, insert, delete on public.centre_event_participants to authenticated;

create or replace function public.review_leave_request(
  p_request_id uuid,
  p_decision text,
  p_reviewer_note text
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  admin_organization_id uuid;
  request_staff_id uuid;
  request_leave_type text;
  request_start_date date;
  request_days numeric;
  leave_allowance numeric;
  already_used numeric;
begin
  select p.organization_id
    into admin_organization_id
    from public.profiles p
   where p.id = auth.uid()
     and p.role = 'centre_admin'
     and p.status = 'active';

  if admin_organization_id is null then
    raise exception 'Active Centre Admin access required';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Invalid leave decision';
  end if;

  if length(p_reviewer_note) > 1000 then
    raise exception 'Reviewer note is too long';
  end if;

  select r.staff_id, r.leave_type, r.start_date, r.days_count
    into request_staff_id, request_leave_type, request_start_date, request_days
    from public.leave_requests r
   where r.id = p_request_id
     and r.organization_id = admin_organization_id
     and r.status = 'pending'
   for update;

  if request_staff_id is null then
    raise exception 'Pending leave request not found';
  end if;

  if p_decision = 'approved'
     and request_leave_type in ('Annual Leave', 'Sick Leave') then
    if request_leave_type = 'Annual Leave' then
      select coalesce(p.annual_leave_allowance, 21)
        into leave_allowance
        from public.profiles p
       where p.id = request_staff_id
         and p.organization_id = admin_organization_id
       for update;
    else
      select coalesce(p.sick_leave_allowance, 14)
        into leave_allowance
        from public.profiles p
       where p.id = request_staff_id
         and p.organization_id = admin_organization_id
       for update;
    end if;

    if leave_allowance is null then
      raise exception 'Staff profile not found';
    end if;

    select coalesce(sum(r.days_count), 0)
      into already_used
      from public.leave_requests r
     where r.organization_id = admin_organization_id
       and r.staff_id = request_staff_id
       and r.leave_type = request_leave_type
       and r.status = 'approved'
       and r.start_date >= date_trunc('year', request_start_date)::date
       and r.start_date < (date_trunc('year', request_start_date) + interval '1 year')::date;

    if already_used + request_days > leave_allowance then
      raise exception 'Approving this request exceeds the leave entitlement for %',
        extract(year from request_start_date)::integer;
    end if;
  end if;

  update public.leave_requests
     set status = p_decision,
         reviewed_by = auth.uid(),
         reviewer_note = p_reviewer_note,
         reviewed_at = now()
   where id = p_request_id
     and organization_id = admin_organization_id
     and status = 'pending';

  if not found then
    raise exception 'Leave request was already reviewed';
  end if;
end;
$$;

grant execute on function public.review_leave_request(uuid, text, text)
  to authenticated;

create policy "Members can read organization goal progress history"
  on public.iep_goal_progress_updates for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role in ('centre_admin', 'therapist')
    )
  );

create policy "Active members can record goal progress"
  on public.iep_goal_progress_updates for insert to authenticated
  with check (
    recorded_by = (select auth.uid())
    and organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role in ('centre_admin', 'therapist')
    )
  );

create policy "Staff and admins can read employee records"
  on public.employee_records for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
    and (
      staff_id = (select auth.uid())
      or exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid())
          and p.organization_id = employee_records.organization_id
          and p.role = 'centre_admin'
          and p.status = 'active'
      )
    )
  );

create policy "Admins can manage employee records"
  on public.employee_records for all to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.organization_id = employee_records.organization_id
        and p.role = 'centre_admin'
        and p.status = 'active'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.organization_id = employee_records.organization_id
        and p.role = 'centre_admin'
        and p.status = 'active'
    )
  );

create policy "Members can read organization requisitions"
  on public.requisitions for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
    and (
      requested_by = (select auth.uid())
      or exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid())
          and p.organization_id = requisitions.organization_id
          and p.role = 'centre_admin'
          and p.status = 'active'
      )
    )
  );

create policy "Members can submit requisitions"
  on public.requisitions for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "Admins can review requisitions"
  on public.requisitions for update to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.organization_id = requisitions.organization_id
        and p.role = 'centre_admin'
        and p.status = 'active'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.organization_id = requisitions.organization_id
        and p.role = 'centre_admin'
        and p.status = 'active'
    )
  );

create policy "Members can read organization events"
  on public.centre_events for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "Admins can manage organization events"
  on public.centre_events for all to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.organization_id = centre_events.organization_id
        and p.role = 'centre_admin'
        and p.status = 'active'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.organization_id = centre_events.organization_id
        and p.role = 'centre_admin'
        and p.status = 'active'
    )
  );

create policy "Members can read event participants"
  on public.centre_event_participants for select to authenticated
  using (
    organization_id = (
      select p.organization_id from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "Admins can manage event participants"
  on public.centre_event_participants for all to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.organization_id = centre_event_participants.organization_id
        and p.role = 'centre_admin'
        and p.status = 'active'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.organization_id = centre_event_participants.organization_id
        and p.role = 'centre_admin'
        and p.status = 'active'
    )
  );
