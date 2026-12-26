-- The rest of what the app keeps: the Pact, the plan of each day, day ratings, weekly reviews, deep work,
-- achievements and the ledger. Same rules as the tables of the first migration.

create table public.pacts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null, -- 'now' for the running one, '<started>|<ended>|<n>' for one that ended
  level integer, started_at text, deadline text, ended_at text, outcome text,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

create table public.intents (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  day text, label text, completed boolean, source_type text, source_id text, created_at bigint,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

create table public.day_ratings (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null, -- the day
  rating text,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

create table public.weekly_reviews (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null, -- the week
  content text, mood text, ended_on text, created_at bigint,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

create table public.deep_work_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  started_at bigint, ended_at bigint, duration_ms bigint, intent text, target_id text, reflection text, rating text,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

create table public.achievements (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  unlocked_at bigint,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

create table public.stakes (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  kind text, content text, done boolean, source_id text, created_at bigint, done_at bigint,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

do $$
declare t text;
begin
  foreach t in array array['pacts', 'intents', 'day_ratings', 'weekly_reviews', 'deep_work_sessions', 'achievements', 'stakes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "read own rows" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "add own rows" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "change own rows" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "delete own rows" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create index on public.%I (user_id, seq)', t);
    execute format('create trigger stamp_sync_row before insert or update on public.%I for each row execute function public.stamp_sync_row()', t);
  end loop;
end $$;
