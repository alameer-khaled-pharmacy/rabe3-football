-- Role safety: the signup metadata may pick any non-admin role; admin is granted only to the first account.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role app_role;
  v_count int;
  v_wanted text;
begin
  select count(*) into v_count from public.profiles;
  if v_count = 0 then
    v_role := 'admin';
  else
    v_wanted := new.raw_user_meta_data->>'role';
    if v_wanted in ('organizer','coach','player','referee','fan') then
      v_role := v_wanted::app_role;
    else
      v_role := 'fan';
    end if;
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

-- Nobody can promote themselves (or anyone) except an admin.
create or replace function public.guard_profile_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role <> old.role and not public.is_admin() then
    raise exception 'only an admin can change roles' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_profile_role on public.profiles;
create trigger trg_guard_profile_role before update on public.profiles
  for each row execute function public.guard_profile_role();
