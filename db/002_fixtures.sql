-- =====================================================================
-- Rabe3 Football — fixture generation, brackets, progression
-- =====================================================================

-- Round-robin schedule for a list of teams (circle method).
create or replace function public.fn_round_robin(p_teams uuid[])
returns table (round int, home_team uuid, away_team uuid)
language plpgsql immutable as $$
declare
  n int;
  arr uuid[];
  r int;
  i int;
  tmp uuid;
  half int;
begin
  arr := p_teams;
  if array_length(arr,1) is null or array_length(arr,1) < 2 then return; end if;
  if array_length(arr,1) % 2 = 1 then
    arr := arr || array[null::uuid];
  end if;
  n := array_length(arr,1);
  half := n/2;

  for r in 1..(n-1) loop
    for i in 1..half loop
      if arr[i] is not null and arr[n+1-i] is not null then
        if (r + i) % 2 = 0 then
          round := r; home_team := arr[i]; away_team := arr[n+1-i]; return next;
        else
          round := r; home_team := arr[n+1-i]; away_team := arr[i]; return next;
        end if;
      end if;
    end loop;
    tmp := arr[n];
    for i in reverse (n-1)..2 loop
      arr[i+1] := arr[i];
    end loop;
    arr[2] := tmp;
  end loop;
end $$;

-- Standard bracket seed order for a bracket of size p_size (power of two).
create or replace function public.fn_seed_order(p_size int)
returns int[] language plpgsql immutable as $$
declare
  s int := 1;
  ord int[] := array[1];
  nxt int[];
  i int;
begin
  if p_size < 2 then return ord; end if;
  while s < p_size loop
    nxt := array[]::int[];
    for i in 1..array_length(ord,1) loop
      nxt := nxt || ord[i];
      nxt := nxt || (2*s + 1 - ord[i]);
    end loop;
    ord := nxt;
    s := s * 2;
  end loop;
  return ord;
end $$;

-- Put a team into the next round slot that follows (round p_round, slot p_slot)
create or replace function public.fn_place_winner(p_tournament uuid, p_round int, p_slot int, p_team uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_next_slot int := ceil(p_slot::numeric / 2)::int;
  v_is_home boolean := (p_slot % 2 = 1);
begin
  if p_team is null then return; end if;
  if v_is_home then
    update public.matches set home_team_id = p_team
     where tournament_id = p_tournament and round = p_round + 1 and bracket_slot = v_next_slot;
  else
    update public.matches set away_team_id = p_team
     where tournament_id = p_tournament and round = p_round + 1 and bracket_slot = v_next_slot;
  end if;
end $$;

-- Build the whole knockout skeleton for p_teams (seeded in the given order).
create or replace function public.fn_build_bracket(p_tournament uuid, p_teams uuid[])
returns int
language plpgsql security definer set search_path = public as $$
declare
  n int := coalesce(array_length(p_teams,1),0);
  size int := 1;
  rounds int := 0;
  ord int[];
  byes uuid[];
  i int;
  j int;
  r int;
  k int;
  a uuid;
  b uuid;
  stage_name match_stage;
  created int := 0;
begin
  if n < 2 then raise exception 'need at least two teams for a knockout bracket'; end if;
  while size < n loop size := size * 2; rounds := rounds + 1; end loop;
  ord := public.fn_seed_order(size);
  byes := array_fill(null::uuid, array[size/2]);

  stage_name := case
    when rounds = 1 then 'final'::match_stage
    when rounds = 2 then 'sf'::match_stage
    when rounds = 3 then 'qf'::match_stage
    when rounds = 4 then 'r16'::match_stage
    else 'r32'::match_stage end;

  -- round 1
  for i in 1..(size/2) loop
    a := case when ord[2*i-1] <= n then p_teams[ord[2*i-1]] else null end;
    b := case when ord[2*i]   <= n then p_teams[ord[2*i]]   else null end;
    if a is not null and b is not null then
      insert into public.matches (tournament_id, stage, round, bracket_slot, home_team_id, away_team_id, created_by)
      values (p_tournament, stage_name, 1, i, a, b, auth.uid());
      created := created + 1;
    elsif a is not null or b is not null then
      byes[i] := coalesce(a, b);   -- bye: this team goes straight to round 2
    end if;
  end loop;

  -- round 2 (may receive bye teams immediately)
  if rounds >= 2 then
    stage_name := case
      when rounds = 2 then 'final'::match_stage
      when rounds = 3 then 'sf'::match_stage
      when rounds = 4 then 'qf'::match_stage
      when rounds = 5 then 'r16'::match_stage
      else 'r32'::match_stage end;
    for j in 1..(size/4) loop
      insert into public.matches (tournament_id, stage, round, bracket_slot, home_team_id, away_team_id, created_by)
      values (p_tournament, stage_name, 2, j, byes[2*j-1], byes[2*j], auth.uid());
      created := created + 1;
    end loop;
  end if;

  -- later rounds
  for r in 3..rounds loop
    stage_name := case
      when r = rounds then 'final'::match_stage
      when r = rounds - 1 then 'sf'::match_stage
      when r = rounds - 2 then 'qf'::match_stage
      when r = rounds - 3 then 'r16'::match_stage
      else 'r32'::match_stage end;
    for k in 1..(size / (2^r)) loop
      insert into public.matches (tournament_id, stage, round, bracket_slot, created_by)
      values (p_tournament, stage_name, r, k, auth.uid());
      created := created + 1;
    end loop;
  end loop;

  return created;
end $$;

-- Winner of a decided knockout match advances; final winner closes the tournament.
create or replace function public.fn_advance_winner(p_match uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  m record; w uuid;
begin
  select * into m from public.matches where id = p_match;
  if m is null or m.stage = 'group' then return null; end if;
  if m.home_team_id is null or m.away_team_id is null then return null; end if;
  if m.status <> 'approved' then return null; end if;

  if m.home_score > m.away_score then w := m.home_team_id;
  elsif m.away_score > m.home_score then w := m.away_team_id;
  else
    if m.penalty_home is null or m.penalty_away is null then
      raise exception 'knockout match is level: set the penalty shootout score first';
    end if;
    w := case when m.penalty_home > m.penalty_away then m.home_team_id else m.away_team_id end;
  end if;

  if m.stage = 'final' then
    update public.tournaments set status = 'finished' where id = m.tournament_id;
  else
    perform public.fn_place_winner(m.tournament_id, m.round, m.bracket_slot, w);
  end if;
  return w;
end $$;

-- Main entry: generate the fixture list for a tournament according to its system.
create or replace function public.fn_generate_fixtures(p_tournament uuid, p_start timestamptz default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t record;
  team_ids uuid[];
  v_teams uuid[];
  r record;
  v_count int := 0;
  v_groups int;
  i int;
  g int;
  gname text;
  v_start timestamptz := coalesce(p_start, now() + interval '1 day');
  v_max_round int;
  v_second boolean := false;
begin
  select * into t from public.tournaments where id = p_tournament;
  if t is null then raise exception 'tournament not found'; end if;
  if not (public.is_admin() or t.organizer_id = auth.uid()) then
    raise exception 'not allowed' using errcode='42501';
  end if;
  if exists (select 1 from public.matches where tournament_id = p_tournament) then
    raise exception 'fixtures already generated for this tournament';
  end if;

  select array_agg(team_id order by coalesce(seed, 999), created_at) into team_ids
    from public.tournament_teams where tournament_id = p_tournament;
  if coalesce(array_length(team_ids,1),0) < 2 then
    raise exception 'add at least two teams first';
  end if;

  if t.system in ('single_rr','double_rr','full_league') then
    v_second := t.system in ('double_rr','full_league');
    select max(rr.round) into v_max_round from public.fn_round_robin(team_ids) rr;
    for r in select * from public.fn_round_robin(team_ids) loop
      insert into public.matches (tournament_id, stage, round, leg, home_team_id, away_team_id, kickoff_at, venue, created_by)
      values (p_tournament, 'group', r.round, 1, r.home_team, r.away_team,
              v_start + ((r.round - 1) * interval '7 days'), t.venue, auth.uid());
      v_count := v_count + 1;
      if v_second then
        insert into public.matches (tournament_id, stage, round, leg, home_team_id, away_team_id, kickoff_at, venue, created_by)
        values (p_tournament, 'group', r.round + v_max_round, 2, r.away_team, r.home_team,
                v_start + ((r.round - 1 + v_max_round) * interval '7 days'), t.venue, auth.uid());
        v_count := v_count + 1;
      end if;
    end loop;

  elsif t.system in ('groups','groups_knockout') then
    v_groups := coalesce(t.groups_count, 2);
    for i in 1..array_length(team_ids,1) loop
      if (select group_name from public.tournament_teams where tournament_id = p_tournament and team_id = team_ids[i]) is null then
        g := ((i - 1) % v_groups) + 1;
        update public.tournament_teams set group_name = 'المجموعة ' || chr(64 + g)
         where tournament_id = p_tournament and team_id = team_ids[i];
      end if;
    end loop;

    for gname in select distinct group_name from public.tournament_teams where tournament_id = p_tournament order by 1 loop
      select array_agg(team_id order by coalesce(seed,999), created_at) into v_teams
        from public.tournament_teams where tournament_id = p_tournament and group_name = gname;
      for r in select * from public.fn_round_robin(v_teams) loop
        insert into public.matches (tournament_id, stage, group_name, round, home_team_id, away_team_id, kickoff_at, venue, created_by)
        values (p_tournament, 'group', gname, r.round, r.home_team, r.away_team,
                v_start + ((r.round - 1) * interval '7 days'), t.venue, auth.uid());
        v_count := v_count + 1;
      end loop;
    end loop;

  elsif t.system in ('knockout','cup') then
    v_count := public.fn_build_bracket(p_tournament, team_ids);
  end if;

  insert into public.audit_log(actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'generate_fixtures', 'tournaments', p_tournament,
          jsonb_build_object('system', t.system, 'matches', v_count));

  return jsonb_build_object('matches_created', v_count, 'system', t.system);
end $$;

-- Groups -> knockout: qualify top N per group and build the bracket.
create or replace function public.fn_advance_from_groups(p_tournament uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t record; gname text; s record; qualified uuid[] := array[]::uuid[]; v_count int;
begin
  select * into t from public.tournaments where id = p_tournament;
  if t is null then raise exception 'tournament not found'; end if;
  if not (public.is_admin() or t.organizer_id = auth.uid()) then raise exception 'not allowed' using errcode='42501'; end if;
  if t.system <> 'groups_knockout' then raise exception 'tournament is not groups+knockout'; end if;
  if exists (select 1 from public.matches where tournament_id = p_tournament and stage <> 'group') then
    raise exception 'knockout stage already created';
  end if;

  for gname in select distinct group_name from public.tournament_teams where tournament_id = p_tournament order by 1 loop
    for s in select * from public.get_standings(p_tournament, gname) where pos <= coalesce(t.advance_per_group, 2) loop
      qualified := qualified || s.team_id;
    end loop;
  end loop;

  if coalesce(array_length(qualified,1),0) < 2 then
    raise exception 'not enough qualified teams: approve group results first';
  end if;

  v_count := public.fn_build_bracket(p_tournament, qualified);
  insert into public.audit_log(actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'advance_from_groups', 'tournaments', p_tournament, jsonb_build_object('matches', v_count));
  return jsonb_build_object('matches_created', v_count, 'qualified', array_length(qualified,1));
end $$;

grant execute on function public.fn_generate_fixtures(uuid, timestamptz) to authenticated;
grant execute on function public.fn_advance_from_groups(uuid) to authenticated;
grant execute on function public.fn_advance_winner(uuid) to authenticated;
grant execute on function public.fn_round_robin(uuid[]) to anon, authenticated;
grant execute on function public.fn_seed_order(int) to anon, authenticated;
