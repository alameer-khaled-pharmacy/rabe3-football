-- =====================================================================
-- Rabe3 Football — external provider layer (football-data.org free tier)
-- The app never calls the provider: it reads these tables, refreshed by
-- a scheduled sync.
-- =====================================================================

create table if not exists public.ext_competitions (
  id                    text primary key,
  provider              text not null default 'football-data',
  name                  text not null,
  code                  text,
  area_name             text,
  emblem                text,
  plan                  text not null default 'free',
  current_season_start  date,
  current_season_end    date,
  updated_at            timestamptz not null default now()
);

create table if not exists public.ext_teams (
  id          text primary key,
  provider    text not null default 'football-data',
  name        text not null,
  short_name  text,
  tla         text,
  crest       text,
  updated_at  timestamptz not null default now()
);

create table if not exists public.ext_matches (
  id               text primary key,
  provider         text not null default 'football-data',
  competition_id   text references public.ext_competitions(id) on delete set null,
  competition_name text,
  season_start     int,
  matchday         int,
  stage            text,
  group_name       text,
  utc_date         timestamptz,
  status           text,
  home_team_id     text,
  home_team_name   text,
  home_team_crest  text,
  away_team_id     text,
  away_team_name   text,
  away_team_crest  text,
  home_score       int,
  away_score       int,
  winner           text,
  provider_updated timestamptz,
  fetched_at       timestamptz not null default now()
);
create index if not exists ext_matches_date_idx on public.ext_matches (utc_date);
create index if not exists ext_matches_home_idx on public.ext_matches (home_team_id);
create index if not exists ext_matches_away_idx on public.ext_matches (away_team_id);
create index if not exists ext_matches_comp_idx on public.ext_matches (competition_id);

create table if not exists public.ext_standings (
  id               bigserial primary key,
  provider         text not null default 'football-data',
  competition_id   text not null,
  season_start     int,
  stage            text,
  group_name       text,
  position         int,
  team_id          text,
  team_name        text,
  team_crest       text,
  played           int,
  won              int,
  drawn            int,
  lost             int,
  goals_for        int,
  goals_against    int,
  goal_difference  int,
  points           int,
  form             text,
  fetched_at       timestamptz not null default now()
);
create unique index if not exists ext_standings_uniq
  on public.ext_standings (competition_id, season_start, stage, coalesce(group_name, ''), team_id);

create table if not exists public.provider_sync (
  id               text primary key,
  provider         text not null,
  resource         text not null,
  last_run_at      timestamptz,
  last_success_at  timestamptz,
  status           text,
  message          text,
  items            int,
  calls            int
);

create table if not exists public.user_prefs (
  user_id                 uuid primary key references public.profiles(id) on delete cascade,
  favorite_team_id        text references public.ext_teams(id) on delete set null,
  favorite_team_name      text,
  favorite_competition_id text references public.ext_competitions(id) on delete set null,
  notify_match_reminder   boolean not null default true,
  notify_result           boolean not null default true,
  notify_goal             boolean not null default false,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

alter table public.ext_competitions enable row level security;
alter table public.ext_teams        enable row level security;
alter table public.ext_matches      enable row level security;
alter table public.ext_standings    enable row level security;
alter table public.provider_sync    enable row level security;
alter table public.user_prefs       enable row level security;

drop policy if exists ext_comp_read on public.ext_competitions;
create policy ext_comp_read on public.ext_competitions for select using (true);
drop policy if exists ext_teams_read on public.ext_teams;
create policy ext_teams_read on public.ext_teams for select using (true);
drop policy if exists ext_matches_read on public.ext_matches;
create policy ext_matches_read on public.ext_matches for select using (true);
drop policy if exists ext_standings_read on public.ext_standings;
create policy ext_standings_read on public.ext_standings for select using (true);
drop policy if exists provider_sync_read on public.provider_sync;
create policy provider_sync_read on public.provider_sync for select using (true);

drop policy if exists user_prefs_own on public.user_prefs;
create policy user_prefs_own on public.user_prefs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select on public.ext_competitions, public.ext_teams, public.ext_matches,
               public.ext_standings, public.provider_sync to anon, authenticated;
grant select, insert, update, delete on public.user_prefs to authenticated;

-- "Last refresh" for the app: the newest successful sync of match data.
create or replace view public.v_data_freshness as
  select id, provider, resource, last_success_at, status, message, items
    from public.provider_sync
   where resource in ('matches','standings');

grant select on public.v_data_freshness to anon, authenticated;
