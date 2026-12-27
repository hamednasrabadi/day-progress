-- Circles made in Tasks: a place for shared projects, with its own people and code and without a daily challenge.
-- What is there already stays what it was. An older app still makes and joins circles as before.

alter table public.circles add column kind text not null default 'habit' check (kind in ('habit', 'tasks'));

-- As before, with the kind. One for tasks has no end: its days are only there because the column asks for them.
drop function public.create_circle(text, integer, date, text, text);
create function public.create_circle(p_title text, p_days integer, p_today date, p_name text, p_mode text default 'team', p_kind text default 'habit') returns uuid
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
  insert into public.circles (owner_id, title, days, starts_on, code, mode, kind)
    values (v_me, btrim(p_title), p_days, p_today, v_code, p_mode, p_kind) returning id into v_id;
  insert into public.circle_members (circle_id, user_id, name, joined_on) values (v_id, v_me, btrim(p_name), p_today);
  return v_id;
end $$;
revoke execute on function public.create_circle(text, integer, date, text, text, text) from public, anon, authenticated;
grant execute on function public.create_circle(text, integer, date, text, text, text) to authenticated;

-- As before, but one for tasks can be joined for as long as it is there.
create or replace function public.join_circle(p_code text, p_today date, p_name text) returns uuid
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
  if v_circle.kind = 'habit' and p_today >= v_circle.starts_on + v_circle.days then raise exception 'circle_over'; end if;
  if (select count(*) from public.circle_members where circle_id = v_circle.id) >= 20 then raise exception 'circle_full'; end if;
  if (select count(*) from public.circle_members where user_id = v_me) >= 20 then raise exception 'too_many_circles'; end if;
  insert into public.circle_members (circle_id, user_id, name, joined_on)
    values (v_circle.id, v_me, btrim(p_name), greatest(p_today, v_circle.starts_on));
  return v_circle.id;
end $$;

-- As before, with the kind.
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
