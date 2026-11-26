-- ============================================================================
-- TeachPro security fixes
-- Run once in Supabase -> SQL Editor. Safe to re-run.
-- Run AFTER supabase_schema.sql (and after the older add-*.sql / fix-*.sql
-- files, if you use them). It replaces the weak policies and functions.
--
-- Fixes:
--   1. Learners could write their own progress/certificate rows directly.
--   2. Learners could re-enable their own disabled account.
--   3. Admin permissions were only enforced in the UI, not in the database.
--   4. Avatar bucket accepted any file type/size.
--   5. Weak passwords accepted; password reset did not sign out old sessions.
--   6. Admin-account functions were callable by signed-out visitors
--      (they already refused, but they shouldn't be reachable at all).
--
-- BEFORE running, look for records that may already have been forged
-- (run these separately, read-only):
--
--   -- certificates marked issued without an admin issuing them
--   select * from certificate_requests where status = 'issued' and issued_by is null;
--
--   -- completed courses whose lessons are not all marked done
--   select e.* from enrollments e
--   where e.completed
--     and (select count(*) from lessons l where l.course_id = e.course_id)
--       > (select count(*) from lessons l
--          where l.course_id = e.course_id
--            and l.id::text = any(coalesce(e.completed_lesson_ids, '{}')));
--
--   -- learners who are unexpectedly enabled/disabled: review manually.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- Helper: does this admin hold ANY of the given permissions?
-- (Super admins implicitly hold all of them via admin_permissions().)
-- ----------------------------------------------------------------------------
create or replace function public.admin_has_any(uid uuid, perms text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.admin_permissions(uid) && perms, false);
$$;


-- ----------------------------------------------------------------------------
-- 1 + 2. LEARNERS
-- Before: "for all using (auth.uid() = id)" -> a learner could change ANY
-- column on their own row (including is_disabled) and delete it.
-- ----------------------------------------------------------------------------
drop policy if exists "Learners manage own profile" on learners;
drop policy if exists "Learners view own profile" on learners;
drop policy if exists "Learners create own profile" on learners;
drop policy if exists "Learners update own profile" on learners;

create policy "Learners view own profile" on learners
  for select using (auth.uid() = id);

create policy "Learners create own profile" on learners
  for insert with check (auth.uid() = id and is_disabled = false);

create policy "Learners update own profile" on learners
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Column protection: only a super admin (or the SQL editor / server-side
-- code, where auth.uid() is null) may change these.
create or replace function public.protect_learner_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_super_admin(auth.uid()) then
    if new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.is_disabled is distinct from old.is_disabled
       or new.created_at is distinct from old.created_at then
      raise exception 'You are not allowed to change that field.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists learners_protect_columns on learners;
create trigger learners_protect_columns
  before update on learners
  for each row execute function public.protect_learner_columns();


-- ----------------------------------------------------------------------------
-- 1. ENROLLMENTS
-- Learners keep read/insert/update on their own row (the app stores lesson
-- progress and quiz answers there), but can no longer touch the columns that
-- decide completion. Those change only through submit_final_assessment().
-- ----------------------------------------------------------------------------
drop policy if exists "Learners manage own enrollments" on enrollments;
drop policy if exists "Learners view own enrollments" on enrollments;
drop policy if exists "Learners create own enrollments" on enrollments;
drop policy if exists "Learners update own enrollments" on enrollments;

create policy "Learners view own enrollments" on enrollments
  for select using (auth.uid() = learner_id);

create policy "Learners create own enrollments" on enrollments
  for insert with check (
    auth.uid() = learner_id
    and completed is not true
    and completed_at is null
    and final_score is null
    and coalesce(failed_attempts, 0) = 0
  );

create policy "Learners update own enrollments" on enrollments
  for update using (auth.uid() = learner_id) with check (auth.uid() = learner_id);

-- Inside a SECURITY DEFINER function current_user is the function owner, so
-- submit_final_assessment() passes; direct API calls run as 'authenticated'.
create or replace function public.protect_enrollment_columns()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.learner_id is distinct from old.learner_id
       or new.course_id is distinct from old.course_id
       or new.completed is distinct from old.completed
       or new.completed_at is distinct from old.completed_at
       or new.final_score is distinct from old.final_score
       or new.failed_attempts is distinct from old.failed_attempts then
      raise exception 'Course completion can only be recorded by submitting the final assessment.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enrollments_protect_columns on enrollments;
create trigger enrollments_protect_columns
  before update on enrollments
  for each row execute function public.protect_enrollment_columns();


-- ----------------------------------------------------------------------------
-- 1. SERVER-SIDE FINAL ASSESSMENT
-- The server scores the answers; the client can no longer report a score.
-- Requires every lesson of the course to be marked complete first.
-- p_answers: { "<question-id>": <chosen option index>, ... }
-- ----------------------------------------------------------------------------
create or replace function public.submit_final_assessment(p_course_id text, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  enr enrollments%rowtype;
  lesson_total int;
  lesson_done int;
  q_total int;
  q_correct int;
  v_score int;
  v_passed boolean;
begin
  if uid is null then
    raise exception 'Please sign in.';
  end if;
  if exists (select 1 from learners where id = uid and is_disabled) then
    raise exception 'This account has been disabled.';
  end if;

  select * into enr from enrollments where learner_id = uid and course_id = p_course_id;
  if not found then
    raise exception 'You are not enrolled in this course.';
  end if;

  select count(*) into lesson_total from lessons where course_id = p_course_id;
  select count(*) into lesson_done
  from lessons l
  where l.course_id = p_course_id
    and l.id::text = any (coalesce(enr.completed_lesson_ids, '{}'));
  if lesson_done < lesson_total then
    raise exception 'Complete all lessons before taking the final assessment.';
  end if;

  select count(*),
         count(*) filter (
           where jsonb_typeof(p_answers -> q.id::text) = 'number'
             and (p_answers ->> q.id::text)::numeric = q.correct_index
         )
    into q_total, q_correct
  from final_assessment_questions q
  where q.course_id = p_course_id;

  if q_total = 0 then
    raise exception 'This course has no final assessment yet.';
  end if;

  v_score := round(q_correct * 100.0 / q_total);
  v_passed := v_score >= 70;

  if v_passed then
    update enrollments
    set completed = true,
        completed_at = coalesce(completed_at, now()),
        final_score = v_score,
        failed_attempts = 0
    where id = enr.id;
  else
    update enrollments
    set failed_attempts = coalesce(failed_attempts, 0) + 1,
        final_score = case when completed then final_score else v_score end
    where id = enr.id;
  end if;

  return jsonb_build_object('score', v_score, 'passed', v_passed);
end;
$$;

revoke execute on function public.submit_final_assessment(text, jsonb) from public, anon;
grant execute on function public.submit_final_assessment(text, jsonb) to authenticated;


-- ----------------------------------------------------------------------------
-- 1. CERTIFICATE REQUESTS
-- Learners may create a PENDING request for a course they have completed.
-- Only admins with the 'certificates' permission can issue one.
-- ----------------------------------------------------------------------------
drop policy if exists "Learners manage own certificate requests" on certificate_requests;
drop policy if exists "Learners view own certificate requests" on certificate_requests;
drop policy if exists "Learners request own certificates" on certificate_requests;

create policy "Learners view own certificate requests" on certificate_requests
  for select using (auth.uid() = learner_id);

create policy "Learners request own certificates" on certificate_requests
  for insert with check (
    auth.uid() = learner_id
    and status = 'pending'
    and certificate_url is null
    and issued_at is null
    and issued_by is null
    and exists (
      select 1 from enrollments e
      where e.learner_id = auth.uid()
        and e.course_id = certificate_requests.course_id
        and e.completed = true
    )
  );


-- ----------------------------------------------------------------------------
-- 3. ADMIN PERMISSIONS ENFORCED IN THE DATABASE
-- Previously any admin row could read everything and update any certificate
-- request, whatever its 'permissions' array said.
-- ----------------------------------------------------------------------------
drop policy if exists "Admins can view all learners" on learners;
create policy "Admins can view all learners" on learners
  for select using (public.admin_has_any(auth.uid(), array['certificates', 'users', 'analytics']));

drop policy if exists "Admins can view all enrollments" on enrollments;
create policy "Admins can view all enrollments" on enrollments
  for select using (public.admin_has_any(auth.uid(), array['certificates', 'users', 'analytics']));

drop policy if exists "Admins can view all cert requests" on certificate_requests;
create policy "Admins can view all cert requests" on certificate_requests
  for select using (public.admin_has_any(auth.uid(), array['certificates', 'analytics']));

drop policy if exists "Admins can update cert requests" on certificate_requests;
create policy "Admins can update cert requests" on certificate_requests
  for update
  using (public.admin_has_any(auth.uid(), array['certificates']))
  with check (public.admin_has_any(auth.uid(), array['certificates']));


-- ----------------------------------------------------------------------------
-- 4. AVATAR BUCKET: JPEG/PNG/WebP only, max 500 KB
-- (the app compresses photos to under 300 KB before upload)
-- ----------------------------------------------------------------------------
update storage.buckets
set file_size_limit = 512000,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'avatars';


-- ----------------------------------------------------------------------------
-- 5. PASSWORD RESET: minimum length, session invalidation, rate limit kept
-- (replaces the versions in add-reset-rate-limit.sql / fix-search-path.sql)
-- ----------------------------------------------------------------------------
create table if not exists password_reset_attempts (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  attempted_at timestamptz not null default now()
);
alter table password_reset_attempts enable row level security;

drop function if exists public.verify_reset_identity(text, int);
drop function if exists public.reset_learner_password(text, int, text);

create or replace function public.verify_reset_identity(p_phone text, p_birth_year int)
returns text -- 'match' | 'no_match' | 'rate_limited'
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  normalized text := regexp_replace(p_phone, '\D', '', 'g');
  recent_count int;
begin
  delete from password_reset_attempts where attempted_at < now() - interval '7 days';
  insert into password_reset_attempts (phone) values (normalized);

  select count(*) into recent_count
  from password_reset_attempts
  where phone = normalized and attempted_at > now() - interval '24 hours';

  if recent_count > 2 then
    return 'rate_limited';
  end if;

  if exists (
    select 1 from learners
    where regexp_replace(phone, '\D', '', 'g') = normalized
      and date_of_birth is not null
      and extract(year from date_of_birth)::int = p_birth_year
  ) then
    return 'match';
  end if;
  return 'no_match';
end;
$$;

create or replace function public.reset_learner_password(
  p_phone text,
  p_birth_year int,
  p_new_password text
)
returns text -- 'success' | 'no_match' | 'rate_limited' | 'weak_password'
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  normalized text := regexp_replace(p_phone, '\D', '', 'g');
  recent_count int;
  target_id uuid;
begin
  if p_new_password is null or length(p_new_password) < 8 then
    return 'weak_password';
  end if;

  insert into password_reset_attempts (phone) values (normalized);

  select count(*) into recent_count
  from password_reset_attempts
  where phone = normalized and attempted_at > now() - interval '24 hours';

  if recent_count > 2 then
    return 'rate_limited';
  end if;

  select id into target_id from learners
  where regexp_replace(phone, '\D', '', 'g') = normalized
    and date_of_birth is not null
    and extract(year from date_of_birth)::int = p_birth_year
  limit 1;

  if target_id is null then
    return 'no_match';
  end if;

  update auth.users
  set encrypted_password = crypt(p_new_password, gen_salt('bf')), updated_at = now()
  where id = target_id;

  -- Sign out every existing session (and its refresh tokens) for this account.
  delete from auth.sessions where user_id = target_id;

  return 'success';
end;
$$;

grant execute on function public.verify_reset_identity(text, int) to anon, authenticated;
grant execute on function public.reset_learner_password(text, int, text) to anon, authenticated;


-- ----------------------------------------------------------------------------
-- 5 + 6. ADMIN ACCOUNT FUNCTIONS
-- Require an 8+ character password and a plausible email, and remove access
-- for signed-out visitors entirely.
-- ----------------------------------------------------------------------------
create or replace function public.create_admin_account(
  p_full_name text,
  p_email text,
  p_password text,
  p_role text,
  p_permissions text[]
)
returns uuid
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  new_user_id uuid := gen_random_uuid();
begin
  if not public.is_super_admin(auth.uid()) then
    raise exception 'Only a super admin can create admin accounts.';
  end if;

  if p_role not in ('admin', 'super_admin') then
    raise exception 'Invalid role: %', p_role;
  end if;

  if p_password is null or length(p_password) < 8 then
    raise exception 'Password must be at least 8 characters.';
  end if;

  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address.';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, email_change,
    email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', new_user_id, 'authenticated', 'authenticated',
    lower(trim(p_email)), crypt(p_password, gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}', '{}',
    now(), now(), '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider,
    last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), new_user_id, new_user_id::text,
    jsonb_build_object('sub', new_user_id::text, 'email', lower(trim(p_email)), 'email_verified', true),
    'email', now(), now(), now()
  );

  insert into public.admins (id, full_name, email, role, permissions, created_by)
  values (new_user_id, p_full_name, lower(trim(p_email)), p_role, p_permissions, auth.uid());

  return new_user_id;
end;
$$;

revoke execute on function public.create_admin_account(text, text, text, text, text[]) from public, anon;
grant execute on function public.create_admin_account(text, text, text, text, text[]) to authenticated;

revoke execute on function public.remove_admin_account(uuid) from public, anon;
grant execute on function public.remove_admin_account(uuid) to authenticated;

-- ============================================================================
-- Done. Still to do by hand (not possible in SQL):
--   * Change the password of any account that was created by the old seed
--     block in supabase_schema.sql (Dashboard -> Authentication -> Users).
--   * Dashboard -> Authentication -> Policies/Providers: set the minimum
--     password length to 8 so sign-up matches the new client check.
-- ============================================================================
