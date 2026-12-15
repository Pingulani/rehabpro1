do $$
declare
  role_type_schema text;
  role_type_name text;
  role_type_kind "char";
  constraint_row record;
  role_name text;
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
    foreach role_name in array array['finance', 'hr'] loop
      execute format(
        'alter type %I.%I add value if not exists %L',
        role_type_schema,
        role_type_name,
        role_name
      );
    end loop;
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
      check (role in ('centre_admin', 'finance', 'hr', 'therapist', 'staff'));
  end if;
end;
$$;
