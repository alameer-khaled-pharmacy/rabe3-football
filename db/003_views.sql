-- =====================================================================
-- Rabe3 Football — read models for the app
-- =====================================================================

create or replace view public.v_matches as
select m.id, m.tournament_id, t.name as tournament_name, t.format as tournament_format,
       m.stage, m.group_name, m.round, m.leg, m.bracket_slot,
       m.home_team_id, ht.name as home_team_name, ht.logo_url as home_team_logo,
       m.away_team_id, at.name as away_team_name, at.logo_url as away_team_logo,
       m.kickoff_at, m.venue, m.referee_id, p.full_name as referee_name,
       m.status, m.home_score, m.away_score, m.ht_home_score, m.ht_away_score,
       m.penalty_home, m.penalty_away, m.approved_at, m.created_at
  from public.matches m
  join public.tournaments t on t.id = m.tournament_id
  left join public.teams ht on ht.id = m.home_team_id
  left join public.teams at on at.id = m.away_team_id
  left join public.profiles p on p.id = m.referee_id;

grant select on public.v_matches to anon, authenticated;

-- Top scorers / assists / cards inside one tournament
create or replace function public.get_tournament_scorers(p_tournament uuid)
returns table (
  player_id uuid, full_name text, team_id uuid, team_name text, photo_url text,
  goals int, assists int, yellow_cards int, red_cards int, matches_played int
)
language sql stable security definer set search_path = public as $$
  with ev as (
    select e.* from public.match_events e
      join public.matches m on m.id = e.match_id
     where m.tournament_id = p_tournament and m.status = 'approved' and not e.is_void
  ),
  goals as (
    select player_id, count(*)::int as goals from ev
     where type in ('goal','penalty_goal') and player_id is not null group by player_id
  ),
  assists as (
    select assist_player_id as player_id, count(*)::int as assists from ev
     where type in ('goal','penalty_goal') and assist_player_id is not null group by assist_player_id
  ),
  cards as (
    select player_id,
           count(*) filter (where type='yellow_card')::int as yellow_cards,
           count(*) filter (where type='red_card')::int as red_cards
      from ev where type in ('yellow_card','red_card') and player_id is not null group by player_id
  ),
  lineup as (
    select ml.player_id, count(distinct ml.match_id)::int as matches_played
      from public.match_lineups ml
      join public.matches m on m.id = ml.match_id
     where m.tournament_id = p_tournament and m.status = 'approved'
     group by ml.player_id
  ),
  involved as (
    select player_id from goals
    union select player_id from assists
    union select player_id from cards
    union select player_id from lineup
  )
  select pl.id, pl.full_name, pl.team_id, t.name, pl.photo_url,
         coalesce(g.goals,0), coalesce(a.assists,0), coalesce(c.yellow_cards,0), coalesce(c.red_cards,0),
         coalesce(l.matches_played,0)
    from involved i
    join public.players pl on pl.id = i.player_id
    left join public.teams t on t.id = pl.team_id
    left join goals g on g.player_id = pl.id
    left join assists a on a.player_id = pl.id
    left join cards c on c.player_id = pl.id
    left join lineup l on l.player_id = pl.id
   order by coalesce(g.goals,0) desc, coalesce(a.assists,0) desc, pl.full_name;
$$;

grant execute on function public.get_tournament_scorers(uuid) to anon, authenticated;

-- Aggregate record for one team (approved matches only)
create or replace function public.get_team_summary(p_team uuid)
returns table (played int, won int, drawn int, lost int, goals_for int, goals_against int, goal_diff int)
language sql stable security definer set search_path = public as $$
  with res as (
    select home_team_id as team, home_score as gf, away_score as ga from public.matches
     where status = 'approved' and home_team_id = p_team
    union all
    select away_team_id, away_score, home_score from public.matches
     where status = 'approved' and away_team_id = p_team
  )
  select count(*)::int,
         count(*) filter (where gf > ga)::int,
         count(*) filter (where gf = ga)::int,
         count(*) filter (where gf < ga)::int,
         coalesce(sum(gf),0)::int,
         coalesce(sum(ga),0)::int,
         coalesce(sum(gf) - sum(ga),0)::int
    from res;
$$;

grant execute on function public.get_team_summary(uuid) to anon, authenticated;

-- Tournament standings across every group at once (for the table view)
create or replace function public.get_tournament_standings(p_tournament uuid)
returns table (
  pos int, team_id uuid, team_name text, team_logo text, group_name text,
  played int, won int, drawn int, lost int, goals_for int, goals_against int, goal_diff int, points int
)
language plpgsql stable security definer set search_path = public as $$
declare g text; r record;
begin
  if exists (select 1 from public.tournament_teams tt where tt.tournament_id = p_tournament and tt.group_name is not null) then
    for g in select distinct tt.group_name from public.tournament_teams tt
              where tt.tournament_id = p_tournament and tt.group_name is not null order by 1 loop
      for r in select * from public.get_standings(p_tournament, g) loop
        pos := r.pos; team_id := r.team_id; team_name := r.team_name; team_logo := r.team_logo;
        group_name := r.group_name; played := r.played; won := r.won; drawn := r.drawn; lost := r.lost;
        goals_for := r.goals_for; goals_against := r.goals_against; goal_diff := r.goal_diff; points := r.points;
        return next;
      end loop;
    end loop;
  else
    for r in select * from public.get_standings(p_tournament, null) loop
      pos := r.pos; team_id := r.team_id; team_name := r.team_name; team_logo := r.team_logo;
      group_name := r.group_name; played := r.played; won := r.won; drawn := r.drawn; lost := r.lost;
      goals_for := r.goals_for; goals_against := r.goals_against; goal_diff := r.goal_diff; points := r.points;
      return next;
    end loop;
  end if;
end $$;

grant execute on function public.get_tournament_standings(uuid) to anon, authenticated;

-- Audit trail for match event edits (who changed what)
create or replace function public.trg_audit_events() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log(actor_id, action, entity, entity_id, details)
  values (auth.uid(),
          lower(tg_op),
          'match_events',
          coalesce(new.id, old.id),
          jsonb_build_object('match_id', coalesce(new.match_id, old.match_id),
                             'type', coalesce(new.type::text, old.type::text),
                             'voided', coalesce(new.is_void, old.is_void, false)));
  return null;
end $$;

drop trigger if exists trg_match_events_audit on public.match_events;
create trigger trg_match_events_audit after insert or update or delete on public.match_events
  for each row execute function public.trg_audit_events();
