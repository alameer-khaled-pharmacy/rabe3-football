-- 010: Arabic team names, multi-team favourites, bilingual search
alter table public.ext_teams add column if not exists name_ar text;
create index if not exists ext_teams_name_ar_idx on public.ext_teams (name_ar);
create index if not exists ext_teams_name_idx on public.ext_teams (name);

alter table public.user_prefs add column if not exists favorite_team_ids text[] not null default '{}';
update public.user_prefs
   set favorite_team_ids = array[favorite_team_id]
 where favorite_team_id is not null
   and (favorite_team_ids is null or favorite_team_ids = '{}');

-- search across the English name, the Arabic name and the short code
create or replace function public.fn_search_teams(p_q text, p_limit int default 30)
returns table (id text, name text, name_ar text, crest text, competition_id text)
language sql stable as $$
  with q as (select nullif(btrim(coalesce(p_q, '')), '') as term)
  select t.id, t.name, t.name_ar, t.crest,
         (select m.competition_id from public.ext_matches m
           where m.home_team_id = t.id or m.away_team_id = t.id
           order by m.utc_date desc limit 1) as competition_id
    from public.ext_teams t, q
   where q.term is null
      or t.name ilike '%' || q.term || '%'
      or coalesce(t.name_ar, '') like '%' || q.term || '%'
      or coalesce(t.short_name, '') ilike '%' || q.term || '%'
      or coalesce(t.tla, '') ilike '%' || q.term || '%'
   order by (coalesce(t.name_ar, '') like q.term || '%') desc nulls last, t.name
   limit greatest(1, least(coalesce(p_limit, 30), 60));
$$;
grant execute on function public.fn_search_teams(text, int) to anon, authenticated;
