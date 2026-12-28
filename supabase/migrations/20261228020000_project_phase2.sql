-- Phase two of shared projects: comments on a task, a line of what happened, archiving and templates,
-- an order that can be dragged, and people who may only look. All of it is optional: an older app still reads and
-- writes as before and leaves these columns as they were.

-- ─── ROLES ───
-- A member writes; a viewer reads and comments. The owner of a circle is always a member.
alter table public.circle_members add column role text not null default 'member' check (role in ('member', 'viewer'));

create function public.my_writer_circle_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select circle_id from public.circle_members where user_id = (select auth.uid()) and role = 'member'
$$;

create function public.set_member_role(p_circle uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_role not in ('member', 'viewer') then raise exception 'bad_role' using errcode = 'check_violation'; end if;
  if not exists (select 1 from public.circles where id = p_circle and owner_id = (select auth.uid())) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if p_user = (select auth.uid()) then raise exception 'owner_stays' using errcode = 'check_violation'; end if;
  update public.circle_members set role = p_role where circle_id = p_circle and user_id = p_user;
end $$;

-- Writing is for members, not viewers: the policies that said "a member of the circle" now say "a member who writes".
drop policy "members add" on public.circle_projects;
drop policy "members change" on public.circle_projects;
drop policy "maker or owner deletes" on public.circle_projects;
create policy "members add" on public.circle_projects for insert to authenticated
  with check (made_by = (select auth.uid()) and circle_id in (select public.my_writer_circle_ids()));
create policy "members change" on public.circle_projects for update to authenticated
  using (circle_id in (select public.my_writer_circle_ids())) with check (circle_id in (select public.my_writer_circle_ids()));
create policy "maker or owner deletes" on public.circle_projects for delete to authenticated using (
  circle_id in (select public.my_writer_circle_ids())
  and (made_by = (select auth.uid()) or exists (select 1 from public.circles c where c.id = circle_id and c.owner_id = (select auth.uid())))
);
drop policy "members add" on public.circle_tasks;
drop policy "members change" on public.circle_tasks;
drop policy "members remove" on public.circle_tasks;
create policy "members add" on public.circle_tasks for insert to authenticated with check (circle_id in (select public.my_writer_circle_ids()));
create policy "members change" on public.circle_tasks for update to authenticated
  using (circle_id in (select public.my_writer_circle_ids())) with check (circle_id in (select public.my_writer_circle_ids()));
create policy "members remove" on public.circle_tasks for delete to authenticated using (circle_id in (select public.my_writer_circle_ids()));
drop policy "members add" on public.circle_sections;
drop policy "members change" on public.circle_sections;
drop policy "members remove" on public.circle_sections;
create policy "members add" on public.circle_sections for insert to authenticated with check (circle_id in (select public.my_writer_circle_ids()));
create policy "members change" on public.circle_sections for update to authenticated
  using (circle_id in (select public.my_writer_circle_ids())) with check (circle_id in (select public.my_writer_circle_ids()));
create policy "members remove" on public.circle_sections for delete to authenticated using (circle_id in (select public.my_writer_circle_ids()));

-- ─── ARCHIVE AND TEMPLATES ───
-- Empty is a project in use. An archived project is out of the way and out of "given to me"; a template is a project kept to start others from.
alter table public.circle_projects add column state text check (state in ('archived', 'template'));
-- When the server saw it, for the line of what happened: a project filled right after it is made (or copied from another) is not news.
alter table public.circle_projects add column made_at timestamptz not null default now();
grant update (state) on public.circle_projects to authenticated;
-- An archived project no longer counts against the twenty.
create or replace function public.keep_circle_project() returns trigger
language plpgsql security definer set search_path = '' as $f$
begin
  new.at := least(new.at, (extract(epoch from clock_timestamp()) * 1000)::bigint);
  if not exists (select 1 from public.circle_projects where id = new.id)
    and (select count(*) from public.circle_projects where circle_id = new.circle_id and state is distinct from 'archived') >= 20 then
    raise exception 'too_many_projects' using errcode = 'check_violation';
  end if;
  return new;
end $f$;

-- ─── ORDER ───
-- Where a task or a separator stands among the others of its part. Empty: in the order it was made.
alter table public.circle_tasks add column pos double precision;
alter table public.circle_sections add column pos double precision;
grant update (pos) on public.circle_tasks to authenticated;
grant update (pos) on public.circle_sections to authenticated;

-- ─── COMMENTS ───
alter table public.circle_tasks add unique (id, circle_id);
create table public.circle_task_comments (
  id uuid primary key,
  circle_id uuid not null,
  task_id uuid not null,
  user_id uuid not null default auth.uid(),
  body text not null check (char_length(body) <= 500 and btrim(body) <> ''),
  at bigint not null,
  foreign key (task_id, circle_id) references public.circle_tasks (id, circle_id) on delete cascade,
  foreign key (circle_id, user_id) references public.circle_members (circle_id, user_id) on delete cascade
);
create index on public.circle_task_comments (task_id, at);
create index on public.circle_task_comments (circle_id, user_id);

create function public.keep_circle_comment() returns trigger
language plpgsql security definer set search_path = '' as $f$
begin
  new.at := least(new.at, (extract(epoch from clock_timestamp()) * 1000)::bigint);
  if not exists (select 1 from public.circle_task_comments where id = new.id)
    and (select count(*) from public.circle_task_comments where task_id = new.task_id) >= 100 then
    raise exception 'too_many_comments' using errcode = 'check_violation';
  end if;
  return new;
end $f$;
create trigger keep_circle_comment before insert on public.circle_task_comments for each row execute function public.keep_circle_comment();

alter table public.circle_task_comments enable row level security;
revoke all on public.circle_task_comments from anon, authenticated;
grant select, delete on public.circle_task_comments to authenticated;
grant insert (id, circle_id, task_id, body, at) on public.circle_task_comments to authenticated;
create policy "members read" on public.circle_task_comments for select to authenticated using (circle_id in (select public.my_circle_ids()));
-- Viewers comment too. Only your own words go.
create policy "members write" on public.circle_task_comments for insert to authenticated
  with check (user_id = (select auth.uid()) and circle_id in (select public.my_circle_ids()));
create policy "remove own" on public.circle_task_comments for delete to authenticated using (user_id = (select auth.uid()));
create trigger tell_circle_added after insert on public.circle_task_comments referencing new table as changed for each statement execute function public.tell_circle();
create trigger tell_circle_removed after delete on public.circle_task_comments referencing old table as changed for each statement execute function public.tell_circle();

-- ─── WHAT HAPPENED ───
-- Written by the server alone, as the changes are made. Whoever leaves stays in it without a name.
create table public.circle_activity (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null,
  project_id uuid not null,
  task_id uuid,
  user_id uuid,
  other_id uuid,
  kind text not null check (kind in ('added', 'done', 'reopened', 'assigned', 'blocked', 'commented', 'archived', 'restored')),
  body text not null default '',
  at bigint not null,
  foreign key (project_id, circle_id) references public.circle_projects (id, circle_id) on delete cascade,
  foreign key (circle_id, user_id) references public.circle_members (circle_id, user_id) on delete set null (user_id),
  foreign key (circle_id, other_id) references public.circle_members (circle_id, user_id) on delete set null (other_id)
);
create index on public.circle_activity (project_id, at desc);
create index on public.circle_activity (circle_id, user_id);
create index on public.circle_activity (circle_id, other_id);
alter table public.circle_activity enable row level security;
revoke all on public.circle_activity from anon, authenticated;
grant select on public.circle_activity to authenticated;
create policy "members read" on public.circle_activity for select to authenticated using (circle_id in (select public.my_circle_ids()));

create function public.note_circle(p_circle uuid, p_project uuid, p_task uuid, p_kind text, p_body text, p_other uuid) returns void
language plpgsql security definer set search_path = '' as $f$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return; end if;
  insert into public.circle_activity (circle_id, project_id, task_id, user_id, other_id, kind, body, at)
  values (p_circle, p_project, p_task, v_me, p_other, p_kind, left(coalesce(p_body, ''), 80), (extract(epoch from clock_timestamp()) * 1000)::bigint);
  delete from public.circle_activity where project_id = p_project and id not in (
    select id from public.circle_activity where project_id = p_project order by at desc, id limit 100
  );
end $f$;

create function public.log_circle_task() returns trigger
language plpgsql security definer set search_path = '' as $f$
begin
  if tg_op = 'INSERT' then
    if (select made_at from public.circle_projects where id = new.project_id) < now() - interval '2 minutes' then
      perform public.note_circle(new.circle_id, new.project_id, new.id, 'added', new.body, new.assignee_id);
    end if;
  else
    if old.done_at is null and new.done_at is not null then perform public.note_circle(new.circle_id, new.project_id, new.id, 'done', new.body, null);
    elsif old.done_at is not null and new.done_at is null then perform public.note_circle(new.circle_id, new.project_id, new.id, 'reopened', new.body, null); end if;
    if new.assignee_id is not null and new.assignee_id is distinct from old.assignee_id then perform public.note_circle(new.circle_id, new.project_id, new.id, 'assigned', new.body, new.assignee_id); end if;
    if new.status = 'blocked' and old.status is distinct from 'blocked' then perform public.note_circle(new.circle_id, new.project_id, new.id, 'blocked', new.body, null); end if;
  end if;
  return null;
end $f$;
create trigger log_circle_task after insert or update on public.circle_tasks for each row execute function public.log_circle_task();

create function public.log_circle_comment() returns trigger
language plpgsql security definer set search_path = '' as $f$
declare v_task public.circle_tasks;
begin
  select * into v_task from public.circle_tasks where id = new.task_id;
  if found then perform public.note_circle(new.circle_id, v_task.project_id, new.task_id, 'commented', v_task.body, null); end if;
  return null;
end $f$;
create trigger log_circle_comment after insert on public.circle_task_comments for each row execute function public.log_circle_comment();

create function public.log_circle_project() returns trigger
language plpgsql security definer set search_path = '' as $f$
begin
  if new.state = 'archived' and old.state is distinct from 'archived' then perform public.note_circle(new.circle_id, new.id, null, 'archived', new.name, null);
  elsif old.state = 'archived' and new.state is distinct from 'archived' then perform public.note_circle(new.circle_id, new.id, null, 'restored', new.name, null); end if;
  return null;
end $f$;
create trigger log_circle_project after update of state on public.circle_projects for each row execute function public.log_circle_project();

revoke execute on function public.my_writer_circle_ids(), public.set_member_role(uuid, uuid, text), public.keep_circle_comment(), public.note_circle(uuid, uuid, uuid, text, text, uuid),
  public.log_circle_task(), public.log_circle_comment(), public.log_circle_project() from public, anon, authenticated;
grant execute on function public.my_writer_circle_ids(), public.set_member_role(uuid, uuid, text) to authenticated;

-- As before, with the role of each person, comments, the order, the state of a project and what happened in it.
create or replace function public.circle_feed() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'title', c.title, 'days', c.days, 'startsOn', c.starts_on, 'code', c.code, 'ownerId', c.owner_id, 'mode', c.mode, 'kind', c.kind,
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.user_id, 'name', m.name, 'joinedOn', m.joined_on, 'joinedAt', m.joined_at,
        'role', m.role,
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
        'id', p.id, 'name', p.name, 'icon', p.icon, 'color', p.color, 'madeBy', p.made_by, 'at', p.at, 'state', p.state,
        'sections', (
          select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'at', s.at, 'pos', s.pos) order by s.at, s.id), '[]')
          from public.circle_sections s where s.project_id = p.id
        ),
        'activity', (
          select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'userId', a.user_id, 'otherId', a.other_id, 'taskId', a.task_id, 'body', a.body, 'at', a.at) order by a.at desc, a.id), '[]')
          from (select * from public.circle_activity y where y.project_id = p.id order by y.at desc, y.id limit 30) a
        ),
        'tasks', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', t.id, 'body', t.body, 'assigneeId', t.assignee_id, 'at', t.at, 'doneAt', t.done_at, 'doneBy', t.done_by, 'turnedAt', t.turned_at,
            'status', t.status, 'blockedNote', t.blocked_note, 'dueOn', t.due_on, 'priority', t.priority, 'notes', t.notes, 'steps', t.steps, 'sectionId', t.section_id, 'pos', t.pos,
            'comments', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'userId', k.user_id, 'body', k.body, 'at', k.at) order by k.at, k.id), '[]') from public.circle_task_comments k where k.task_id = t.id)
          ) order by t.at, t.id), '[]')
          from public.circle_tasks t where t.project_id = p.id
        )
      ) order by p.at desc, p.id), '[]')
      from public.circle_projects p where p.circle_id = c.id
    )
  ) order by c.created_at desc), '[]')
  from public.circles c
$$;
