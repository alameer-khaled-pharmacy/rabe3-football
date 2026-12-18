-- Goal alerts: a score change in a followed team's match.
alter table public.notification_queue drop constraint if exists notification_queue_kind_check;
alter table public.notification_queue
  add constraint notification_queue_kind_check check (kind in ('match_reminder','match_result','goal'));

-- Called by the sync job when a match score changes.
create or replace function public.fn_enqueue_goal(p_match_id text)
returns int language plpgsql security definer set search_path = public as $$
declare m record; n int := 0;
begin
  select * into m from public.ext_matches where id = p_match_id;
  if m is null or m.home_score is null or m.away_score is null then return 0; end if;
  if m.status not in ('IN_PLAY','PAUSED','FINISHED','LIVE') then return 0; end if;

  with ins as (
    insert into public.notification_queue (user_id, kind, match_id, title, body, scheduled_for)
    select p.user_id, 'goal', m.id || ':' || m.home_score || '-' || m.away_score,
           'هدف! ' || m.home_team_name || ' ' || m.home_score || ' - ' || m.away_score || ' ' || m.away_team_name,
           m.competition_name || coalesce(' · جولة ' || m.matchday, ''),
           now()
      from public.user_prefs p
     where (p.favorite_team_id = m.home_team_id or p.favorite_team_id = m.away_team_id)
       and p.notify_goal
    on conflict (user_id, kind, match_id) do nothing
    returning 1
  )
  select count(*) into n from ins;
  return n;
end $$;

grant execute on function public.fn_enqueue_goal(text) to authenticated;
