create unique index if not exists profiles_id_organization_idx
  on public.profiles (id, organization_id);

create unique index if not exists payroll_runs_id_organization_idx
  on public.payroll_runs (id, organization_id);

alter table public.payroll_runs
  add column if not exists paid_at timestamptz,
  add column if not exists paid_by uuid references public.profiles(id);

create table public.payroll_entries (
  id uuid primary key default gen_random_uuid(),
  payroll_run_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  staff_id uuid not null,
  base_pay numeric(12, 2) not null check (base_pay >= 0),
  allowances numeric(12, 2) not null default 0 check (allowances >= 0),
  deductions numeric(12, 2) not null default 0 check (deductions >= 0),
  net_pay numeric(12, 2) generated always as (base_pay + allowances - deductions) stored,
  created_at timestamptz not null default now(),
  check (base_pay + allowances >= deductions),
  constraint payroll_entries_run_org_fkey
    foreign key (payroll_run_id, organization_id)
    references public.payroll_runs(id, organization_id) on delete cascade,
  constraint payroll_entries_staff_org_fkey
    foreign key (staff_id, organization_id)
    references public.profiles(id, organization_id),
  unique (payroll_run_id, staff_id)
);

create index payroll_entries_org_staff_idx
  on public.payroll_entries (organization_id, staff_id, created_at desc);

alter table public.payroll_runs enable row level security;
alter table public.payroll_entries enable row level security;

grant select on public.payroll_runs, public.payroll_entries to authenticated;
revoke insert, update, delete on public.payroll_runs, public.payroll_entries
  from public, anon, authenticated;

create or replace function public.can_read_payroll_run(
  p_payroll_run_id uuid,
  p_organization_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer_id uuid := auth.uid();
  viewer_organization_id uuid;
  viewer_role text;
begin
  if viewer_id is null then
    return false;
  end if;

  select p.organization_id, p.role
    into viewer_organization_id, viewer_role
    from public.profiles p
   where p.id = viewer_id
     and p.status = 'active';

  if viewer_organization_id is distinct from p_organization_id then
    return false;
  end if;

  if viewer_role = 'centre_admin' then
    return true;
  end if;

  return exists (
    select 1
      from public.payroll_entries e
      join public.payroll_runs r
        on r.id = e.payroll_run_id
       and r.organization_id = e.organization_id
     where e.payroll_run_id = p_payroll_run_id
       and e.organization_id = p_organization_id
       and e.staff_id = viewer_id
       and (
         r.finalized_at is not null
         or r.status in ('finalized', 'approved', 'paid')
       )
  );
end;
$$;

revoke all on function public.can_read_payroll_run(uuid, uuid)
  from public, anon;
grant execute on function public.can_read_payroll_run(uuid, uuid)
  to authenticated;

drop policy if exists "Payroll runs are visible to admins and their staff"
  on public.payroll_runs;
drop policy if exists "Authorized users can read payroll runs"
  on public.payroll_runs;
create policy "Authorized users can read payroll runs"
  on public.payroll_runs for select to authenticated
  using (public.can_read_payroll_run(id, organization_id));

create policy "Payroll runs are visible to admins and their staff"
  on public.payroll_runs as restrictive
  for select to authenticated
  using (public.can_read_payroll_run(id, organization_id));

drop policy if exists "Payroll entries are visible to admins and their staff"
  on public.payroll_entries;
create policy "Payroll entries are visible to admins and their staff"
  on public.payroll_entries for select to authenticated
  using (
    organization_id = (
      select p.organization_id
        from public.profiles p
       where p.id = (select auth.uid())
         and p.status = 'active'
    )
    and (
      exists (
        select 1
          from public.profiles p
         where p.id = (select auth.uid())
           and p.organization_id = payroll_entries.organization_id
           and p.status = 'active'
           and p.role = 'centre_admin'
      )
      or (
        staff_id = (select auth.uid())
        and exists (
          select 1
            from public.payroll_runs r
           where r.id = payroll_entries.payroll_run_id
             and r.organization_id = payroll_entries.organization_id
             and (
               r.finalized_at is not null
               or r.status in ('finalized', 'approved', 'paid')
             )
        )
      )
    )
  );

create or replace function public.save_monthly_payroll_draft(
  p_period_start date,
  p_period_end date,
  p_staff_ids uuid[],
  p_base_pays numeric[],
  p_allowances numeric[],
  p_deductions numeric[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin_id uuid := auth.uid();
  admin_organization_id uuid;
  v_payroll_run_id uuid;
  payroll_status text;
  finalized_at timestamptz;
  paid_at timestamptz;
  valid_staff_count integer;
  supplied_staff_count integer;
  duplicate_run_count integer;
  existing_entry_count integer;
  existing_gross numeric;
  existing_deductions numeric;
  existing_net numeric;
  gross_total numeric(12, 2);
  deductions_total numeric(12, 2);
  net_total numeric(12, 2);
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

  if p_period_start is null
     or p_period_start <> date_trunc('month', p_period_start)::date
     or p_period_end is distinct from
       (date_trunc('month', p_period_start) + interval '1 month - 1 day')::date
     or p_staff_ids is null
     or cardinality(p_staff_ids) = 0
     or cardinality(p_staff_ids) <> cardinality(p_base_pays)
     or cardinality(p_staff_ids) <> cardinality(p_allowances)
     or cardinality(p_staff_ids) <> cardinality(p_deductions) then
    raise exception 'Invalid payroll period or staff entries';
  end if;

  if exists (
    select 1
      from unnest(p_staff_ids, p_base_pays, p_allowances, p_deductions)
        as entry(staff_id, base_pay, allowance, deduction)
     where entry.staff_id is null
        or entry.base_pay is null
        or entry.allowance is null
        or entry.deduction is null
        or entry.base_pay < 0
        or entry.allowance < 0
        or entry.deduction < 0
        or entry.base_pay + entry.allowance < entry.deduction
  ) then
    raise exception 'Pay amounts must be non-negative and deductions cannot exceed gross pay';
  end if;

  select count(*), count(distinct supplied.staff_id)
    into supplied_staff_count, valid_staff_count
    from unnest(p_staff_ids) as supplied(staff_id);

  if supplied_staff_count <> valid_staff_count then
    raise exception 'A staff member can only appear once in a payroll run';
  end if;

  select count(*)
    into valid_staff_count
    from public.profiles p
   where p.id = any(p_staff_ids)
     and p.organization_id = admin_organization_id
     and p.status = 'active';

  if valid_staff_count <> cardinality(p_staff_ids) then
    raise exception 'Choose only active staff from your centre';
  end if;

  perform pg_advisory_xact_lock(
    hashtext(admin_organization_id::text),
    hashtext(p_period_start::text)
  );

  select count(*)
    into duplicate_run_count
    from public.payroll_runs r
   where r.organization_id = admin_organization_id
     and r.period_start = p_period_start;

  if duplicate_run_count > 1 then
    raise exception 'More than one payroll run exists for this period; ask an administrator to resolve the duplicate';
  end if;

  select
    r.id,
    r.status,
    r.finalized_at,
    r.paid_at,
    r.total_gross,
    r.total_deductions,
    r.total_net
    into v_payroll_run_id,
         payroll_status,
         finalized_at,
         paid_at,
         existing_gross,
         existing_deductions,
         existing_net
    from public.payroll_runs r
   where r.organization_id = admin_organization_id
     and r.period_start = p_period_start
   for update;

  if v_payroll_run_id is not null
     and (
       finalized_at is not null
       or paid_at is not null
       or payroll_status <> 'draft'
     ) then
    raise exception 'Only draft payroll runs can be changed';
  end if;

  if v_payroll_run_id is not null then
    select count(*)
      into existing_entry_count
      from public.payroll_entries e
     where e.payroll_run_id = v_payroll_run_id
       and e.organization_id = admin_organization_id;

    if existing_entry_count = 0
       and (
         coalesce(existing_gross, 0) <> 0
         or coalesce(existing_deductions, 0) <> 0
         or coalesce(existing_net, 0) <> 0
       ) then
      raise exception 'This older payroll run has aggregate totals only and cannot be overwritten';
    end if;
  end if;

  select
    coalesce(sum(entry.base_pay + entry.allowance), 0),
    coalesce(sum(entry.deduction), 0),
    coalesce(sum(entry.base_pay + entry.allowance - entry.deduction), 0)
    into gross_total, deductions_total, net_total
    from unnest(p_base_pays, p_allowances, p_deductions)
      as entry(base_pay, allowance, deduction);

  if v_payroll_run_id is null then
    insert into public.payroll_runs (
      organization_id,
      pay_period,
      period_start,
      period_end,
      total_gross,
      total_deductions,
      total_net,
      created_by
    )
    values (
      admin_organization_id,
      to_char(p_period_start, 'FMMonth YYYY'),
      p_period_start,
      p_period_end,
      gross_total,
      deductions_total,
      net_total,
      admin_id
    )
    returning id into v_payroll_run_id;
  else
    update public.payroll_runs
       set pay_period = to_char(p_period_start, 'FMMonth YYYY'),
           period_end = p_period_end,
           total_gross = gross_total,
           total_deductions = deductions_total,
           total_net = net_total
     where id = v_payroll_run_id
       and organization_id = admin_organization_id;
  end if;

  delete from public.payroll_entries e
   where e.payroll_run_id = v_payroll_run_id
     and e.organization_id = admin_organization_id;

  insert into public.payroll_entries (
    payroll_run_id,
    organization_id,
    staff_id,
    base_pay,
    allowances,
    deductions
  )
  select
    v_payroll_run_id,
    admin_organization_id,
    entry.staff_id,
    entry.base_pay,
    entry.allowance,
    entry.deduction
    from unnest(p_staff_ids, p_base_pays, p_allowances, p_deductions)
      as entry(staff_id, base_pay, allowance, deduction);

  return v_payroll_run_id;
end;
$$;

create or replace function public.transition_monthly_payroll(
  p_payroll_run_id uuid,
  p_target_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin_id uuid := auth.uid();
  admin_organization_id uuid;
  payroll_status text;
  run_finalized_at timestamptz;
  run_paid_at timestamptz;
  entry_count integer;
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

  if p_target_status not in ('approved', 'paid') then
    raise exception 'Invalid payroll status transition';
  end if;

  select r.status, r.finalized_at, r.paid_at
    into payroll_status, run_finalized_at, run_paid_at
    from public.payroll_runs r
   where r.id = p_payroll_run_id
     and r.organization_id = admin_organization_id
   for update;

  if not found then
    raise exception 'Payroll run not found';
  end if;

  if p_target_status = 'approved'
     and payroll_status = 'draft'
     and run_finalized_at is null
     and run_paid_at is null then
    select count(*)
      into entry_count
      from public.payroll_entries e
     where e.payroll_run_id = p_payroll_run_id
       and e.organization_id = admin_organization_id;

    if entry_count = 0 then
      raise exception 'Add payroll entries before approval';
    end if;

    update public.payroll_runs
       set finalized_at = now()
     where id = p_payroll_run_id
       and organization_id = admin_organization_id;
  elsif p_target_status = 'paid'
     and (
       run_finalized_at is not null
       or payroll_status in ('finalized', 'approved')
     )
     and run_paid_at is null then
    update public.payroll_runs
       set paid_at = now(),
           paid_by = admin_id
     where id = p_payroll_run_id
       and organization_id = admin_organization_id;
  else
    raise exception 'Payroll run cannot transition to %', p_target_status;
  end if;
end;
$$;

revoke all on function public.save_monthly_payroll_draft(
  date, date, uuid[], numeric[], numeric[], numeric[]
) from public, anon;
grant execute on function public.save_monthly_payroll_draft(
  date, date, uuid[], numeric[], numeric[], numeric[]
) to authenticated;

revoke all on function public.transition_monthly_payroll(uuid, text)
  from public, anon;
grant execute on function public.transition_monthly_payroll(uuid, text)
  to authenticated;
