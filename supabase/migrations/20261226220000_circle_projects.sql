-- Group projects, and the two ways a circle shows its progress.
-- A project belongs to a circle: its people share the tasks, give them to each other and tick them.

-- 'team': one bar, filled by everyone. 'each': a bar per person. The check-ins are the same.
alter table public.circles add column mode text not null default 'team' check (mode in ('team', 'each'));

drop function public.create_circle(text, integer, date, text);
create function public.create_circle(p_title text, p_days integer, p_today date, p_name text, p_mode text default 'team') returns uuid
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
  insert into public.circles (owner_id, title, days, starts_on, code, mode)
    values (v_me, btrim(p_title), p_days, p_today, v_code, p_mode) returning id into v_id;
  insert into public.circle_members (circle_id, user_id, name, joined_on) values (v_id, v_me, btrim(p_name), p_today);
  return v_id;
end $$;

-- ─── TABLES ───
-- The ids are made by the phone, so what is sent twice is stored once. Whoever leaves takes only their
-- name along: the project, its tasks and what is done stay with the others.
create table public.circle_projects (
  id uuid primary key,
  circle_id uuid not null references public.circles (id) on delete cascade,
  name text not null check (char_length(name) <= 60 and btrim(name) <> ''),
  made_by uuid default auth.uid(),
  at bigint not null,
  unique (id, circle_id),
  foreign key (circle_id, made_by) references public.circle_members (circle_id, user_id) on delete set null (made_by)
);
create index on public.circle_projects (circle_id, made_by);

create table public.circle_tasks (
  id uuid primary key,
  circle_id uuid not null,
  project_id uuid not null,
  body text not null check (char_length(body) <= 200 and btrim(body) <> ''),
  assignee_id uuid, -- nobody in particular when empty
  at bigint not null,
  done_at bigint,
  done_by uuid,
  turned_at bigint not null default 0, -- when it was last ticked or taken back: the newest wins, not the last to arrive
  foreign key (project_id, circle_id) references public.circle_projects (id, circle_id) on delete cascade,
  foreign key (circle_id, assignee_id) references public.circle_members (circle_id, user_id) on delete set null (assignee_id),
  foreign key (circle_id, done_by) references public.circle_members (circle_id, user_id) on delete set null (done_by)
);
create index on public.circle_tasks (project_id);
create index on public.circle_tasks (circle_id, assignee_id);
create index on public.circle_tasks (circle_id, done_by);

-- The limits are check_violations: the app drops what it sent instead of trying forever.
create function public.keep_circle_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.at := least(new.at, (extract(epoch from clock_timestamp()) * 1000)::bigint);
  if not exists (select 1 from public.circle_projects where id = new.id)
    and (select count(*) from public.circle_projects where circle_id = new.circle_id) >= 20 then
    raise exception 'too_many_projects' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger keep_circle_project before insert on public.circle_projects for each row execute function public.keep_circle_project();

create function public.keep_circle_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_now bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  new.at := least(new.at, v_now);
  new.turned_at := least(new.turned_at, v_now);
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.circle_tasks where id = new.id)
      and (select count(*) from public.circle_tasks where project_id = new.project_id) >= 200 then
      raise exception 'too_many_tasks' using errcode = 'check_violation';
    end if;
  elsif old.done_at is not null and new.done_at is not null then
    -- Ticked by two people: it stays with the first. (done_by empties when they leave.)
    new.done_at := old.done_at;
  elsif new.done_at is distinct from old.done_at then
    -- `least` alone would skip the null of a tick taken back.
    new.done_at := case when new.done_at is not null then least(new.done_at, v_now) end;
    new.done_by := case when new.done_at is not null then auth.uid() end;
  end if;
  -- Given to someone who left while this phone was offline: the task is kept, without them.
  if new.assignee_id is not null and not exists (
    select 1 from public.circle_members where circle_id = new.circle_id and user_id = new.assignee_id
  ) then new.assignee_id := null; end if;
  return new;
end $$;
create trigger keep_circle_task before insert or update on public.circle_tasks for each row execute function public.keep_circle_task();

-- ─── ACCESS ───
-- Everyone in the circle adds, gives, ticks and removes tasks. A project goes only by its maker or the circle's owner.
do $$
declare t text;
begin
  foreach t in array array['circle_projects', 'circle_tasks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, delete on public.%I to authenticated', t);
    execute format('create policy "members read" on public.%I for select to authenticated using (circle_id in (select public.my_circle_ids()))', t);
  end loop;
end $$;
grant insert (id, circle_id, name, at) on public.circle_projects to authenticated;
grant insert (id, circle_id, project_id, body, assignee_id, at) on public.circle_tasks to authenticated;
grant update (body, assignee_id, done_at, turned_at) on public.circle_tasks to authenticated;

create policy "members add" on public.circle_projects for insert to authenticated
  with check (made_by = (select auth.uid()) and circle_id in (select public.my_circle_ids()));
create policy "maker or owner deletes" on public.circle_projects for delete to authenticated using (
  circle_id in (select public.my_circle_ids())
  and (made_by = (select auth.uid()) or exists (select 1 from public.circles c where c.id = circle_id and c.owner_id = (select auth.uid())))
);

create policy "members add" on public.circle_tasks for insert to authenticated with check (circle_id in (select public.my_circle_ids()));
create policy "members change" on public.circle_tasks for update to authenticated
  using (circle_id in (select public.my_circle_ids())) with check (circle_id in (select public.my_circle_ids()));
create policy "members remove" on public.circle_tasks for delete to authenticated using (circle_id in (select public.my_circle_ids()));

-- ─── READING ───
-- The same one answer for both tabs, now with the mode and the projects.
create or replace function public.circle_feed() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'title', c.title, 'days', c.days, 'startsOn', c.starts_on, 'code', c.code, 'ownerId', c.owner_id, 'mode', c.mode,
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
    ),
    'projects', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'madeBy', p.made_by, 'at', p.at,
        'tasks', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', t.id, 'body', t.body, 'assigneeId', t.assignee_id, 'at', t.at, 'doneAt', t.done_at, 'doneBy', t.done_by, 'turnedAt', t.turned_at
          ) order by t.at, t.id), '[]')
          from public.circle_tasks t where t.project_id = p.id
        )
      ) order by p.at desc, p.id), '[]')
      from public.circle_projects p where p.circle_id = c.id
    )
  ) order by c.created_at desc), '[]')
  from public.circles c
$$;

-- ─── NEWS ───
-- Told on the same private channel as the rest of the circle, without any content.
do $$
declare t text;
begin
  foreach t in array array['circle_projects', 'circle_tasks'] loop
    execute format('create trigger tell_circle_added after insert on public.%I referencing new table as changed for each statement execute function public.tell_circle()', t);
    execute format('create trigger tell_circle_changed after update on public.%I referencing new table as changed for each statement execute function public.tell_circle()', t);
    execute format('create trigger tell_circle_removed after delete on public.%I referencing old table as changed for each statement execute function public.tell_circle()', t);
  end loop;
end $$;

revoke execute on function public.create_circle(text, integer, date, text, text), public.keep_circle_project(), public.keep_circle_task() from public, anon, authenticated;
grant execute on function public.create_circle(text, integer, date, text, text) to authenticated;
