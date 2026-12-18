-- Notification plumbing: device tokens and an outbound queue.
-- Sending is provider-agnostic: whatever transport we wire later reads pending rows.

create table if not exists public.device_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  platform    text not null check (platform in ('android','web')),
  token       text not null,
  created_at  timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (token)
);

create table if not exists public.notification_queue (
  id            bigserial primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  kind          text not null check (kind in ('match_reminder','match_result')),
  match_id      text not null,
  title         text not null,
  body          text not null,
  scheduled_for timestamptz not null default now(),
  status        text not null default 'pending' check (status in ('pending','sent','failed','skipped')),
  attempts      int not null default 0,
  error         text,
  created_at    timestamptz not null default now(),
  sent_at       timestamptz
);
create unique index if not exists notification_queue_uniq on public.notification_queue (user_id, kind, match_id);
create index if not exists notification_queue_pending_idx on public.notification_queue (status, scheduled_for);

alter table public.device_tokens enable row level security;
alter table public.notification_queue enable row level security;

drop policy if exists device_tokens_own on public.device_tokens;
create policy device_tokens_own on public.device_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists notification_queue_read_own on public.notification_queue;
create policy notification_queue_read_own on public.notification_queue for select to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.device_tokens to authenticated;
grant select on public.notification_queue to authenticated;

-- Enqueue reminders and results for everyone following either team of a match.
create or replace function public.fn_enqueue_match_notifications(p_match_id text)
returns void language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select * into m from public.ext_matches where id = p_match_id;
  if m is null then return; end if;

  -- reminder 30 minutes before kickoff
  if m.status in ('SCHEDULED','TIMED') and m.utc_date > now() then
    insert into public.notification_queue (user_id, kind, match_id, title, body, scheduled_for)
    select p.user_id, 'match_reminder', m.id,
           m.home_team_name || ' × ' || m.away_team_name,
           'الماتش بيبدأ ' || to_char(m.utc_date at time zone 'Africa/Cairo', 'HH24:MI') || ' — ' || m.competition_name,
           greatest(m.utc_date - interval '30 minutes', now())
      from public.user_prefs p
     where (p.favorite_team_id = m.home_team_id or p.favorite_team_id = m.away_team_id)
       and p.notify_match_reminder
    on conflict (user_id, kind, match_id) do nothing;
  end if;

  -- final result once the match is finished
  if m.status = 'FINISHED' and m.home_score is not null and m.away_score is not null then
    insert into public.notification_queue (user_id, kind, match_id, title, body, scheduled_for)
    select p.user_id, 'match_result', m.id,
           'النتيجة النهائية: ' || m.home_team_name || ' ' || m.home_score || ' - ' || m.away_score || ' ' || m.away_team_name,
           m.competition_name,
           now()
      from public.user_prefs p
     where (p.favorite_team_id = m.home_team_id or p.favorite_team_id = m.away_team_id)
       and p.notify_result
    on conflict (user_id, kind, match_id) do nothing;
  end if;
end $$;

grant execute on function public.fn_enqueue_match_notifications(text) to authenticated;
