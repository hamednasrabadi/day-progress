-- Dawn's cloud copy. The phone stays the main copy (MMKV); these tables hold what it syncs.
--
-- Every synced row works the same way:
--   (user_id, id)  The app's own string id, unique per person.
--   extra          Fields of the app that have no column here. Old and new versions of the app can
--                  share a row without losing each other's fields, and a value that does not fit its
--                  column goes here too, so one odd record can never block a sync.
--   changed_at     When a person made the change, in ms, by the phone's clock. The newest change wins.
--   deleted        A deleted row stays as an empty marker, so other phones learn about it.
--   seq            Set by the server on every write. A phone asks for everything after the last seq
--                  it saw.
-- No check constraints or foreign keys between app records on purpose: the app tolerates a task whose
-- folder is gone, and a refused row would stay on one phone for good.

create sequence public.sync_seq;

create function public.stamp_sync_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- One writer per person at a time. Otherwise a higher seq could become visible before a lower one,
  -- and a phone reading in between would miss the lower one forever.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  -- A phone whose clock runs ahead must not win every later conflict.
  new.changed_at := least(new.changed_at, (extract(epoch from clock_timestamp()) * 1000)::bigint);
  -- An older change arriving late: keep the row as it is.
  if tg_op = 'UPDATE' and new.changed_at < old.changed_at then return null; end if;
  new.seq := nextval('public.sync_seq');
  return new;
end $$;

-- ─── PROFILES ───
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create function public.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger create_profile after insert on auth.users for each row execute function public.create_profile();

-- ─── APP DATA ───
create table public.projects (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name text, color text, icon text, status text, created_at bigint,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

create table public.tasks (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  text text, notes text, completed boolean, status text, priority text,
  project_id text, start_date text, deadline_date text, deadline_time text, recur_type text,
  completed_at bigint, created_at bigint,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

create table public.habits (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  title text, description text, color text, icon text, status text, time_block text,
  target_count integer, unit text, schedule_type text, created_at bigint,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

-- One row per habit and day, so days ticked on two phones add up instead of overwriting each other.
create table public.habit_logs (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null, -- '<habit_id>|<day>'
  habit_id text, day text,
  done integer, rested boolean, skipped boolean, note text,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

-- Photos, voice memos and videos are files on the phone and are not here, nor are old versions of a note.
create table public.notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  title text, content text, group_name text, color text, status text, kind text, mood text,
  is_pinned boolean, is_locked boolean, is_sealed boolean, parent_id text,
  entry_date bigint, created_at bigint, updated_at bigint,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

create table public.challenges (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  title text, description text, color text, unit text, cadence text, dead_state text,
  current_value double precision, target_value double precision,
  deadline_ts bigint, created_at bigint, achieved_at bigint,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

-- One row per setting: preferences, list orders and unlock progress. The id is the setting's name.
create table public.settings (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  value jsonb,
  extra jsonb not null default '{}',
  changed_at bigint not null, deleted boolean not null default false, seq bigint not null,
  primary key (user_id, id)
);

-- ─── ACCESS ───
-- Signed-in people reach their own rows and nothing else. Without a session there is no access at all.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'projects', 'tasks', 'habits', 'habit_logs', 'notes', 'challenges', 'settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "read own rows" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "add own rows" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "change own rows" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "delete own rows" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    if t <> 'profiles' then
      execute format('create index on public.%I (user_id, seq)', t);
      execute format('create trigger stamp_sync_row before insert or update on public.%I for each row execute function public.stamp_sync_row()', t);
    end if;
  end loop;
end $$;

revoke all on sequence public.sync_seq from anon, authenticated;
grant usage on sequence public.sync_seq to authenticated; -- the trigger runs as the person writing
revoke execute on function public.stamp_sync_row(), public.create_profile() from public, anon, authenticated;
