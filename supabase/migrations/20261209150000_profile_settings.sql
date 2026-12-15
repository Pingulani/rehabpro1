alter table public.profiles
  add column if not exists avatar_path text;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'rehabpro-profile-photos',
  'rehabpro-profile-photos',
  false,
  1048576,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can read their own RehabPro profile photos"
  on storage.objects;
create policy "Users can read their own RehabPro profile photos"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'rehabpro-profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can upload their own RehabPro profile photos"
  on storage.objects;
create policy "Users can upload their own RehabPro profile photos"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'rehabpro-profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete their own RehabPro profile photos"
  on storage.objects;
create policy "Users can delete their own RehabPro profile photos"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'rehabpro-profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "RehabPro profile photos are owner scoped"
  on storage.objects;
create policy "RehabPro profile photos are owner scoped"
  on storage.objects
  as restrictive
  for all
  to authenticated
  using (
    bucket_id = 'rehabpro-profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'rehabpro-profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create or replace function public.update_my_profile_details(
  p_full_name text,
  p_phone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_full_name is null
    or length(btrim(p_full_name)) < 2
    or length(btrim(p_full_name)) > 120
    or length(coalesce(p_phone, '')) > 40 then
    raise exception 'Invalid profile details';
  end if;

  update public.profiles
     set full_name = btrim(p_full_name),
         phone = nullif(btrim(p_phone), '')
   where id = current_user_id;

  if not found then
    raise exception 'Profile not found';
  end if;
end;
$$;

revoke all on function public.update_my_profile_details(text, text)
  from public, anon;
grant execute on function public.update_my_profile_details(text, text)
  to authenticated;

create or replace function public.update_my_profile_avatar(
  p_avatar_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_avatar_path is null
    or p_avatar_path !~ ('^' || current_user_id::text || '/[0-9a-f-]{36}$') then
    raise exception 'Invalid profile photo path';
  end if;

  update public.profiles
     set avatar_path = p_avatar_path
   where id = current_user_id;

  if not found then
    raise exception 'Profile not found';
  end if;
end;
$$;

revoke all on function public.update_my_profile_avatar(text)
  from public, anon;
grant execute on function public.update_my_profile_avatar(text)
  to authenticated;

create or replace function public.sync_profile_email_from_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
       set email = new.email
     where id = new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists sync_profile_email_from_auth on auth.users;
create trigger sync_profile_email_from_auth
  after update of email on auth.users
  for each row
  execute function public.sync_profile_email_from_auth();
