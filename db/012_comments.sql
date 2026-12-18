-- 012: fan comments on matches (public read, signed-in write)
create table if not exists public.match_comments (
  id          uuid primary key default gen_random_uuid(),
  match_id    text not null,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  author_name text not null default 'مشجع',
  body        text not null check (char_length(btrim(body)) between 1 and 600),
  created_at  timestamptz not null default now()
);
create index if not exists match_comments_match_idx on public.match_comments (match_id, created_at desc);

alter table public.match_comments enable row level security;

drop policy if exists match_comments_read on public.match_comments;
create policy match_comments_read on public.match_comments for select using (true);

drop policy if exists match_comments_insert on public.match_comments;
create policy match_comments_insert on public.match_comments for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists match_comments_delete on public.match_comments;
create policy match_comments_delete on public.match_comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());
