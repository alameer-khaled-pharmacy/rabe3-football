-- =====================================================================
-- Rabe3 Football — core schema
-- Postgres / Supabase. All ids uuid, all timestamps timestamptz.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
do $$ begin create type app_role as enum ('admin','organizer','coach','player','referee','fan'); exception when duplicate_object then null; end $$;
do $$ begin create type team_format as enum ('five','seven','eleven'); exception when duplicate_object then null; end $$;
do $$ begin create type player_position as enum ('GK','DF','MF','FW'); exception when duplicate_object then null; end $$;
do $$ begin create type tournament_system as enum ('single_rr','double_rr','groups','knockout','groups_knockout','cup','full_league'); exception when duplicate_object then null; end $$;
do $$ begin create type tournament_status as enum ('draft','upcoming','live','finished'); exception when duplicate_object then null; end $$;
do $$ begin create type match_status as enum ('scheduled','live','finished','approved','postponed','cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type match_stage as enum ('group','r32','r16','qf','sf','third_place','final'); exception when duplicate_object then null; end $$;
do $$ begin create type event_type as enum ('goal','penalty_goal','own_goal','penalty_miss','assist','yellow_card','red_card','substitution','match_start','half_time','full_time'); exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  phone       text,
  avatar_url  text,
  role        app_role not null default 'fan',
  city        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Public projection of profiles (safe columns only)
create or replace view public.v_profiles_public as
  select id, full_name, avatar_url, role, city from public.profiles;

-- ---------------------------------------------------------------------
-- Teams
-- ---------------------------------------------------------------------
create table if not exists public.teams (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  short_name     text,
  logo_url       text,
  photo_url      text,
  coach_name     text,
  manager_name   text,
  contact_phone  text,
  contact_email  text,
  founded_on     date,
  city           text,
  format         team_format not null default 'eleven',
  owner_id       uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists teams_owner_idx on public.teams(owner_id);

create table if not exists public.team_staff (
  id            uuid primary key default gen_random_uuid(),
  team_id       uuid not null references public.teams(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  role_in_team  text not null check (role_in_team in ('manager','coach','assistant')),
  created_at    timestamptz not null default now(),
  unique (team_id, user_id)
);

-- ---------------------------------------------------------------------
-- Players
-- ---------------------------------------------------------------------
create table if not exists public.players (
  id             uuid primary key default gen_random_uuid(),
  team_id        uuid references public.teams(id) on delete set null,
  user_id        uuid references public.profiles(id) on delete set null,
  full_name      text not null,
  photo_url      text,
  jersey_number  int check (jersey_number between 1 and 99),
  position       player_position,
  birth_date     date,
  city           text,
  is_captain     boolean not null default false,
  status         text not null default 'active' check (status in ('active','injured','left')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists players_team_idx on public.players(team_id);
create index if not exists players_user_idx on public.players(user_id);
create unique index if not exists players_team_jersey_uniq
  on public.players(team_id, jersey_number)
  where team_id is not null and jersey_number is not null;

-- ---------------------------------------------------------------------
-- Tournaments
-- ---------------------------------------------------------------------
create table if not exists public.tournaments (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  logo_url         text,
  cover_url        text,
  organizer_id     uuid not null references public.profiles(id) on delete restrict,
  venue            text,
  city             text,
  starts_on        date,
  ends_on          date,
  max_teams        int check (max_teams is null or max_teams between 2 and 128),
  format           team_format not null default 'eleven',
  system           tournament_system not null default 'single_rr',
  status           tournament_status not null default 'draft',
  entry_fee        numeric(10,2) not null default 0,
  rules            text,
  points_win       int not null default 3,
  points_draw      int not null default 1,
  points_loss      int not null default 0,
  groups_count     int check (groups_count is null or groups_count between 2 and 16),
  advance_per_group int check (advance_per_group is null or advance_per_group between 1 and 4),
  tiebreakers      text[] not null default array['points','goal_diff','goals_for','wins','name'],
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists tournaments_organizer_idx on public.tournaments(organizer_id);

create table if not exists public.tournament_teams (
  id             uuid primary key default gen_random_uuid(),
  tournament_id  uuid not null references public.tournaments(id) on delete cascade,
  team_id        uuid not null references public.teams(id) on delete cascade,
  group_name     text,
  seed           int,
  created_at     timestamptz not null default now(),
  unique (tournament_id, team_id)
);

-- ---------------------------------------------------------------------
-- Matches
-- ---------------------------------------------------------------------
create table if not exists public.matches (
  id             uuid primary key default gen_random_uuid(),
  tournament_id  uuid not null references public.tournaments(id) on delete cascade,
  stage          match_stage not null default 'group',
  group_name     text,
  round          int not null default 1,
  leg            int not null default 1,
  bracket_slot   int,
  home_team_id   uuid references public.teams(id) on delete set null,
  away_team_id   uuid references public.teams(id) on delete set null,
  kickoff_at     timestamptz,
  venue          text,
  referee_id     uuid references public.profiles(id) on delete set null,
  status         match_status not null default 'scheduled',
  home_score     int not null default 0 check (home_score >= 0),
  away_score     int not null default 0 check (away_score >= 0),
  ht_home_score  int check (ht_home_score is null or ht_home_score >= 0),
  ht_away_score  int check (ht_away_score is null or ht_away_score >= 0),
  penalty_home   int,
  penalty_away   int,
  approved_by    uuid references public.profiles(id),
  approved_at    timestamptz,
  created_by     uuid references public.profiles(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint matches_teams_differ check (home_team_id is null or away_team_id is null or home_team_id <> away_team_id),
  constraint matches_group_needs_teams check (stage <> 'group' or (home_team_id is not null and away_team_id is not null))
);
create index if not exists matches_tournament_idx on public.matches(tournament_id);
create index if not exists matches_kickoff_idx on public.matches(kickoff_at);
create index if not exists matches_referee_idx on public.matches(referee_id);

-- ---------------------------------------------------------------------
-- Match events
-- ---------------------------------------------------------------------
create table if not exists public.match_events (
  id                 uuid primary key default gen_random_uuid(),
  match_id           uuid not null references public.matches(id) on delete cascade,
  team_id            uuid not null references public.teams(id),
  type               event_type not null,
  minute             int check (minute is null or minute between 0 and 130),
  half               int check (half is null or half between 1 and 4),
  player_id          uuid references public.players(id) on delete set null,
  assist_player_id   uuid references public.players(id) on delete set null,
  related_player_id  uuid references public.players(id) on delete set null,
  note               text,
  is_void            boolean not null default false,
  voided_by          uuid references public.profiles(id),
  created_by         uuid references public.profiles(id),
  created_at         timestamptz not null default now()
);
create index if not exists match_events_match_idx on public.match_events(match_id);
create index if not exists match_events_player_idx on public.match_events(player_id);

-- ---------------------------------------------------------------------
-- Lineups
-- ---------------------------------------------------------------------
create table if not exists public.match_lineups (
  id            uuid primary key default gen_random_uuid(),
  match_id      uuid not null references public.matches(id) on delete cascade,
  team_id       uuid not null references public.teams(id) on delete cascade,
  player_id     uuid not null references public.players(id) on delete cascade,
  is_starter    boolean not null default true,
  position      player_position,
  shirt_number  int,
  is_captain    boolean not null default false,
  created_at    timestamptz not null default now(),
  unique (match_id, player_id)
);

-- ---------------------------------------------------------------------
-- Favorites & audit
-- ---------------------------------------------------------------------
create table if not exists public.favorites (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  team_id        uuid references public.teams(id) on delete cascade,
  tournament_id  uuid references public.tournaments(id) on delete cascade,
  player_id      uuid references public.players(id) on delete cascade,
  created_at     timestamptz not null default now(),
  unique (user_id, team_id, tournament_id, player_id)
);

create table if not exists public.audit_log (
  id          bigserial primary key,
  actor_id    uuid references public.profiles(id) on delete set null,
  action      text not null,
  entity      text not null,
  entity_id   uuid,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists audit_entity_idx on public.audit_log(entity, entity_id);

-- ---------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------
create or replace function public.current_role() returns app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_team_staff(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.teams t where t.id = p_team and t.owner_id = auth.uid())
      or exists(select 1 from public.team_staff s where s.team_id = p_team and s.user_id = auth.uid());
$$;

create or replace function public.is_tournament_organizer(p_tournament uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.tournaments t where t.id = p_tournament and t.organizer_id = auth.uid());
$$;

create or replace function public.can_record_match(p_match uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or exists(select 1 from public.matches m
                join public.tournaments t on t.id = m.tournament_id
                where m.id = p_match and t.organizer_id = auth.uid())
      or exists(select 1 from public.matches m where m.id = p_match and m.referee_id = auth.uid());
$$;

-- updated_at trigger
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$ declare t text;
begin
  foreach t in array array['profiles','teams','players','tournaments','matches'] loop
    execute format('drop trigger if exists trg_touch_%1$s on public.%1$s', t);
    execute format('create trigger trg_touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- First registered user becomes admin; everyone else starts as fan.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role app_role;
  v_count int;
begin
  select count(*) into v_count from public.profiles;
  v_role := case when v_count = 0 then 'admin'::app_role else 'fan'::app_role end;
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Scores from events
-- ---------------------------------------------------------------------
create or replace function public.fn_match_score(p_match uuid)
returns table (home_score int, away_score int)
language sql stable as $$
  with m as (select * from public.matches where id = p_match)
  select
    coalesce(sum(case
      when e.type in ('goal','penalty_goal') and e.team_id = m.home_team_id then 1
      when e.type = 'own_goal' and e.team_id = m.away_team_id then 1
      else 0 end), 0)::int,
    coalesce(sum(case
      when e.type in ('goal','penalty_goal') and e.team_id = m.away_team_id then 1
      when e.type = 'own_goal' and e.team_id = m.home_team_id then 1
      else 0 end), 0)::int
  from m
  left join public.match_events e on e.match_id = m.id and not e.is_void
  group by m.id;
$$;

create or replace function public.fn_sync_score(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s record;
begin
  select * into s from public.fn_match_score(p_match);
  update public.matches set home_score = coalesce(s.home_score,0), away_score = coalesce(s.away_score,0)
  where id = p_match;
end $$;

create or replace function public.trg_events_sync_score() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.fn_sync_score(coalesce(new.match_id, old.match_id));
  return null;
end $$;

drop trigger if exists trg_match_events_score on public.match_events;
create trigger trg_match_events_score after insert or update or delete on public.match_events
  for each row execute function public.trg_events_sync_score();

-- ---------------------------------------------------------------------
-- Approve match: score comes from events; approval locks it and audits.
-- ---------------------------------------------------------------------
create or replace function public.fn_approve_match(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s record; m record;
begin
  if not public.can_record_match(p_match) then
    raise exception 'not allowed to approve this match' using errcode = '42501';
  end if;
  select * into m from public.matches where id = p_match for update;
  if m is null then raise exception 'match not found'; end if;
  select * into s from public.fn_match_score(p_match);
  update public.matches
     set home_score = coalesce(s.home_score,0),
         away_score = coalesce(s.away_score,0),
         status = 'approved',
         approved_by = auth.uid(),
         approved_at = now()
   where id = p_match;
  insert into public.audit_log(actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'approve_match', 'matches', p_match,
          jsonb_build_object('home_score', coalesce(s.home_score,0), 'away_score', coalesce(s.away_score,0)));
  return jsonb_build_object('match_id', p_match, 'home_score', coalesce(s.home_score,0), 'away_score', coalesce(s.away_score,0));
end $$;

-- ---------------------------------------------------------------------
-- Standings (computed, honors configurable tiebreakers)
-- ---------------------------------------------------------------------
create or replace function public.get_standings(p_tournament uuid, p_group text default null)
returns table (
  pos int, team_id uuid, team_name text, team_logo text, group_name text,
  played int, won int, drawn int, lost int,
  goals_for int, goals_against int, goal_diff int, points int
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_t record;
  v_order text;
begin
  select * into v_t from public.tournaments where id = p_tournament;
  if v_t is null then raise exception 'tournament not found'; end if;

  v_order := (
    select string_agg(
      case key
        when 'points' then 'points desc'
        when 'goal_diff' then 'goal_diff desc'
        when 'goals_for' then 'goals_for desc'
        when 'wins' then 'won desc'
        when 'name' then 't.name asc'
        else 'points desc'
      end, ', ' order by ord)
    from unnest(coalesce(v_t.tiebreakers, array['points','goal_diff','goals_for'])) with ordinality as u(key, ord)
  );

  return query execute format($q$
    with results as (
      select m.group_name, m.home_team_id as team_id, m.home_score as gf, m.away_score as ga
        from public.matches m where m.tournament_id = $1 and m.status = 'approved' and m.home_team_id is not null
      union all
      select m.group_name, m.away_team_id as team_id, m.away_score as gf, m.home_score as ga
        from public.matches m where m.tournament_id = $1 and m.status = 'approved' and m.away_team_id is not null
    ),
    agg as (
      select r.team_id, r.group_name,
             count(*)::int as played,
             count(*) filter (where r.gf > r.ga)::int as won,
             count(*) filter (where r.gf = r.ga)::int as drawn,
             count(*) filter (where r.gf < r.ga)::int as lost,
             sum(r.gf)::int as goals_for,
             sum(r.ga)::int as goals_against,
             (sum(r.gf) - sum(r.ga))::int as goal_diff,
             (count(*) filter (where r.gf > r.ga) * $2
              + count(*) filter (where r.gf = r.ga) * $3
              + count(*) filter (where r.gf < r.ga) * $4)::int as points
        from results r
       group by r.team_id, r.group_name
    )
    select row_number() over (partition by agg.group_name order by %s)::int as pos,
           agg.team_id, t.name as team_name, t.logo_url as team_logo, agg.group_name,
           agg.played, agg.won, agg.drawn, agg.lost,
           agg.goals_for, agg.goals_against, agg.goal_diff, agg.points
      from agg
      join public.teams t on t.id = agg.team_id
     where ($5::text is null or agg.group_name = $5::text)
     order by agg.group_name nulls first, %s
  $q$, v_order, v_order)
  using p_tournament, v_t.points_win, v_t.points_draw, v_t.points_loss, p_group;
end $$;

-- ---------------------------------------------------------------------
-- Player statistics (all derived from events + lineups)
-- ---------------------------------------------------------------------
create or replace view public.v_player_stats as
select
  p.id as player_id,
  p.full_name,
  p.photo_url,
  p.jersey_number,
  p.position,
  p.team_id,
  t.name as team_name,
  coalesce(lp.matches_played, 0) as matches_played,
  coalesce(g.goals, 0) as goals,
  coalesce(a.assists, 0) as assists,
  coalesce(c.yellow_cards, 0) as yellow_cards,
  coalesce(c.red_cards, 0) as red_cards
from public.players p
left join public.teams t on t.id = p.team_id
left join (
  select ml.player_id, count(*)::int as matches_played
    from public.match_lineups ml
    join public.matches m on m.id = ml.match_id and m.status = 'approved'
   group by ml.player_id
) lp on lp.player_id = p.id
left join (
  select e.player_id, count(*)::int as goals
    from public.match_events e
    join public.matches m on m.id = e.match_id and m.status = 'approved'
   where e.type in ('goal','penalty_goal') and not e.is_void
   group by e.player_id
) g on g.player_id = p.id
left join (
  select e.assist_player_id as player_id, count(*)::int as assists
    from public.match_events e
    join public.matches m on m.id = e.match_id and m.status = 'approved'
   where e.type in ('goal','penalty_goal') and not e.is_void and e.assist_player_id is not null
   group by e.assist_player_id
) a on a.player_id = p.id
left join (
  select e.player_id,
         count(*) filter (where e.type = 'yellow_card')::int as yellow_cards,
         count(*) filter (where e.type = 'red_card')::int as red_cards
    from public.match_events e
    join public.matches m on m.id = e.match_id and m.status = 'approved'
   where not e.is_void and e.type in ('yellow_card','red_card')
   group by e.player_id
) c on c.player_id = p.id;

-- ---------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.teams           enable row level security;
alter table public.team_staff      enable row level security;
alter table public.players         enable row level security;
alter table public.tournaments     enable row level security;
alter table public.tournament_teams enable row level security;
alter table public.matches         enable row level security;
alter table public.match_events    enable row level security;
alter table public.match_lineups   enable row level security;
alter table public.favorites       enable row level security;
alter table public.audit_log       enable row level security;

-- profiles
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select
  using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles for insert
  with check (id = auth.uid());

-- teams
drop policy if exists teams_select_all on public.teams;
create policy teams_select_all on public.teams for select using (true);
drop policy if exists teams_insert_auth on public.teams;
create policy teams_insert_auth on public.teams for insert to authenticated
  with check (auth.uid() is not null and owner_id = auth.uid());
drop policy if exists teams_update_staff on public.teams;
create policy teams_update_staff on public.teams for update to authenticated
  using (public.is_admin() or owner_id = auth.uid() or public.is_team_staff(id))
  with check (public.is_admin() or owner_id = auth.uid() or public.is_team_staff(id));
drop policy if exists teams_delete_owner on public.teams;
create policy teams_delete_owner on public.teams for delete to authenticated
  using (public.is_admin() or owner_id = auth.uid());

-- team_staff
drop policy if exists team_staff_select on public.team_staff;
create policy team_staff_select on public.team_staff for select using (true);
drop policy if exists team_staff_write on public.team_staff;
create policy team_staff_write on public.team_staff for all to authenticated
  using (public.is_admin() or exists(select 1 from public.teams t where t.id = team_id and t.owner_id = auth.uid()))
  with check (public.is_admin() or exists(select 1 from public.teams t where t.id = team_id and t.owner_id = auth.uid()));

-- players
drop policy if exists players_select_all on public.players;
create policy players_select_all on public.players for select using (true);
drop policy if exists players_insert_staff on public.players;
create policy players_insert_staff on public.players for insert to authenticated
  with check (public.is_admin() or (team_id is not null and public.is_team_staff(team_id)) or (team_id is null and user_id = auth.uid()));
drop policy if exists players_update_staff on public.players;
create policy players_update_staff on public.players for update to authenticated
  using (public.is_admin() or (team_id is not null and public.is_team_staff(team_id)) or user_id = auth.uid())
  with check (public.is_admin() or (team_id is not null and public.is_team_staff(team_id)) or user_id = auth.uid());
drop policy if exists players_delete_staff on public.players;
create policy players_delete_staff on public.players for delete to authenticated
  using (public.is_admin() or (team_id is not null and public.is_team_staff(team_id)));

-- tournaments
drop policy if exists tournaments_select_all on public.tournaments;
create policy tournaments_select_all on public.tournaments for select using (true);
drop policy if exists tournaments_insert_auth on public.tournaments;
create policy tournaments_insert_auth on public.tournaments for insert to authenticated
  with check (auth.uid() is not null and organizer_id = auth.uid());
drop policy if exists tournaments_update_org on public.tournaments;
create policy tournaments_update_org on public.tournaments for update to authenticated
  using (public.is_admin() or organizer_id = auth.uid())
  with check (public.is_admin() or organizer_id = auth.uid());
drop policy if exists tournaments_delete_org on public.tournaments;
create policy tournaments_delete_org on public.tournaments for delete to authenticated
  using (public.is_admin() or organizer_id = auth.uid());

-- tournament_teams
drop policy if exists tt_select_all on public.tournament_teams;
create policy tt_select_all on public.tournament_teams for select using (true);
drop policy if exists tt_write_org on public.tournament_teams;
create policy tt_write_org on public.tournament_teams for all to authenticated
  using (public.is_admin() or public.is_tournament_organizer(tournament_id))
  with check (public.is_admin() or public.is_tournament_organizer(tournament_id));

-- matches
drop policy if exists matches_select_all on public.matches;
create policy matches_select_all on public.matches for select using (true);
drop policy if exists matches_insert_org on public.matches;
create policy matches_insert_org on public.matches for insert to authenticated
  with check (public.is_admin() or public.is_tournament_organizer(tournament_id));
drop policy if exists matches_update_org_ref on public.matches;
create policy matches_update_org_ref on public.matches for update to authenticated
  using (public.is_admin() or public.is_tournament_organizer(tournament_id) or referee_id = auth.uid())
  with check (public.is_admin() or public.is_tournament_organizer(tournament_id) or referee_id = auth.uid());
drop policy if exists matches_delete_org on public.matches;
create policy matches_delete_org on public.matches for delete to authenticated
  using (public.is_admin() or public.is_tournament_organizer(tournament_id));

-- match_events
drop policy if exists events_select_all on public.match_events;
create policy events_select_all on public.match_events for select using (true);
drop policy if exists events_insert_official on public.match_events;
create policy events_insert_official on public.match_events for insert to authenticated
  with check (public.can_record_match(match_id));
drop policy if exists events_update_official on public.match_events;
create policy events_update_official on public.match_events for update to authenticated
  using (public.can_record_match(match_id)) with check (public.can_record_match(match_id));
drop policy if exists events_delete_official on public.match_events;
create policy events_delete_official on public.match_events for delete to authenticated
  using (public.can_record_match(match_id));

-- lineups
drop policy if exists lineups_select_all on public.match_lineups;
create policy lineups_select_all on public.match_lineups for select using (true);
drop policy if exists lineups_write_staff on public.match_lineups;
create policy lineups_write_staff on public.match_lineups for all to authenticated
  using (public.is_admin() or public.is_team_staff(team_id) or public.can_record_match(match_id))
  with check (public.is_admin() or public.is_team_staff(team_id) or public.can_record_match(match_id));

-- favorites
drop policy if exists favorites_own on public.favorites;
create policy favorites_own on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- audit log: admin read only; writes happen through security definer functions
drop policy if exists audit_admin_read on public.audit_log;
create policy audit_admin_read on public.audit_log for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.v_profiles_public to anon, authenticated;
grant select on public.v_player_stats to anon, authenticated;
grant execute on function public.get_standings(uuid, text) to anon, authenticated;
grant execute on function public.fn_approve_match(uuid) to authenticated;
grant execute on function public.fn_match_score(uuid) to anon, authenticated;
