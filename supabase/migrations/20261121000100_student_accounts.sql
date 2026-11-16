-- =============================================================================
-- 013 — Student accounts (requires 20261121000000_student_role.sql, run first).
--
-- A parent invites their child (students.email): the child creates their own account and
-- claims the invitation. The account (profiles.role = 'student') is linked through
-- students.user_id and sees ONLY that child's rows: profile, sessions, published reports,
-- documents, exams. The child books, moves and cancels (free window only) their own
-- sessions; sessions stay billed to the parent (parent_id). Only the parent can accept a
-- late-cancellation fee. The parent can revoke the access at any time.
--
-- Invitations: a random token is emailed to the child; only its SHA-256 is stored.
-- Everything goes through SECURITY DEFINER RPCs (no service role for user actions).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Link a child profile to a student account
-- -----------------------------------------------------------------------------
alter table public.students
  -- References auth.users (not profiles) so embeds like students → parent:profiles stay unambiguous.
  add column user_id uuid unique references auth.users (id) on delete set null;

-- Parents keep editing their children, but never user_id (only the RPCs below set it).
revoke insert, update on public.students from authenticated;
grant insert (id, parent_id, first_name, last_name, grade_level, math_track, subjects, school, email,
              difficulties, goals, archived_at)
  on public.students to authenticated;
grant update (first_name, last_name, grade_level, math_track, subjects, school, email,
              difficulties, goals, archived_at)
  on public.students to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Helpers (used by RLS policies and RPCs)
-- -----------------------------------------------------------------------------
-- The child profile linked to the signed-in student account, or null.
create or replace function public.my_student_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.students where user_id = (select auth.uid());
$$;

-- The parent of the signed-in student account, or null.
create or replace function public.my_student_parent_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select parent_id from public.students where user_id = (select auth.uid());
$$;

-- Contact and address of the family: the parent themself, or the parent of a student account.
create or replace function public.my_family()
returns table (parent_id uuid, full_name text, email text, phone text, address text, postal_code text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.email, p.phone, p.address, p.postal_code
  from public.profiles p
  where p.id = coalesce(public.my_student_parent_id(), (select auth.uid()))
    and p.role in ('parent', 'admin');
$$;

-- True for a student account.
create or replace function public.is_student()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'student');
$$;

revoke execute on function public.my_student_id()        from public, anon;
revoke execute on function public.my_student_parent_id() from public, anon;
revoke execute on function public.my_family()            from public, anon;
revoke execute on function public.is_student()           from public, anon;
grant execute on function public.my_student_id()         to authenticated;
grant execute on function public.my_student_parent_id()  to authenticated;
grant execute on function public.my_family()             to authenticated;
grant execute on function public.is_student()            to authenticated;

-- -----------------------------------------------------------------------------
-- 3. What a student account can see and do (added to the existing parent/admin policies)
-- -----------------------------------------------------------------------------
create policy "students: student reads self"
  on public.students for select to authenticated
  using (user_id = (select auth.uid()));

-- A student account never acts as a parent (no children of its own, so no own sessions,
-- documents or exams either: those all require one of its children).
create policy "students: student accounts cannot add children"
  on public.students as restrictive for insert to authenticated
  with check (not (select public.is_student()));

create policy "sessions: student reads own"
  on public.sessions for select to authenticated
  using (student_id = (select public.my_student_id()));

create policy "session_reports: student reads published own"
  on public.session_reports for select to authenticated
  using (
    published_at is not null
    and exists (
      select 1 from public.sessions s
      where s.id = session_reports.session_id
        and s.student_id = (select public.my_student_id())
    )
  );

create policy "exams: student reads own"
  on public.exams for select to authenticated
  using (student_id = (select public.my_student_id()));

create policy "exams: student inserts own"
  on public.exams for insert to authenticated
  with check (student_id = (select public.my_student_id()) and parent_id = (select public.my_student_parent_id()));

create policy "exams: student updates own"
  on public.exams for update to authenticated
  using (student_id = (select public.my_student_id()))
  with check (student_id = (select public.my_student_id()) and parent_id = (select public.my_student_parent_id()));

create policy "exams: student deletes own"
  on public.exams for delete to authenticated
  using (student_id = (select public.my_student_id()));

create policy "documents: student reads own"
  on public.documents for select to authenticated
  using (student_id = (select public.my_student_id()));

create policy "documents: student inserts own"
  on public.documents for insert to authenticated
  with check (student_id = (select public.my_student_id()) and parent_id = (select public.my_student_parent_id()));

create policy "documents: student deletes own"
  on public.documents for delete to authenticated
  using (student_id = (select public.my_student_id()));

-- Storage: <parent_id>/<student_id>/<file>, the student's own folder inside the family folder.
create policy "documents bucket: student upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select public.my_student_parent_id())::text
    and (storage.foldername(name))[2] = (select public.my_student_id())::text
    and exists (
      select 1 from public.students s
      where s.user_id = (select auth.uid()) and s.archived_at is null
    )
  );

create policy "documents bucket: student read own"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select public.my_student_parent_id())::text
    and (storage.foldername(name))[2] = (select public.my_student_id())::text
  );

create policy "documents bucket: student delete own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select public.my_student_parent_id())::text
    and (storage.foldername(name))[2] = (select public.my_student_id())::text
  );

-- -----------------------------------------------------------------------------
-- 4. Invitations
-- -----------------------------------------------------------------------------
create table public.student_invites (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references public.students (id) on delete cascade,
  email        text not null check (char_length(email) <= 320),
  token_hash   text not null unique,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '14 days',
  accepted_at  timestamptz
);

create index student_invites_student_idx on public.student_invites (student_id, created_at desc);

alter table public.student_invites enable row level security;

create policy "student_invites: parent or admin reads"
  on public.student_invites for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.students s where s.id = student_invites.student_id and s.parent_id = (select auth.uid()))
  );

revoke all on public.student_invites from anon;
revoke insert, update, delete on public.student_invites from authenticated;

-- Creates a fresh invitation for a child (replacing pending ones) and returns the token,
-- which the server emails to students.email. The parent (or the admin) only.
create or replace function public.create_student_invite(p_student_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_student  public.students;
  v_token    text;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_student from public.students
  where id = p_student_id and archived_at is null
    and (parent_id = v_uid or public.is_admin());
  if not found then
    raise exception 'STUDENT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_student.email is null then
    raise exception 'STUDENT_EMAIL_MISSING' using errcode = 'P0001';
  end if;
  if v_student.user_id is not null then
    raise exception 'STUDENT_ALREADY_LINKED' using errcode = 'P0001';
  end if;

  delete from public.student_invites where student_id = p_student_id and accepted_at is null;

  -- 244 random bits (two v4 UUIDs), hex.
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

  insert into public.student_invites (student_id, email, token_hash)
  values (p_student_id, lower(v_student.email), encode(sha256(convert_to(v_token, 'UTF8')), 'hex'));

  return v_token;
end;
$$;

-- What the invitation page may show to whoever holds the token (also signed out).
create or replace function public.get_student_invite(p_token text)
returns table (student_first_name text, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.first_name, i.email
  from public.student_invites i
  join public.students s on s.id = i.student_id
  where i.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    and i.accepted_at is null
    and i.expires_at > now()
    and s.user_id is null
    and s.archived_at is null;
$$;

-- The signed-in account (same email as the invitation, brand new and empty) becomes the
-- child's student account.
create or replace function public.claim_student_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_invite   public.student_invites;
  v_profile  public.profiles;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_invite from public.student_invites
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    and accepted_at is null and expires_at > now()
  for update;
  if not found then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found or lower(v_profile.email) <> v_invite.email then
    raise exception 'INVITE_EMAIL_MISMATCH' using errcode = 'P0001';
  end if;

  -- Only an empty parent account can become a student account.
  if v_profile.role <> 'parent'
     or exists (select 1 from public.students where parent_id = v_uid)
     or exists (select 1 from public.sessions where parent_id = v_uid)
     or exists (select 1 from public.students where user_id = v_uid) then
    raise exception 'ACCOUNT_NOT_ELIGIBLE' using errcode = 'P0001';
  end if;

  update public.students set user_id = v_uid
  where id = v_invite.student_id and user_id is null and archived_at is null;
  if not found then
    raise exception 'INVITE_INVALID' using errcode = 'P0001';
  end if;

  update public.profiles set role = 'student' where id = v_uid;
  update public.student_invites set accepted_at = now() where id = v_invite.id;

  return v_invite.student_id;
end;
$$;

-- The parent (or the admin) removes the child's access. The account becomes an empty parent
-- account again (it sees nothing) and pending invitations are deleted.
create or replace function public.revoke_student_access(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_user  uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select user_id into v_user from public.students
  where id = p_student_id and (parent_id = v_uid or public.is_admin())
  for update;
  if not found then
    raise exception 'STUDENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  update public.students set user_id = null where id = p_student_id;
  if v_user is not null then
    update public.profiles set role = 'parent' where id = v_user and role = 'student';
  end if;
  delete from public.student_invites where student_id = p_student_id and accepted_at is null;
end;
$$;

revoke execute on function public.create_student_invite(uuid)  from public, anon;
revoke execute on function public.get_student_invite(text)     from public;
revoke execute on function public.claim_student_invite(text)   from public, anon;
revoke execute on function public.revoke_student_access(uuid)  from public, anon;
grant execute on function public.create_student_invite(uuid)   to authenticated;
grant execute on function public.get_student_invite(text)      to anon, authenticated;
grant execute on function public.claim_student_invite(text)    to authenticated;
grant execute on function public.revoke_student_access(uuid)   to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Booking RPCs: a student account acts for its own child profile
-- -----------------------------------------------------------------------------
create or replace function public.book_sessions(
  p_student_id      uuid,
  p_sessions        jsonb,
  p_parent_message  text default null
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_student  public.students;
  v_price    integer;
  v_item     jsonb;
  v_start    timestamptz;
  v_minutes  integer;
  v_mode     public.session_mode;
  v_other    public.session_mode;
  v_session  public.sessions;
  v_limit    integer;
  v_fee      integer;
  v_free     text[];
  v_address  text;
  v_postal   text;
  v_travel   integer;
  v_parent   uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_student
  from public.students
  where id = p_student_id and (parent_id = v_uid or user_id = v_uid) and archived_at is null;
  if not found then
    raise exception 'STUDENT_NOT_FOUND' using errcode = 'P0002';
  end if;
  -- A student books for themself: the session belongs to (and is billed to) their parent.
  v_parent := v_student.parent_id;

  select session_price_cents, daily_limit_minutes, travel_fee_cents, travel_fee_free_prefixes
  into v_price, v_limit, v_fee, v_free
  from public.app_settings where id;
  if not found then
    raise exception 'SETTINGS_MISSING' using errcode = 'P0001';
  end if;

  -- In-person sessions happen at the family's address (the parent's profile).
  select nullif(btrim(address), ''), postal_code into v_address, v_postal
  from public.profiles where id = v_parent;

  -- One booking at a time for the whole schedule: the travel buffer involves other parents'
  -- sessions, which the exclusion constraint alone does not cover. Volume is tiny.
  perform pg_advisory_xact_lock(hashtextextended('public.sessions:booking', 0));

  -- Two separate checks: SQL does not guarantee short-circuit evaluation of OR,
  -- and jsonb_array_length() raises on non-arrays.
  if jsonb_typeof(p_sessions) is distinct from 'array' then
    raise exception 'INVALID_BOOKING' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_sessions) not between 1 and 10 then
    raise exception 'INVALID_BOOKING' using errcode = 'P0001';
  end if;

  for v_item in select value from jsonb_array_elements(p_sessions) loop
    begin
      v_start   := (v_item ->> 'starts_at')::timestamptz;
      v_minutes := (v_item ->> 'duration_minutes')::integer;
      v_mode    := (v_item ->> 'mode')::public.session_mode;
    exception when others then
      raise exception 'INVALID_BOOKING' using errcode = 'P0001';
    end;

    if v_start is null or v_mode is null
       or v_minutes is null or v_minutes not between 60 and 180 or v_minutes % 30 <> 0 then
      raise exception 'INVALID_DURATION' using errcode = 'P0001';
    end if;

    -- Sessions inserted earlier in this loop are visible here, so items of the same
    -- request that overlap or break the travel buffer are rejected too.
    if not public.session_range_bookable(v_start, v_minutes, v_mode, null) then
      v_other := case v_mode when 'online' then 'in_person'::public.session_mode else 'online'::public.session_mode end;
      if public.session_range_bookable(v_start, v_minutes, v_other, null) then
        raise exception 'MODE_NOT_ALLOWED' using errcode = 'P0001';
      end if;
      raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
    end if;

    -- Travel fee per in-person session outside the free postal zones (FSA = 3 first characters).
    v_travel := 0;
    if v_mode = 'in_person' then
      if v_address is null or v_postal is null then
        raise exception 'ADDRESS_REQUIRED' using errcode = 'P0001';
      end if;
      if not (left(v_postal, 3) = any (v_free)) then
        v_travel := v_fee;
      end if;
    end if;

    begin
      insert into public.sessions (
        student_id, parent_id, starts_at, ends_at, mode, price_cents, travel_fee_cents, location, parent_message
      )
      values (
        v_student.id, v_parent, v_start, v_start + make_interval(mins => v_minutes), v_mode,
        round(v_price * v_minutes / 60.0)::integer + v_travel, v_travel,
        case when v_mode = 'in_person' then v_address || ', ' || v_postal end,
        nullif(btrim(p_parent_message), '')
      )
      returning * into v_session;
    exception when exclusion_violation then
      raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
    end;

    -- Daily limit per parent (all children), counted after the insert so sessions
    -- earlier in this same request are included. Raising rolls back the whole booking.
    if public.parent_day_minutes(v_parent, v_start, null) > v_limit then
      raise exception 'DAILY_LIMIT_EXCEEDED' using errcode = 'P0001';
    end if;

    return next v_session;
  end loop;

  return;
end;
$$;

create or replace function public.cancel_session(
  p_session_id        uuid,
  p_reason            text default null,
  p_accept_late_fee   boolean default false
)
returns public.sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_admin    boolean := public.is_admin();
  v_session  public.sessions;
  v_window   integer;
  v_percent  integer;
  v_fee      integer;
  v_student  boolean;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_session from public.sessions where id = p_session_id for update;
  v_student := found and exists (
    select 1 from public.students st where st.id = v_session.student_id and st.user_id = v_uid
  );
  if not found or (v_session.parent_id <> v_uid and not v_student and not v_admin) then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_session.status <> 'booked' then
    raise exception 'SESSION_NOT_CANCELLABLE' using errcode = 'P0001';
  end if;

  select cancellation_window_hours, late_cancellation_fee_percent
  into v_window, v_percent
  from public.app_settings where id;

  if not v_admin then
    -- Once started, a session can no longer be cancelled by the parent.
    if v_session.starts_at <= now() then
      raise exception 'SESSION_NOT_CANCELLABLE' using errcode = 'P0001';
    end if;

    if v_session.starts_at < now() + make_interval(hours => coalesce(v_window, 24)) then
      -- Only the parent (who pays) can accept a late-cancellation fee.
      if v_session.parent_id <> v_uid then
        raise exception 'LATE_CANCELLATION_PARENT_ONLY' using errcode = 'P0001';
      end if;
      if not coalesce(p_accept_late_fee, false) then
        raise exception 'LATE_CANCELLATION_FEE' using errcode = 'P0001';
      end if;
      -- The travel fee is not part of the late fee: no trip happened.
      v_fee := nullif(round((v_session.price_cents - v_session.travel_fee_cents) * coalesce(v_percent, 50) / 100.0)::integer, 0);
    end if;
  end if;

  update public.sessions
  set status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = v_uid,
      cancellation_reason = nullif(btrim(p_reason), ''),
      cancellation_fee_cents = v_fee
  where id = p_session_id
  returning * into v_session;

  return v_session;
end;
$$;

create or replace function public.reschedule_session(
  p_session_id     uuid,
  p_new_starts_at  timestamptz,
  p_mode           public.session_mode default null
)
returns public.sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_admin    boolean := public.is_admin();
  v_session  public.sessions;
  v_window   integer;
  v_minutes  integer;
  v_mode     public.session_mode;
  v_limit    integer;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.sessions:booking', 0));

  select * into v_session from public.sessions where id = p_session_id for update;
  if not found or (
    v_session.parent_id <> v_uid
    and not v_admin
    and not exists (select 1 from public.students st where st.id = v_session.student_id and st.user_id = v_uid)
  ) then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_session.status <> 'booked' then
    raise exception 'SESSION_NOT_RESCHEDULABLE' using errcode = 'P0001';
  end if;

  select cancellation_window_hours, daily_limit_minutes into v_window, v_limit from public.app_settings where id;

  if not v_admin and v_session.starts_at < now() + make_interval(hours => coalesce(v_window, 24)) then
    raise exception 'CANCELLATION_WINDOW_PASSED' using errcode = 'P0001';
  end if;

  v_minutes := (extract(epoch from (v_session.ends_at - v_session.starts_at)) / 60)::integer;
  v_mode := coalesce(p_mode, v_session.mode);

  if not public.session_range_bookable(p_new_starts_at, v_minutes, v_mode, p_session_id) then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end if;

  -- The admin may exceed the daily limit; parents may not.
  if not v_admin
     and public.parent_day_minutes(v_session.parent_id, p_new_starts_at, p_session_id) + v_minutes > v_limit then
    raise exception 'DAILY_LIMIT_EXCEEDED' using errcode = 'P0001';
  end if;

  begin
    update public.sessions
    set starts_at = p_new_starts_at,
        ends_at   = p_new_starts_at + make_interval(mins => v_minutes),
        mode      = v_mode
    where id = p_session_id
    returning * into v_session;
  exception when exclusion_violation then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;

  return v_session;
end;
$$;

create or replace function public.get_available_starts(
  p_from            date,
  p_to              date,
  p_ignore_session  uuid default null
)
returns table (slot_start timestamptz, max_minutes_online integer, max_minutes_in_person integer)
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (
    select * from public.app_settings where id
  ),
  ignored as (
    select s.id
    from public.sessions s
    where s.id = p_ignore_session
      and (s.parent_id = (select auth.uid()) or s.student_id = public.my_student_id() or public.is_admin())
  ),
  days as (
    select gs::date as d
    from cfg, generate_series(
      greatest(p_from, (now() at time zone 'America/Toronto')::date)::timestamp,
      least(p_to, (now() at time zone 'America/Toronto')::date + cfg.booking_horizon_days)::timestamp,
      interval '1 day'
    ) gs
  ),
  stretches as (
    select m, fr
    from days
    cross join unnest(enum_range(null::public.session_mode)) as m
    cross join lateral unnest(public.free_ranges(days.d, m, (select id from ignored))) as fr
    where upper(fr) - lower(fr) >= interval '60 minutes'
  ),
  starts as (
    select
      st.m,
      t,
      least(180, (floor(extract(epoch from (upper(st.fr) - t)) / 1800) * 30)::integer) as max_minutes
    from stretches st
    cross join lateral generate_series(
      to_timestamp(ceil(extract(epoch from lower(st.fr)) / 900) * 900),
      upper(st.fr) - interval '60 minutes',
      interval '15 minutes'
    ) as t
  )
  select
    t,
    coalesce(max(max_minutes) filter (where m = 'online'), 0)::integer,
    coalesce(max(max_minutes) filter (where m = 'in_person'), 0)::integer
  from starts
  group by t
  order by t;
$$;
