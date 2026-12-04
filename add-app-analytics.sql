-- ============================================================
-- APP ANALYTICS: downloads, installs / active users, overall app rating
-- Run this whole file once in the Supabase SQL Editor. Safe to re-run.
-- (Per-course ratings are untouched -- they stay in course_feedback.)
-- Everything here is deliberately small (counters and one row per device
-- or learner) so it stays comfortable on the free plan.
-- ============================================================

-- ---------- 1. Downloads (one row per click on the APK download link) ----------
create table if not exists app_downloads (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  source text not null default 'web'
);

create index if not exists app_downloads_created_at_idx on app_downloads (created_at);

alter table app_downloads enable row level security;

drop policy if exists "Admins can view downloads" on app_downloads;
create policy "Admins can view downloads" on app_downloads
  for select using (public.is_admin(auth.uid()));

-- The /api/download function on Vercel calls this (no login needed there).
create or replace function public.log_app_download(p_source text default 'web')
returns void
language sql
security definer
set search_path = public
as $$
  insert into app_downloads (source)
  values (left(coalesce(nullif(p_source, ''), 'web'), 20));
$$;

revoke all on function public.log_app_download(text) from public;
grant execute on function public.log_app_download(text) to anon, authenticated;

-- ---------- 2. Devices (one row per phone/browser = installs + active users) ----------
create table if not exists app_devices (
  device_id text primary key check (char_length(device_id) between 8 and 64),
  learner_id uuid references learners(id) on delete set null,
  platform text not null default 'web' check (platform in ('android', 'web')),
  app_version text not null default '',
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create index if not exists app_devices_last_seen_idx on app_devices (last_seen);

alter table app_devices enable row level security;

drop policy if exists "Admins can view devices" on app_devices;
create policy "Admins can view devices" on app_devices
  for select using (public.is_admin(auth.uid()));

-- The app calls this (at most once a day per device) after a learner signs in.
-- It runs with elevated rights so a second learner signing in on the same
-- phone simply takes over that device row.
create or replace function public.record_app_open(
  p_device_id text,
  p_platform text,
  p_version text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  if p_device_id is null or char_length(p_device_id) not between 8 and 64 then
    return;
  end if;

  insert into app_devices (device_id, learner_id, platform, app_version)
  values (
    p_device_id,
    (select id from learners where id = auth.uid()),
    case when p_platform = 'android' then 'android' else 'web' end,
    left(coalesce(p_version, ''), 30)
  )
  on conflict (device_id) do update
    set learner_id = (select id from learners where id = auth.uid()),
        platform = excluded.platform,
        app_version = excluded.app_version,
        last_seen = now();
end;
$$;

revoke all on function public.record_app_open(text, text, text) from public;
grant execute on function public.record_app_open(text, text, text) to authenticated;

-- ---------- 3. Overall app rating (one row per learner) ----------
create table if not exists app_ratings (
  learner_id uuid primary key references learners(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists app_ratings_updated_at_idx on app_ratings (updated_at desc);

alter table app_ratings enable row level security;

-- Learners can read and change only their own rating of the app.
drop policy if exists "Learners manage own app rating" on app_ratings;
create policy "Learners manage own app rating" on app_ratings
  for all
  using (auth.uid() = learner_id)
  with check (auth.uid() = learner_id);

drop policy if exists "Admins can view all app ratings" on app_ratings;
create policy "Admins can view all app ratings" on app_ratings
  for select using (public.is_admin(auth.uid()));

-- ---------- 4. Admin summary (Admin > Analytics > App Overview) ----------
create or replace function public.admin_app_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not allowed';
  end if;

  select jsonb_build_object(
    'downloads_total', (select count(*) from app_downloads),
    'downloads_30d', (select count(*) from app_downloads where created_at >= now() - interval '30 days'),
    'installs_android', (select count(*) from app_devices where platform = 'android'),
    'installs_web', (select count(*) from app_devices where platform = 'web'),
    'active_7d', (select count(*) from app_devices where last_seen >= now() - interval '7 days'),
    'active_30d', (select count(*) from app_devices where last_seen >= now() - interval '30 days'),
    -- Opened the app on one day only, and that was more than a day ago.
    'not_returned', (
      select count(*) from app_devices
      where last_seen::date = first_seen::date
        and first_seen < now() - interval '1 day'
    ),
    'rating_count', (select count(*) from app_ratings),
    'rating_avg', (select coalesce(round(avg(rating)::numeric, 2), 0) from app_ratings),
    'rating_breakdown', (
      select jsonb_build_object(
        '1', count(*) filter (where rating = 1),
        '2', count(*) filter (where rating = 2),
        '3', count(*) filter (where rating = 3),
        '4', count(*) filter (where rating = 4),
        '5', count(*) filter (where rating = 5)
      ) from app_ratings
    ),
    'versions', coalesce((
      select jsonb_agg(jsonb_build_object('version', v, 'count', c) order by c desc)
      from (
        select app_version as v, count(*) as c
        from app_devices
        where platform = 'android'
        group by app_version
        order by c desc
        limit 8
      ) t
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_app_stats() from public;
grant execute on function public.admin_app_stats() to authenticated;
