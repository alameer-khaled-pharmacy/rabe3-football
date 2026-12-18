-- =====================================================================
-- Draws: groups and knockout brackets, with a reset for re-drawing.
-- =====================================================================

create or replace function public.fn_draw_groups(p_tournament uuid, p_shuffle boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t record; teams uuid[]; i int; g int; gc int; gname text; result jsonb := '[]'::jsonb;
begin
  select * into t from public.tournaments where id = p_tournament;
  if t is null then raise exception 'tournament not found'; end if;
  if not (public.is_admin() or t.organizer_id = auth.uid()) then
    raise exception 'not allowed' using errcode='42501';
  end if;
  if exists (select 1 from public.matches where tournament_id = p_tournament) then
    raise exception 'reset the draw first: matches already exist';
  end if;

  gc := coalesce(t.groups_count, 2);
  if p_shuffle then
    select array_agg(team_id order by random()) into teams
      from public.tournament_teams where tournament_id = p_tournament;
  else
    select array_agg(team_id order by coalesce(seed, 999), created_at) into teams
      from public.tournament_teams where tournament_id = p_tournament;
  end if;

  if coalesce(array_length(teams,1),0) < gc * 2 then
    raise exception 'add at least % teams for % groups', gc * 2, gc;
  end if;

  update public.tournament_teams set group_name = null, seed = null where tournament_id = p_tournament;

  for i in 1..array_length(teams,1) loop
    g := ((i - 1) % gc) + 1;
    gname := 'المجموعة ' || chr(64 + g);
    update public.tournament_teams
       set group_name = gname, seed = i
     where tournament_id = p_tournament and team_id = teams[i];
  end loop;

  select jsonb_agg(jsonb_build_object('group', tt.group_name, 'team', tm.name, 'team_id', tt.team_id) order by tt.group_name, tt.seed)
    into result
    from public.tournament_teams tt join public.teams tm on tm.id = tt.team_id
   where tt.tournament_id = p_tournament;

  insert into public.audit_log(actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'draw_groups', 'tournaments', p_tournament,
          jsonb_build_object('groups', gc, 'teams', array_length(teams,1), 'shuffle', p_shuffle));

  return result;
end $$;

create or replace function public.fn_draw_knockout(p_tournament uuid, p_shuffle boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t record; teams uuid[]; created int; rounds jsonb;
begin
  select * into t from public.tournaments where id = p_tournament;
  if t is null then raise exception 'tournament not found'; end if;
  if not (public.is_admin() or t.organizer_id = auth.uid()) then
    raise exception 'not allowed' using errcode='42501';
  end if;
  if exists (select 1 from public.matches where tournament_id = p_tournament) then
    raise exception 'reset the draw first: matches already exist';
  end if;

  if p_shuffle then
    select array_agg(team_id order by random()) into teams
      from public.tournament_teams where tournament_id = p_tournament;
  else
    select array_agg(team_id order by coalesce(seed, 999), created_at) into teams
      from public.tournament_teams where tournament_id = p_tournament;
  end if;

  if coalesce(array_length(teams,1),0) < 2 then
    raise exception 'add at least two teams first';
  end if;

  created := public.fn_build_bracket(p_tournament, teams);

  insert into public.audit_log(actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'draw_knockout', 'tournaments', p_tournament,
          jsonb_build_object('teams', array_length(teams,1), 'matches', created, 'shuffle', p_shuffle));

  select jsonb_agg(jsonb_build_object('round', round, 'stage', stage, 'slot', bracket_slot) order by round, bracket_slot)
    into rounds from public.matches where tournament_id = p_tournament and stage <> 'group';

  return jsonb_build_object('matches_created', created, 'rounds', rounds);
end $$;

-- Clear the draw (only while nothing has been played/approved).
create or replace function public.fn_reset_draw(p_tournament uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from public.tournaments where id = p_tournament;
  if t is null then raise exception 'tournament not found'; end if;
  if not (public.is_admin() or t.organizer_id = auth.uid()) then
    raise exception 'not allowed' using errcode='42501';
  end if;
  if exists (select 1 from public.matches where tournament_id = p_tournament and status = 'approved') then
    raise exception 'cannot reset: some matches are already approved';
  end if;
  delete from public.matches where tournament_id = p_tournament;
  update public.tournament_teams set group_name = null, seed = null where tournament_id = p_tournament;
  insert into public.audit_log(actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'reset_draw', 'tournaments', p_tournament, '{}'::jsonb);
end $$;

-- Bracket read model: every knockout match with both team names and winners.
create or replace view public.v_bracket as
select m.tournament_id, m.round, m.stage, m.bracket_slot, m.id as match_id,
       m.home_team_id, ht.name as home_name, ht.logo_url as home_logo,
       m.away_team_id, at.name as away_name, at.logo_url as away_logo,
       m.status, m.home_score, m.away_score, m.penalty_home, m.penalty_away,
       m.kickoff_at,
       case
         when m.status = 'approved' and m.home_score > m.away_score then m.home_team_id
         when m.status = 'approved' and m.away_score > m.home_score then m.away_team_id
         when m.status = 'approved' and m.penalty_home is not null and m.penalty_away is not null
              and m.penalty_home > m.penalty_away then m.home_team_id
         when m.status = 'approved' and m.penalty_home is not null and m.penalty_away is not null
              and m.penalty_away > m.penalty_home then m.away_team_id
         else null end as winner_team_id
  from public.matches m
  left join public.teams ht on ht.id = m.home_team_id
  left join public.teams at on at.id = m.away_team_id
 where m.stage <> 'group';

grant select on public.v_bracket to anon, authenticated;
grant execute on function public.fn_draw_groups(uuid, boolean) to authenticated;
grant execute on function public.fn_draw_knockout(uuid, boolean) to authenticated;
grant execute on function public.fn_reset_draw(uuid) to authenticated;
