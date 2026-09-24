-- Run this once in the Supabase SQL Editor (Project > SQL Editor > New query)
-- to create the table that stores each account's lifetime Preflop Drill
-- right/wrong totals.

create table if not exists public.drill_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  hands integer not null default 0,
  correct integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.drill_stats enable row level security;

create policy "Users can view own drill stats"
  on public.drill_stats for select
  using (auth.uid() = user_id);

create policy "Users can insert own drill stats"
  on public.drill_stats for insert
  with check (auth.uid() = user_id);

create policy "Users can update own drill stats"
  on public.drill_stats for update
  using (auth.uid() = user_id);
