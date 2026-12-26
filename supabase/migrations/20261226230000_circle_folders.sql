-- A circle's projects look like folders of one's own (an icon and a colour), can be changed, and tasks move between them.

alter table public.circle_projects
  add column icon text check (char_length(icon) <= 40),
  add column color text check (color ~* '^#[0-9a-f]{6}$');

-- Everyone in the circle changes a project, like its tasks. Deleting it stays with its maker and the circle's owner.
grant insert (icon, color), update (name, icon, color) on public.circle_projects to authenticated;
create policy "members change" on public.circle_projects for update to authenticated
  using (circle_id in (select public.my_circle_ids())) with check (circle_id in (select public.my_circle_ids()));

-- To a project of the same circle only: the foreign key holds both ids.
grant update (project_id) on public.circle_tasks to authenticated;

-- As before, and 200 tasks in a project also when one is moved into it.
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
  -- Given to someone who left while this phone was offline: the task is kept, without them.
  if new.assignee_id is not null and not exists (
    select 1 from public.circle_members where circle_id = new.circle_id and user_id = new.assignee_id
  ) then new.assignee_id := null; end if;
  return new;
end $$;

-- As before, with the icon and the colour.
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
        'id', p.id, 'name', p.name, 'icon', p.icon, 'color', p.color, 'madeBy', p.made_by, 'at', p.at,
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
