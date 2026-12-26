-- One question before a round of the sync: the highest seq of every table. The app reads only the tables that
-- have more than it saw, so an open app without news makes one request a minute and not one for each table.
-- Runs with the rights of whoever asks; each number comes straight from the (user_id, seq) index.
create function public.sync_news() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'projects', (select max(seq) from public.projects where user_id = (select auth.uid())),
    'tasks', (select max(seq) from public.tasks where user_id = (select auth.uid())),
    'habits', (select max(seq) from public.habits where user_id = (select auth.uid())),
    'habit_logs', (select max(seq) from public.habit_logs where user_id = (select auth.uid())),
    'notes', (select max(seq) from public.notes where user_id = (select auth.uid())),
    'challenges', (select max(seq) from public.challenges where user_id = (select auth.uid())),
    'pacts', (select max(seq) from public.pacts where user_id = (select auth.uid())),
    'intents', (select max(seq) from public.intents where user_id = (select auth.uid())),
    'day_ratings', (select max(seq) from public.day_ratings where user_id = (select auth.uid())),
    'weekly_reviews', (select max(seq) from public.weekly_reviews where user_id = (select auth.uid())),
    'deep_work_sessions', (select max(seq) from public.deep_work_sessions where user_id = (select auth.uid())),
    'achievements', (select max(seq) from public.achievements where user_id = (select auth.uid())),
    'stakes', (select max(seq) from public.stakes where user_id = (select auth.uid())),
    'profiles', (select max(seq) from public.profiles where user_id = (select auth.uid())),
    'settings', (select max(seq) from public.settings where user_id = (select auth.uid()))
  )
$$;
revoke execute on function public.sync_news() from public, anon, authenticated;
grant execute on function public.sync_news() to authenticated;
