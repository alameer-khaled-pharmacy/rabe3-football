-- =====================================================================
-- Owner provisioning: signup never grants admin.
-- =====================================================================

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role app_role;
  v_wanted text;
begin
  v_wanted := new.raw_user_meta_data->>'role';
  if v_wanted in ('organizer','coach','player','referee','fan') then
    v_role := v_wanted::app_role;
  else
    v_role := 'fan';
  end if;
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email,''), '@', 1)),
    new.raw_user_meta_data->>'phone',
    v_role
  )
  on conflict (id) do nothing;
  return new;
end $$;

create or replace function public.guard_profile_role() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_service boolean;
begin
  if new.role = old.role then return new; end if;
  v_service := coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', '') = 'service_role';
  if public.is_admin() or v_service then
    return new;
  end if;
  raise exception 'only an admin can change roles' using errcode = '42501';
end $$;
