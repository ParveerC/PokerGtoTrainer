-- Run this once in the Supabase SQL Editor (Project > SQL Editor > New query)
-- to create the table that stores every Preflop Drill decision per account.
-- The app uses it for accuracy by position / hand and for the Leak Drill,
-- which deals the spots you miss most often more frequently.

create table if not exists public.hand_results (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  mode text not null default 'drill',            -- 'drill' | 'leak'
  position text not null,                         -- 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB'
  stack text not null,                            -- '20' | '40' | '100' (bb)
  hand text not null,                             -- hand type, e.g. 'AKs', '77', 'T9o'
  cards text,                                     -- exact hole cards, e.g. 'AhKh'
  action text not null check (action in ('fold', 'raise')),
  correct_action text not null check (correct_action in ('fold', 'raise')),
  is_correct boolean not null
);

create index if not exists hand_results_user_created_idx
  on public.hand_results (user_id, created_at desc);

alter table public.hand_results enable row level security;

create policy "Users can view own hand results"
  on public.hand_results for select
  using (auth.uid() = user_id);

create policy "Users can insert own hand results"
  on public.hand_results for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own hand results"
  on public.hand_results for delete
  using (auth.uid() = user_id);
