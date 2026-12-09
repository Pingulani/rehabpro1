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

    insert into public.organizations (name, subscription_plan, max_users)
    values (
      coalesce(nullif(new.raw_user_meta_data->>'centre_name', ''), 'My Rehab Centre'),
      v_plan::subscription_tier,
      v_max_users
    )
    returning id into new_org_id;

    insert into public.profiles (
      id, organization_id, full_name, role, status, job_title, department, hire_date
    )
    values (
      new.id,
      new_org_id,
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
      id, organization_id, full_name, role, status, job_title, department,
      employment_type, phone, hire_date
    )
    values (
      new.id,
      v_invite.organization_id,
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
