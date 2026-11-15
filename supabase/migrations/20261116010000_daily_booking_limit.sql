-- =============================================================================
-- 004 — Daily booking limit per parent (default 2 h per local day, all children).
--
-- - app_settings.daily_limit_minutes (default 120) holds the limit.
-- - book_sessions rejects a booking that would bring the parent above the limit
--   on any day (DAILY_LIMIT_EXCEEDED). Existing sessions count; cancelled ones don't.
-- - reschedule_session applies the same rule to parents (the admin is exempt).
-- - Per-parent advisory lock: two simultaneous requests cannot both pass the check.
-- Sessions already booked above the limit are kept as is.
-- =============================================================================

alter table public.app_settings
  add column daily_limit_minutes integer not null default 120
  check (daily_limit_minutes between 60 and 600);

-- -----------------------------------------------------------------------------
-- Internal: minutes booked (not cancelled) by a parent on the local day of p_at,
-- optionally ignoring one session (rescheduling).
-- -----------------------------------------------------------------------------
create or replace function public.parent_day_minutes(
  p_parent_id       uuid,
  p_at              timestamptz,
  p_ignore_session  uuid default null
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(extract(epoch from (s.ends_at - s.starts_at)) / 60), 0)::integer
  from public.sessions s
  where s.parent_id = p_parent_id
    and s.status <> 'cancelled'
    and (p_ignore_session is null or s.id <> p_ignore_session)
    and (s.starts_at at time zone 'America/Toronto')::date = (p_at at time zone 'America/Toronto')::date;
$$;

-- -----------------------------------------------------------------------------
-- Public: book one or more sessions at once (all or nothing), with the daily limit.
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
  v_modes    public.session_mode[];
  v_session  public.sessions;
  v_limit    integer;
  v_day_min  integer;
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

  -- Serialize this parent's bookings so two simultaneous requests cannot both pass the daily limit.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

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

    -- Sessions inserted earlier in this loop are visible here, so overlapping
    -- items in the same request are rejected too.
    v_modes := public.session_range_modes(v_start, v_minutes, null);
    if v_modes is null then
      raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
    end if;

    if not (v_mode = any (v_modes)) then
      raise exception 'MODE_NOT_ALLOWED' using errcode = 'P0001';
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
    v_day_min := public.parent_day_minutes(v_uid, v_start, null);
    if v_day_min > v_limit then
      raise exception 'DAILY_LIMIT_EXCEEDED' using errcode = 'P0001';
    end if;

    return next v_session;
  end loop;

  return;
end;
$$;

-- -----------------------------------------------------------------------------
-- Public: reschedule (duration preserved, daily limit for parents).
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
  v_modes    public.session_mode[];
  v_mode     public.session_mode;
  v_limit    integer;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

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

  v_modes := public.session_range_modes(p_new_starts_at, v_minutes, p_session_id);
  if v_modes is null then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end if;

  if not (v_mode = any (v_modes)) then
    raise exception 'MODE_NOT_ALLOWED' using errcode = 'P0001';
  end if;

  -- The admin may exceed the daily limit; parents may not.
  if not v_admin then
    perform pg_advisory_xact_lock(hashtextextended(v_session.parent_id::text, 0));
    if public.parent_day_minutes(v_session.parent_id, p_new_starts_at, p_session_id) + v_minutes > v_limit then
      raise exception 'DAILY_LIMIT_EXCEEDED' using errcode = 'P0001';
    end if;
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

revoke execute on function public.parent_day_minutes(uuid, timestamptz, uuid) from public, anon, authenticated;
