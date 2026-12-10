create or replace function public.handle_new_centre_signup()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  new_org_id uuid;
  v_plan text;
  v_max_users int;
  v_centre_name text;
  v_slug_base text;
  v_slug text;
  v_invite record;
begin
  if (new.raw_user_meta_data->>'signup_type') = 'new_centre' then
    v_plan := case coalesce(new.raw_user_meta_data->>'plan', 'basic')
      when 'professional' then 'professional'
      when 'enterprise' then 'enterprise'
      else 'basic'
    end;

    v_max_users := case v_plan
      when 'professional' then 20
      when 'enterprise' then 999
      else 5
    end;

    v_centre_name := coalesce(
      nullif(trim(new.raw_user_meta_data->>'centre_name'), ''),
      'My Rehab Centre'
    );
    v_slug_base := trim(
      both '-'
      from lower(regexp_replace(v_centre_name, '[^a-zA-Z0-9]+', '-', 'g'))
    );
    if v_slug_base = '' then
      v_slug_base := 'centre';
    end if;
    v_slug := rtrim(left(v_slug_base, 80), '-') || '-' ||
      left(replace(new.id::text, '-', ''), 12);

    insert into public.organizations (name, slug, subscription_plan, max_users)
    values (
      v_centre_name,
      v_slug,
      v_plan::subscription_tier,
      v_max_users
    )
    returning id into new_org_id;

    insert into public.profiles (
      id, organization_id, email, full_name, role, status, job_title,
      department, hire_date
    )
    values (
      new.id,
      new_org_id,
      new.email,
      coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), new.email),
      'centre_admin',
      'active',
      'Centre Administrator',
      'Administration',
      current_date
    );

    return new;
  end if;

  select *
    into v_invite
    from public.staff_invitations
   where lower(email) = lower(new.email)
     and status = 'pending'
   order by created_at desc
   limit 1;

  if found then
    insert into public.profiles (
      id, organization_id, email, full_name, role, status, job_title,
      department, employment_type, phone, hire_date
    )
    values (
      new.id,
      v_invite.organization_id,
      new.email,
      coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), v_invite.full_name),
      v_invite.role,
      'active',
      v_invite.job_title,
      v_invite.department,
      v_invite.employment_type,
      v_invite.phone,
      coalesce(v_invite.hire_date, current_date)
    );

    update public.staff_invitations
       set status = 'accepted'
     where id = v_invite.id;
  end if;

  return new;
end;
$function$;
