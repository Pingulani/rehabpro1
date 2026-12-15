do $$
declare
  role_type_schema text;
  role_type_name text;
  role_type_kind "char";
  constraint_row record;
begin
  select type_schema.nspname, role_type.typname, role_type.typtype
    into role_type_schema, role_type_name, role_type_kind
    from pg_attribute column_info
    join pg_class table_info on table_info.oid = column_info.attrelid
    join pg_namespace table_schema on table_schema.oid = table_info.relnamespace
    join pg_type role_type on role_type.oid = column_info.atttypid
    join pg_namespace type_schema on type_schema.oid = role_type.typnamespace
   where table_schema.nspname = 'public'
     and table_info.relname = 'profiles'
     and column_info.attname = 'role'
     and column_info.attnum > 0
     and not column_info.attisdropped;

  if role_type_name is null then
    raise exception 'Expected public.profiles.role to exist';
  end if;

  if role_type_kind = 'e' then
    execute format(
      'alter type %I.%I add value if not exists %L',
      role_type_schema,
      role_type_name,
      'receptionist'
    );
  else
    for constraint_row in
      select constraint_info.conname
        from pg_constraint constraint_info
       where constraint_info.conrelid = 'public.profiles'::regclass
         and constraint_info.contype = 'c'
         and pg_get_constraintdef(constraint_info.oid) ilike '%role%'
    loop
      execute format(
        'alter table public.profiles drop constraint %I',
        constraint_row.conname
      );
    end loop;

    alter table public.profiles
      add constraint profiles_role_check
      check (role in ('centre_admin', 'finance', 'hr', 'receptionist', 'therapist', 'staff'));
  end if;
end;
$$;

create table if not exists public.reception_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  client_id uuid not null,
  session_id uuid,
  recorded_by uuid not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency_code text not null default 'MWK',
  payment_method text not null check (payment_method in ('Cash', 'Mobile Money', 'Bank Transfer', 'Card', 'Insurance')),
  payment_reference text,
  received_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now(),
  foreign key (client_id)
    references public.clients(id) on delete restrict,
  foreign key (recorded_by, organization_id)
    references public.profiles(id, organization_id),
  foreign key (session_id)
    references public.therapy_sessions(id) on delete set null
);

create index if not exists reception_payments_org_received_idx
  on public.reception_payments (organization_id, received_at desc);

create table if not exists public.reception_reminders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  client_id uuid not null,
  session_id uuid,
  created_by uuid not null,
  recipient_type text not null check (recipient_type in ('patient', 'doctor')),
  channel text not null check (channel in ('SMS', 'Email', 'Phone')),
  reminder_text text not null,
  scheduled_for timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'sent', 'cancelled')),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (client_id)
    references public.clients(id) on delete cascade,
  foreign key (session_id)
    references public.therapy_sessions(id) on delete set null,
  foreign key (created_by, organization_id)
    references public.profiles(id, organization_id)
);

create index if not exists reception_reminders_org_schedule_idx
  on public.reception_reminders (organization_id, scheduled_for);

alter table public.reception_payments enable row level security;
alter table public.reception_reminders enable row level security;

grant select, insert on public.reception_payments to authenticated;
grant select, insert, update on public.reception_reminders to authenticated;

create policy "Reception and admins can read payments"
  on public.reception_payments for select to authenticated
  using (
    organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role in ('centre_admin', 'receptionist')
    )
  );

create policy "Reception and admins can record payments"
  on public.reception_payments for insert to authenticated
  with check (
    recorded_by = (select auth.uid())
    and organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role in ('centre_admin', 'receptionist')
    )
  );

create policy "Reception and admins can read reminders"
  on public.reception_reminders for select to authenticated
  using (
    organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role in ('centre_admin', 'receptionist')
    )
  );

create policy "Reception and admins can manage reminders"
  on public.reception_reminders for all to authenticated
  using (
    organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role in ('centre_admin', 'receptionist')
    )
  )
  with check (
    created_by = (select auth.uid())
    and organization_id = (
      select p.organization_id
      from public.profiles p
      where p.id = (select auth.uid())
        and p.status = 'active'
        and p.role in ('centre_admin', 'receptionist')
    )
  );
