-- Run this in the Supabase SQL editor once.
-- The app uses the anon key. Row level security is what keeps each book private.
-- Do not put the service role key in Vercel or in this repo.

create table if not exists public.ledgers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rev bigint not null default 1 check (rev > 0),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.ledgers enable row level security;

grant select, insert, update on public.ledgers to authenticated;

drop policy if exists "ledgers_select_own" on public.ledgers;
create policy "ledgers_select_own"
  on public.ledgers
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "ledgers_insert_own" on public.ledgers;
create policy "ledgers_insert_own"
  on public.ledgers
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "ledgers_update_own" on public.ledgers;
create policy "ledgers_update_own"
  on public.ledgers
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

do $$
begin
  alter publication supabase_realtime add table public.ledgers;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
