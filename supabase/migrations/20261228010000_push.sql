-- Push for circles: a phone that signs in leaves its push token here, and a task given to someone else
-- reaches that person's phones through Expo's push service even when the app is closed. Additive: an older app
-- keeps working, and with no token saved nothing is sent.
create extension if not exists pg_net with schema extensions;

create table if not exists public.device_tokens (
  token text primary key check (token ~ '^(Expo|Exponent)PushToken\[.+\]$' and length(token) < 200),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('android', 'ios')),
  lang text not null default 'en' check (lang in ('en', 'fa')),
  at bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create index if not exists device_tokens_user on public.device_tokens(user_id);
alter table public.device_tokens enable row level security;
revoke all on public.device_tokens from anon, authenticated;
grant select on public.device_tokens to authenticated;
drop policy if exists device_tokens_own on public.device_tokens;
create policy device_tokens_own on public.device_tokens for select to authenticated using (user_id = auth.uid());

-- A token belongs to one phone, so it moves to whoever signs in on it.
create or replace function public.save_device_token(p_token text, p_platform text, p_lang text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into device_tokens(token, user_id, platform, lang) values (p_token, auth.uid(), p_platform, p_lang)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, lang = excluded.lang,
    at = (extract(epoch from now()) * 1000)::bigint;
end $$;

create or replace function public.drop_device_token(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from device_tokens where token = p_token and user_id = auth.uid();
$$;
revoke all on function public.save_device_token(text, text, text), public.drop_device_token(text) from public, anon;
grant execute on function public.save_device_token(text, text, text), public.drop_device_token(text) to authenticated;

-- A task given to someone else, when it is added or when its assignee changes.
create or replace function public.push_task_given()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  actor uuid := auth.uid();
  circle_title text;
  messages jsonb;
begin
  if new.assignee_id is null or new.done_at is not null then return new; end if;
  if tg_op = 'UPDATE' and old.assignee_id is not distinct from new.assignee_id then return new; end if;
  if new.assignee_id = actor then return new; end if;
  select title into circle_title from circles where id = new.circle_id;
  select jsonb_agg(jsonb_build_object(
    'to', token,
    'title', left(new.body, 120),
    'body', case lang when 'fa' then 'به تو سپرده شد، ' else 'Given to you · ' end || coalesce(circle_title, ''),
    'data', jsonb_build_object('id', 'given_' || new.id || '_' || (extract(epoch from clock_timestamp()) * 1000)::bigint),
    'channelId', 'task-reminders', 'sound', 'default', 'priority', 'high'))
  into messages from device_tokens where user_id = new.assignee_id;
  if messages is not null then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := messages,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
  end if;
  return new;
exception when others then
  return new; -- a push that cannot be sent never stops a task from being saved
end $$;
revoke all on function public.push_task_given() from public, anon, authenticated;

drop trigger if exists push_task_given on public.circle_tasks;
create trigger push_task_given after insert or update of assignee_id on public.circle_tasks
  for each row execute function public.push_task_given();
