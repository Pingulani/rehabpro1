create unique index if not exists profiles_id_organization_idx
  on public.profiles (id, organization_id);

create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  currency_code text not null default 'MWK' check (currency_code = 'MWK'),
  status text not null default 'draft'
    check (status in ('draft', 'approved', 'paid')),
  created_by uuid not null references public.profiles(id),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  paid_by uuid references public.profiles(id),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_start = date_trunc('month', period_start)::date),
  check (
    period_end =
    (date_trunc('month', period_start) + interval '1 month - 1 day')::date
  ),
  unique (organization_id, period_start),
  unique (id, organization_id)
);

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

create index payroll_runs_org_period_idx
  on public.payroll_runs (organization_id, period_start desc);

create index payroll_entries_org_staff_idx
  on public.payroll_entries (organization_id, staff_id, created_at desc);

alter table public.payroll_runs enable row level security;
alter table public.payroll_entries enable row level security;

grant select on public.payroll_runs, public.payroll_entries to authenticated;

create policy "Admins and employees can read relevant payroll runs"
  on public.payroll_runs for select to authenticated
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
           and p.organization_id = payroll_runs.organization_id
           and p.status = 'active'
           and p.role = 'centre_admin'
      )
      or payroll_runs.status in ('approved', 'paid')
    )
  );

create policy "Admins and employees can read relevant payroll entries"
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
             and r.status in ('approved', 'paid')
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
  payroll_run_id uuid;
  payroll_status text;
  valid_staff_count integer;
  supplied_staff_count integer;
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

  select r.id, r.status
    into payroll_run_id, payroll_status
    from public.payroll_runs r
   where r.organization_id = admin_organization_id
     and r.period_start = p_period_start
   for update;

  if payroll_run_id is not null and payroll_status <> 'draft' then
    raise exception 'Only draft payroll runs can be changed';
  end if;

  if payroll_run_id is null then
    insert into public.payroll_runs (
      organization_id,
      period_start,
      period_end,
      created_by
    )
    values (
      admin_organization_id,
      p_period_start,
      p_period_end,
      admin_id
    )
    returning id into payroll_run_id;
  else
    update public.payroll_runs
       set period_end = p_period_end,
           updated_at = now()
     where id = payroll_run_id;
  end if;

  delete from public.payroll_entries e
   where e.payroll_run_id = payroll_run_id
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
    payroll_run_id,
    admin_organization_id,
    entry.staff_id,
    entry.base_pay,
    entry.allowance,
    entry.deduction
    from unnest(p_staff_ids, p_base_pays, p_allowances, p_deductions)
      as entry(staff_id, base_pay, allowance, deduction);

  return payroll_run_id;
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
  current_status text;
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

  select r.status
    into current_status
    from public.payroll_runs r
   where r.id = p_payroll_run_id
     and r.organization_id = admin_organization_id
   for update;

  if current_status is null then
    raise exception 'Payroll run not found';
  end if;

  if p_target_status = 'approved' and current_status = 'draft' then
    select count(*)
      into entry_count
      from public.payroll_entries e
     where e.payroll_run_id = p_payroll_run_id
       and e.organization_id = admin_organization_id;

    if entry_count = 0 then
      raise exception 'Add payroll entries before approval';
    end if;

    update public.payroll_runs
       set status = 'approved',
           approved_by = admin_id,
           approved_at = now(),
           updated_at = now()
     where id = p_payroll_run_id;
  elsif p_target_status = 'paid' and current_status = 'approved' then
    update public.payroll_runs
       set status = 'paid',
           paid_by = admin_id,
           paid_at = now(),
           updated_at = now()
     where id = p_payroll_run_id;
  else
    raise exception 'Payroll run cannot transition from % to %',
      current_status, p_target_status;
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
