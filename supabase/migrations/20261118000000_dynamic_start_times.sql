-- =============================================================================
-- 009 — Dynamic start times and travel buffer around in-person sessions.
--
-- - The fixed 30-minute grid is replaced by start times computed from the free time:
--   get_available_starts returns every bookable start (aligned on 15 minutes) with the
--   longest session that fits there, per mode. The booking page shows starts 30 minutes
--   apart within each free stretch, so the schedule restarts right after a session.
-- - app_settings.travel_buffer_minutes (default 15): an in-person session must be separated
--   by that much from any other session (online or in person). Two online sessions may touch.
-- - book_sessions and reschedule_session check every session with the same rule
--   (session_range_bookable), under one global lock: two simultaneous bookings by different
--   parents cannot both squeeze into the same buffer.
-- - slot_step_minutes is dropped (no more grid), with free_slot_cells, session_range_modes
--   and get_available_slots.
-- Existing sessions are kept as is, even if they do not respect the new buffer.
-- =============================================================================

alter table public.app_settings
  add column travel_buffer_minutes integer not null default 15
  check (travel_buffer_minutes between 0 and 60);

-- -----------------------------------------------------------------------------
-- Internal: free time for one local day and one mode, as a multirange.
-- Availability rules offering the mode, minus blocks, minus other sessions (widened by the
-- travel buffer when either side is in person), minus everything before the minimum notice.
-- p_ignore_session: the session being moved may overlap its own old time.
-- -----------------------------------------------------------------------------
create or replace function public.free_ranges(
  p_day             date,
  p_mode            public.session_mode,
  p_ignore_session  uuid default null
)
returns tstzmultirange
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (
    select * from public.app_settings where id
  ),
  day_window as (
    select
      (p_day::timestamp at time zone 'America/Toronto') - interval '1 day'       as w_from,
      ((p_day + 1)::timestamp at time zone 'America/Toronto') + interval '1 day' as w_to
  )
  select
    coalesce((
      select range_agg(tstzrange(
        (p_day + r.start_time) at time zone 'America/Toronto',
        (p_day + r.end_time) at time zone 'America/Toronto',
        '[)'))
      from public.availability_rules r
      where r.weekday = extract(isodow from p_day)
        and p_day >= r.valid_from
        and (r.valid_until is null or p_day <= r.valid_until)
        and p_mode = any (r.allowed_modes)
    ), '{}'::tstzmultirange)
    - coalesce((
      select range_agg(tstzrange(b.starts_at, b.ends_at, '[)'))
      from public.availability_blocks b, day_window w
      where b.ends_at > w.w_from and b.starts_at < w.w_to
    ), '{}'::tstzmultirange)
    - coalesce((
      select range_agg(tstzrange(
        s.starts_at - make_interval(mins => case when s.mode = 'in_person' or p_mode = 'in_person' then cfg.travel_buffer_minutes else 0 end),
        s.ends_at   + make_interval(mins => case when s.mode = 'in_person' or p_mode = 'in_person' then cfg.travel_buffer_minutes else 0 end),
        '[)'))
      from public.sessions s, day_window w
      where s.status <> 'cancelled'
        and (p_ignore_session is null or s.id <> p_ignore_session)
        and s.ends_at > w.w_from and s.starts_at < w.w_to
    ), '{}'::tstzmultirange)
    - tstzmultirange(tstzrange(null, now() + make_interval(hours => cfg.booking_min_notice_hours), '[)'))
  from cfg;
$$;

-- -----------------------------------------------------------------------------
-- Internal: can [p_start, p_start + p_minutes) be booked in p_mode?
-- Duration 1 h to 3 h in 30-minute steps, start on a quarter hour, inside the horizon,
-- and entirely inside the free time of that day.
-- -----------------------------------------------------------------------------
create or replace function public.session_range_bookable(
  p_start           timestamptz,
  p_minutes         integer,
  p_mode            public.session_mode,
  p_ignore_session  uuid default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_day      date := (p_start at time zone 'America/Toronto')::date;
  v_today    date := (now() at time zone 'America/Toronto')::date;
  v_horizon  integer;
begin
  if p_start is null or p_mode is null
     or p_minutes is null or p_minutes not between 60 and 180 or p_minutes % 30 <> 0 then
    return false;
  end if;

  if extract(epoch from p_start)::bigint % 900 <> 0 then
    return false;
  end if;

  select booking_horizon_days into v_horizon from public.app_settings where id;
  if not found or v_day < v_today or v_day > v_today + v_horizon then
    return false;
  end if;

  return public.free_ranges(v_day, p_mode, p_ignore_session)
         @> tstzrange(p_start, p_start + make_interval(mins => p_minutes), '[)');
end;
$$;

-- -----------------------------------------------------------------------------
-- Public: bookable starts between two local dates (times and lengths only, never who
-- booked what). For each quarter-hour start, the longest session that fits there, per mode
-- (0 = that mode is not possible). p_ignore_session is honoured only for the caller's own
-- session (or any session for the admin): it lets a parent move a session onto its own time.
-- -----------------------------------------------------------------------------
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
      and (s.parent_id = (select auth.uid()) or public.is_admin())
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

-- -----------------------------------------------------------------------------
-- Public: book one or more sessions at once (all or nothing), daily limit, travel buffer.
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
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_student
  from public.students
  where id = p_student_id and parent_id = v_uid and archived_at is null;
  if not found then
    raise exception 'STUDENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  select session_price_cents, daily_limit_minutes into v_price, v_limit from public.app_settings where id;
  if not found then
    raise exception 'SETTINGS_MISSING' using errcode = 'P0001';
  end if;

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

    begin
      insert into public.sessions (student_id, parent_id, starts_at, ends_at, mode, price_cents, parent_message)
      values (
        v_student.id, v_uid, v_start, v_start + make_interval(mins => v_minutes),
        v_mode, round(v_price * v_minutes / 60.0)::integer, nullif(btrim(p_parent_message), '')
      )
      returning * into v_session;
    exception when exclusion_violation then
      raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
    end;

    -- Daily limit per parent (all children), counted after the insert so sessions
    -- earlier in this same request are included. Raising rolls back the whole booking.
    if public.parent_day_minutes(v_uid, v_start, null) > v_limit then
      raise exception 'DAILY_LIMIT_EXCEEDED' using errcode = 'P0001';
    end if;

    return next v_session;
  end loop;

  return;
end;
$$;

-- -----------------------------------------------------------------------------
-- Public: reschedule (duration preserved, daily limit for parents, travel buffer).
-- -----------------------------------------------------------------------------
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
  if not found or (v_session.parent_id <> v_uid and not v_admin) then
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

-- -----------------------------------------------------------------------------
-- The 30-minute grid is gone.
-- -----------------------------------------------------------------------------
drop function public.get_available_slots(date, date);
drop function public.session_range_modes(timestamptz, integer, uuid);
drop function public.free_slot_cells(date, date, uuid);
alter table public.app_settings drop column slot_step_minutes;

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke execute on function public.free_ranges(date, public.session_mode, uuid)                       from public, anon, authenticated;
revoke execute on function public.session_range_bookable(timestamptz, integer, public.session_mode, uuid) from public, anon, authenticated;
revoke execute on function public.get_available_starts(date, date, uuid)                             from public, anon;
revoke execute on function public.book_sessions(uuid, jsonb, text)                                   from public, anon;
revoke execute on function public.reschedule_session(uuid, timestamptz, public.session_mode)         from public, anon;

grant execute on function public.get_available_starts(date, date, uuid)                              to authenticated;
grant execute on function public.book_sessions(uuid, jsonb, text)                                    to authenticated;
grant execute on function public.reschedule_session(uuid, timestamptz, public.session_mode)          to authenticated;
