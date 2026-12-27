-- Tools for the tasks of a shared project: where it stands, when it is due, how much it matters, notes, steps,
-- and separators that split a project into parts. All of it is optional: an older app still reads and writes
-- tasks as before, and what it writes leaves these columns as they were.

-- ─── SEPARATORS ───
create table public.circle_sections (
  id uuid primary key,
  circle_id uuid not null,
  project_id uuid not null,
  name text not null check (char_length(name) <= 40 and btrim(name) <> ''),
  at bigint not null,
  unique (id, project_id),
  foreign key (project_id, circle_id) references public.circle_projects (id, circle_id) on delete cascade
);
create index on public.circle_sections (project_id);

create function public.keep_circle_section() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.at := least(new.at, (extract(epoch from clock_timestamp()) * 1000)::bigint);
  if not exists (select 1 from public.circle_sections where id = new.id)
    and (select count(*) from public.circle_sections where project_id = new.project_id) >= 20 then
    raise exception 'too_many_sections' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger keep_circle_section before insert on public.circle_sections for each row execute function public.keep_circle_section();

-- ─── WHAT A TASK SAYS ───
-- No status is "to do". Done is the tick (done_at), not a status. A separator that goes takes nobody's task with it.
alter table public.circle_tasks
  add column status text check (status in ('doing', 'blocked')),
  add column blocked_note text check (char_length(blocked_note) <= 120),
  add column due_on date,
  add column priority text check (priority = 'high'),
  add column notes text check (char_length(notes) <= 1000),
  add column steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 30 and octet_length(steps::text) <= 8000),
  add column section_id uuid,
  add foreign key (section_id, project_id) references public.circle_sections (id, project_id) on delete set null (section_id);
create index on public.circle_tasks (section_id);

-- As before, and a task that moves to another project leaves its separator behind.
create or replace function public.keep_circle_task() returns trigger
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
  elsif new.project_id <> old.project_id and (select count(*) from public.circle_tasks where project_id = new.project_id) >= 200 then
    raise exception 'too_many_tasks' using errcode = 'check_violation';
  elsif old.done_at is not null and new.done_at is not null then
    -- Ticked by two people: it stays with the first. (done_by empties when they leave.)
    new.done_at := old.done_at;
  elsif new.done_at is distinct from old.done_at then
    -- `least` alone would skip the null of a tick taken back.
    new.done_at := case when new.done_at is not null then least(new.done_at, v_now) end;
    new.done_by := case when new.done_at is not null then auth.uid() end;
  end if;
  if tg_op = 'UPDATE' and new.project_id <> old.project_id and new.section_id is not distinct from old.section_id then new.section_id := null; end if;
  -- Given to someone who left while this phone was offline: the task is kept, without them.
  if new.assignee_id is not null and not exists (
    select 1 from public.circle_members where circle_id = new.circle_id and user_id = new.assignee_id
  ) then new.assignee_id := null; end if;
  return new;
end $$;

-- ─── ACCESS ───
-- Like the tasks: everyone in the circle adds, renames and removes a separator.
alter table public.circle_sections enable row level security;
revoke all on public.circle_sections from anon, authenticated;
grant select, delete on public.circle_sections to authenticated;
grant insert (id, circle_id, project_id, name, at) on public.circle_sections to authenticated;
grant update (name) on public.circle_sections to authenticated;
create policy "members read" on public.circle_sections for select to authenticated using (circle_id in (select public.my_circle_ids()));
create policy "members add" on public.circle_sections for insert to authenticated with check (circle_id in (select public.my_circle_ids()));
create policy "members change" on public.circle_sections for update to authenticated
  using (circle_id in (select public.my_circle_ids())) with check (circle_id in (select public.my_circle_ids()));
create policy "members remove" on public.circle_sections for delete to authenticated using (circle_id in (select public.my_circle_ids()));

grant insert (section_id) on public.circle_tasks to authenticated;
grant update (status, blocked_note, due_on, priority, notes, steps, section_id) on public.circle_tasks to authenticated;

create trigger tell_circle_added after insert on public.circle_sections referencing new table as changed for each statement execute function public.tell_circle();
create trigger tell_circle_changed after update on public.circle_sections referencing new table as changed for each statement execute function public.tell_circle();
create trigger tell_circle_removed after delete on public.circle_sections referencing old table as changed for each statement execute function public.tell_circle();

revoke execute on function public.keep_circle_section() from public, anon, authenticated;

-- As before, with what a task says and the separators of a project.
create or replace function public.circle_feed() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'title', c.title, 'days', c.days, 'startsOn', c.starts_on, 'code', c.code, 'ownerId', c.owner_id, 'mode', c.mode, 'kind', c.kind,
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
        'id', p.id, 'name', p.name, 'icon', p.icon, 'color', p.color, 'madeBy', p.made_by, 'at', p.at,
        'sections', (
          select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'at', s.at) order by s.at, s.id), '[]')
          from public.circle_sections s where s.project_id = p.id
        ),
        'tasks', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', t.id, 'body', t.body, 'assigneeId', t.assignee_id, 'at', t.at, 'doneAt', t.done_at, 'doneBy', t.done_by, 'turnedAt', t.turned_at,
            'status', t.status, 'blockedNote', t.blocked_note, 'dueOn', t.due_on, 'priority', t.priority, 'notes', t.notes, 'steps', t.steps, 'sectionId', t.section_id
          ) order by t.at, t.id), '[]')
          from public.circle_tasks t where t.project_id = p.id
        )
      ) order by p.at desc, p.id), '[]')
      from public.circle_projects p where p.circle_id = c.id
    )
  ) order by c.created_at desc), '[]')
  from public.circles c
$$;
