-- Circles: a challenge a few people keep together. Unlike the tables before, a row here is read by others:
-- everyone in a circle sees its members, check-ins and messages, and nobody outside sees anything.
-- The server's copy is the main one; the phone keeps the last it saw and a queue (lib/circles).
-- Days are each person's own calendar days. A check-in made offline may arrive days later and still counts for its day.

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) <= 60 and btrim(title) <> ''),
  days integer not null check (days between 1 and 365),
  starts_on date not null,
  code text not null unique,
  created_at bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint
);
create index on public.circles (owner_id);

-- The name is a copy: a profile itself is only readable by its owner.
create table public.circle_members (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) <= 80 and btrim(name) <> ''),
  joined_on date not null,
  joined_at bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  primary key (circle_id, user_id)
);
create index on public.circle_members (user_id);

-- Whoever leaves takes their check-ins and messages along.
create table public.circle_checkins (
  circle_id uuid not null,
  user_id uuid not null,
  day date not null,
  at bigint not null,
  primary key (circle_id, user_id, day),
  foreign key (circle_id, user_id) references public.circle_members (circle_id, user_id) on delete cascade
);

create table public.circle_messages (
  id uuid primary key, -- made by the phone, so a message sent twice is stored once
  circle_id uuid not null,
  user_id uuid not null,
  body text not null check (char_length(body) <= 280 and btrim(body) <> ''),
  at bigint not null,
  foreign key (circle_id, user_id) references public.circle_members (circle_id, user_id) on delete cascade
);
create index on public.circle_messages (circle_id, at desc);
create index on public.circle_messages (circle_id, user_id);

-- The circles of whoever asks. Runs with the owner's rights, or the rule of circle_members would ask itself.
create function public.my_circle_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select circle_id from public.circle_members where user_id = (select auth.uid())
$$;

-- A phone whose clock runs ahead must not stand on top of the log forever.
create function public.clamp_circle_time() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.at := least(new.at, (extract(epoch from clock_timestamp()) * 1000)::bigint);
  return new;
end $$;
create trigger clamp_circle_time before insert on public.circle_checkins for each row execute function public.clamp_circle_time();
create trigger clamp_circle_time before insert on public.circle_messages for each row execute function public.clamp_circle_time();

-- ─── STARTING AND JOINING ───
-- Only through these two: membership is never written directly. The messages of the errors are keys the app knows.

create function public.create_circle(p_title text, p_days integer, p_today date, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_id uuid;
  v_code text;
begin
  if p_today not between current_date - 1 and current_date + 1 then raise exception 'wrong_date'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_me::text, 1));
  if (select count(*) from public.circle_members where user_id = v_me) >= 20 then raise exception 'too_many_circles'; end if;
  -- Eight letters and digits without the ones that look alike: 31^8, too many to guess.
  select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + get_byte(b, i) % 31, 1), '')
    into v_code from extensions.gen_random_bytes(8) b, generate_series(0, 7) i;
  insert into public.circles (owner_id, title, days, starts_on, code)
    values (v_me, btrim(p_title), p_days, p_today, v_code) returning id into v_id;
  insert into public.circle_members (circle_id, user_id, name, joined_on) values (v_id, v_me, btrim(p_name), p_today);
  return v_id;
end $$;

create function public.join_circle(p_code text, p_today date, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_circle public.circles;
begin
  if p_today not between current_date - 1 and current_date + 1 then raise exception 'wrong_date'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_me::text, 1));
  -- Locked, so two people can't both take the last place.
  select * into v_circle from public.circles where code = p_code for update;
  if v_circle.id is null then raise exception 'no_such_circle'; end if;
  if exists (select 1 from public.circle_members where circle_id = v_circle.id and user_id = v_me) then return v_circle.id; end if;
  if p_today >= v_circle.starts_on + v_circle.days then raise exception 'circle_over'; end if;
  if (select count(*) from public.circle_members where circle_id = v_circle.id) >= 20 then raise exception 'circle_full'; end if;
  if (select count(*) from public.circle_members where user_id = v_me) >= 20 then raise exception 'too_many_circles'; end if;
  insert into public.circle_members (circle_id, user_id, name, joined_on)
    values (v_circle.id, v_me, btrim(p_name), greatest(p_today, v_circle.starts_on));
  return v_circle.id;
end $$;

-- ─── ACCESS ───
do $$
declare t text;
begin
  foreach t in array array['circles', 'circle_members', 'circle_checkins', 'circle_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant update (name) on public.circle_members to authenticated;
grant insert on public.circle_checkins, public.circle_messages to authenticated;
revoke delete on public.circle_messages from authenticated;

create policy "members read" on public.circles for select to authenticated using (id in (select public.my_circle_ids()));
create policy "members read" on public.circle_members for select to authenticated using (circle_id in (select public.my_circle_ids()));
create policy "members read" on public.circle_checkins for select to authenticated using (circle_id in (select public.my_circle_ids()));
create policy "members read" on public.circle_messages for select to authenticated using (circle_id in (select public.my_circle_ids()));

create policy "owner deletes" on public.circles for delete to authenticated using ((select auth.uid()) = owner_id);

create policy "change own name" on public.circle_members for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- The owner deletes the circle instead, or it would be left without anyone who can.
create policy "leave" on public.circle_members for delete to authenticated
  using ((select auth.uid()) = user_id and not exists (select 1 from public.circles c where c.id = circle_id and c.owner_id = user_id));

create policy "check in" on public.circle_checkins for insert to authenticated with check (
  (select auth.uid()) = user_id
  and day <= current_date + 1
  and exists (
    select 1 from public.circles c join public.circle_members m on m.circle_id = c.id
    where c.id = circle_checkins.circle_id and m.user_id = circle_checkins.user_id and day >= m.joined_on and day < c.starts_on + c.days
  )
);
create policy "take back" on public.circle_checkins for delete to authenticated using ((select auth.uid()) = user_id);

create policy "write" on public.circle_messages for insert to authenticated
  with check ((select auth.uid()) = user_id and circle_id in (select public.my_circle_ids()));

-- ─── READING ───
-- Everything the screen shows in one answer. Checks are {day: when}; the last 100 messages.
create function public.circle_feed() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'title', c.title, 'days', c.days, 'startsOn', c.starts_on, 'code', c.code, 'ownerId', c.owner_id,
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.user_id, 'name', m.name, 'joinedOn', m.joined_on, 'joinedAt', m.joined_at,
        'checks', (select coalesce(jsonb_object_agg(k.day, k.at), '{}') from public.circle_checkins k where k.circle_id = m.circle_id and k.user_id = m.user_id)
      ) order by m.joined_at, m.user_id), '[]')
      from public.circle_members m where m.circle_id = c.id
    ),
    'messages', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'userId', s.user_id, 'body', s.body, 'at', s.at) order by s.at, s.id), '[]')
      from (select * from public.circle_messages g where g.circle_id = c.id order by g.at desc limit 100) s
    )
  ) order by c.created_at desc), '[]')
  from public.circles c
$$;

-- ─── NEWS ───
-- "Something changed" to the phones that have the circle open; they read the feed again. It carries no data,
-- and the table changes themselves are not published: Realtime sends deletions to everyone.
create function public.tell_circle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'circle:' || circle_id, true) from (select distinct circle_id from changed) c;
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['circle_members', 'circle_checkins', 'circle_messages'] loop
    execute format('create trigger tell_circle_added after insert on public.%I referencing new table as changed for each statement execute function public.tell_circle()', t);
    execute format('create trigger tell_circle_removed after delete on public.%I referencing old table as changed for each statement execute function public.tell_circle()', t);
  end loop;
end $$;
create trigger tell_circle_changed after update on public.circle_members referencing new table as changed for each statement execute function public.tell_circle();

create policy "members hear their circles" on realtime.messages for select to authenticated using (
  extension = 'broadcast' and (select realtime.topic()) in (select 'circle:' || id from public.my_circle_ids() id)
);

revoke execute on function public.my_circle_ids(), public.create_circle(text, integer, date, text), public.join_circle(text, date, text), public.circle_feed(), public.clamp_circle_time(), public.tell_circle() from public, anon, authenticated;
grant execute on function public.my_circle_ids(), public.create_circle(text, integer, date, text), public.join_circle(text, date, text), public.circle_feed() to authenticated;
