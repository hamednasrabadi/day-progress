-- The profile (name and avatar colour) becomes a synced row like all the others, so it works offline and
-- the newest change wins. One row per person, with the id 'me'. The app writes it once there is something
-- to say; an empty row made at sign-up would only stand in the way of a name already on the phone.

drop trigger create_profile on auth.users;
drop function public.create_profile();

alter table public.profiles
  drop constraint profiles_pkey,
  add column id text not null default 'me',
  add column avatar_color text,
  add column updated_at bigint,
  add column extra jsonb not null default '{}',
  add column changed_at bigint not null default 0,
  add column deleted boolean not null default false,
  add column seq bigint not null default nextval('public.sync_seq'),
  add primary key (user_id, id);

create index on public.profiles (user_id, seq);
create trigger stamp_sync_row before insert or update on public.profiles for each row execute function public.stamp_sync_row();
