alter table public.requisitions
  add column if not exists actual_cost numeric(12, 2)
    check (actual_cost >= 0),
  add column if not exists supplier_name text,
  add column if not exists fulfilled_by uuid references public.profiles(id),
  add column if not exists fulfilled_at timestamptz;

alter table public.centre_events
  add column if not exists attendance_count integer
    check (attendance_count >= 0),
  add column if not exists outcome_notes text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.requisitions enable row level security;
alter table public.centre_events enable row level security;

drop policy if exists "Requisitions are restricted to active centre members"
  on public.requisitions;
create policy "Requisitions are restricted to active centre members"
  on public.requisitions as restrictive
  for select to authenticated
  using (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = requisitions.organization_id
         and p.status = 'active'
    )
  );

drop policy if exists "Only active staff can submit their own requisitions"
  on public.requisitions;
create policy "Only active staff can submit their own requisitions"
  on public.requisitions as restrictive
  for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = requisitions.organization_id
         and p.status = 'active'
    )
  );

drop policy if exists "Only centre admins can update requisitions"
  on public.requisitions;
create policy "Only centre admins can update requisitions"
  on public.requisitions as restrictive
  for update to authenticated
  using (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = requisitions.organization_id
         and p.role = 'centre_admin'
         and p.status = 'active'
    )
  )
  with check (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = requisitions.organization_id
         and p.role = 'centre_admin'
         and p.status = 'active'
    )
  );

drop policy if exists "Only centre admins can delete requisitions"
  on public.requisitions;
create policy "Only centre admins can delete requisitions"
  on public.requisitions as restrictive
  for delete to authenticated
  using (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = requisitions.organization_id
         and p.role = 'centre_admin'
         and p.status = 'active'
    )
  );

drop policy if exists "Events are restricted to active centre members"
  on public.centre_events;
create policy "Events are restricted to active centre members"
  on public.centre_events as restrictive
  for select to authenticated
  using (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = centre_events.organization_id
         and p.status = 'active'
    )
  );

drop policy if exists "Only centre admins can create events"
  on public.centre_events;
create policy "Only centre admins can create events"
  on public.centre_events as restrictive
  for insert to authenticated
  with check (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = centre_events.organization_id
         and p.role = 'centre_admin'
         and p.status = 'active'
    )
  );

drop policy if exists "Only centre admins can update events"
  on public.centre_events;
create policy "Only centre admins can update events"
  on public.centre_events as restrictive
  for update to authenticated
  using (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = centre_events.organization_id
         and p.role = 'centre_admin'
         and p.status = 'active'
    )
  )
  with check (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = centre_events.organization_id
         and p.role = 'centre_admin'
         and p.status = 'active'
    )
  );

drop policy if exists "Only centre admins can delete events"
  on public.centre_events;
create policy "Only centre admins can delete events"
  on public.centre_events as restrictive
  for delete to authenticated
  using (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = centre_events.organization_id
         and p.role = 'centre_admin'
         and p.status = 'active'
    )
  );

create unique index if not exists centre_events_id_organization_idx
  on public.centre_events (id, organization_id);

create table public.centre_event_participants (
  event_id uuid not null,
  staff_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  primary key (event_id, staff_id),
  constraint centre_event_participants_event_org_fkey
    foreign key (event_id, organization_id)
    references public.centre_events(id, organization_id) on delete cascade,
  constraint centre_event_participants_staff_org_fkey
    foreign key (staff_id, organization_id)
    references public.profiles(id, organization_id) on delete cascade
);

create index centre_event_participants_org_staff_idx
  on public.centre_event_participants (organization_id, staff_id);

alter table public.centre_event_participants enable row level security;
grant select on public.centre_event_participants to authenticated;

drop policy if exists "Active members can read centre event participants"
  on public.centre_event_participants;
create policy "Active members can read centre event participants"
  on public.centre_event_participants for select to authenticated
  using (
    organization_id = (
      select p.organization_id
        from public.profiles p
       where p.id = (select auth.uid())
         and p.status = 'active'
    )
  );

drop policy if exists "Centre admins can manage centre event participants"
  on public.centre_event_participants;
create policy "Centre admins can manage centre event participants"
  on public.centre_event_participants for all to authenticated
  using (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = centre_event_participants.organization_id
         and p.role = 'centre_admin'
         and p.status = 'active'
    )
  )
  with check (
    exists (
      select 1
        from public.profiles p
       where p.id = (select auth.uid())
         and p.organization_id = centre_event_participants.organization_id
         and p.role = 'centre_admin'
         and p.status = 'active'
    )
  );

create or replace function public.create_legacy_centre_event(
  p_title text,
  p_event_type text,
  p_event_date date,
  p_start_time time without time zone,
  p_location text,
  p_lead_staff_id uuid,
  p_budget_category text,
  p_estimated_budget numeric,
  p_participant_ids uuid[],
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin_id uuid := auth.uid();
  admin_organization_id uuid;
  created_event_id uuid;
  selected_participant_ids uuid[];
  valid_participant_count integer;
begin
  select p.organization_id
    into admin_organization_id
    from public.profiles p
   where p.id = admin_id
     and p.role = 'centre_admin'
     and p.status = 'active';

  if admin_organization_id is null then
    raise exception 'Active Centre Admin access required';
  end if;

  if p_title is null
     or length(trim(p_title)) = 0
     or length(p_title) > 160
     or p_event_type is null
     or p_event_type not in (
       'Meeting', 'Workshop', 'Training', 'Rehabilitation Activity', 'Outreach', 'Other'
     )
     or p_event_date is null
     or p_start_time is null
     or p_location is not null and length(p_location) > 200
     or p_budget_category is null
     or length(p_budget_category) > 120
     or p_estimated_budget is null
     or p_estimated_budget < 0
     or p_estimated_budget > 1000000000
     or p_description is not null and length(p_description) > 3000 then
    raise exception 'Invalid event details';
  end if;

  selected_participant_ids := array(
    select distinct participant_id
      from unnest(
        coalesce(p_participant_ids, '{}'::uuid[]) || p_lead_staff_id
      ) as supplied(participant_id)
  );

  select count(*)
    into valid_participant_count
    from public.profiles p
   where p.organization_id = admin_organization_id
     and p.status = 'active'
     and p.id = any(selected_participant_ids);

  if p_lead_staff_id is null
     or valid_participant_count <> cardinality(selected_participant_ids) then
    raise exception 'Choose only active staff from your centre';
  end if;

  insert into public.centre_events (
    organization_id,
    title,
    event_type,
    event_date,
    start_time,
    location,
    lead_staff_id,
    budget_category,
    estimated_budget,
    description,
    created_by
  )
  values (
    admin_organization_id,
    trim(p_title),
    trim(p_event_type),
    p_event_date,
    p_start_time,
    nullif(trim(p_location), ''),
    p_lead_staff_id,
    trim(p_budget_category),
    p_estimated_budget,
    nullif(trim(p_description), ''),
    admin_id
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

revoke all on function public.create_legacy_centre_event(
  text, text, date, time without time zone, text, uuid, text, numeric, uuid[], text
) from public, anon;
grant execute on function public.create_legacy_centre_event(
  text, text, date, time without time zone, text, uuid, text, numeric, uuid[], text
) to authenticated;
