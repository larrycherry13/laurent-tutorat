-- =============================================================================
-- 003 — Flexible session length and multi-session booking.
--
-- - Sessions last 1 h to 3 h, in 30-minute steps (was: exactly 60 min).
-- - get_available_slots now returns free CELLS of app_settings.slot_step_minutes
--   (30 min) instead of 60-minute session starts. Same signature and columns.
-- - book_sessions books several sessions atomically (all or nothing) and replaces
--   book_session. Price is prorated: session_price_cents is the hourly rate.
-- - reschedule_session keeps the session's duration and may overlap its own old time.
-- Existing 60-minute sessions remain valid.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Duration rule
-- -----------------------------------------------------------------------------
alter table public.sessions drop constraint sessions_duration_60_min;

alter table public.sessions add constraint sessions_duration_valid check (
  ends_at - starts_at in (
    interval '60 minutes', interval '90 minutes', interval '120 minutes',
    interval '150 minutes', interval '180 minutes'
  )
);

-- -----------------------------------------------------------------------------
-- Internal: free cells (slot_step_minutes long), optionally ignoring one session
-- (used when rescheduling so a session may move onto part of its own old time).
-- -----------------------------------------------------------------------------
create or replace function public.free_slot_cells(
  p_from            date,
  p_to              date,
  p_ignore_session  uuid default null
)
returns table (cell_start timestamptz, cell_end timestamptz, allowed_modes public.session_mode[])
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (
    select * from public.app_settings where id
  ),
  bounds as (
    select
      greatest(p_from, (now() at time zone 'America/Toronto')::date) as d_from,
      least(p_to, (now() at time zone 'America/Toronto')::date + cfg.booking_horizon_days) as d_to
    from cfg
  ),
  days as (
    select gs::date as d
    from bounds, generate_series(bounds.d_from::timestamp, bounds.d_to::timestamp, interval '1 day') gs
  ),
  candidates as (
    select slot_local, m
    from days
    join public.availability_rules r
      on r.weekday = extract(isodow from days.d)
     and days.d >= r.valid_from
     and (r.valid_until is null or days.d <= r.valid_until)
    cross join cfg
    cross join lateral generate_series(
      days.d + r.start_time,
      days.d + r.end_time - make_interval(mins => cfg.slot_step_minutes),
      make_interval(mins => cfg.slot_step_minutes)
    ) as slot_local
    cross join lateral unnest(r.allowed_modes) as m
  ),
  cells as (
    select
      (c.slot_local at time zone 'America/Toronto')                                               as cell_start,
      (c.slot_local at time zone 'America/Toronto') + make_interval(mins => cfg.slot_step_minutes) as cell_end,
      array_agg(distinct c.m order by c.m)                                                        as allowed_modes
    from candidates c
    cross join cfg
    group by c.slot_local, cfg.slot_step_minutes
  )
  select cells.cell_start, cells.cell_end, cells.allowed_modes
  from cells
  cross join cfg
  where cells.cell_start >= now() + make_interval(hours => cfg.booking_min_notice_hours)
    and not exists (
      select 1 from public.availability_blocks b
      where tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(cells.cell_start, cells.cell_end, '[)')
    )
    and not exists (
      select 1 from public.sessions s
      where s.status <> 'cancelled'
        and (p_ignore_session is null or s.id <> p_ignore_session)
        and tstzrange(s.starts_at, s.ends_at, '[)') && tstzrange(cells.cell_start, cells.cell_end, '[)')
    )
  order by 1;
$$;

-- -----------------------------------------------------------------------------
-- Internal: modes allowed for a whole session [p_start, p_start + p_minutes).
-- Returns NULL when any part of the range is not free; otherwise the modes offered
-- by EVERY cell of the range (possibly empty).
-- -----------------------------------------------------------------------------
create or replace function public.session_range_modes(
  p_start           timestamptz,
  p_minutes         integer,
  p_ignore_session  uuid default null
)
returns public.session_mode[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_step   integer;
  v_end    timestamptz := p_start + make_interval(mins => p_minutes);
  v_day    date := (p_start at time zone 'America/Toronto')::date;
  v_count  integer;
  v_first  timestamptz;
  v_last   timestamptz;
  v_modes  public.session_mode[];
begin
  select slot_step_minutes into v_step from public.app_settings where id;
  if not found or p_minutes % v_step <> 0 then
    return null;
  end if;

  select count(*), min(c.cell_start), max(c.cell_end)
  into v_count, v_first, v_last
  from public.free_slot_cells(v_day, v_day, p_ignore_session) c
  where c.cell_start >= p_start and c.cell_start < v_end;

  if v_count <> p_minutes / v_step or v_first <> p_start or v_last <> v_end then
    return null;
  end if;

  select coalesce(array_agg(m order by m), '{}')
  into v_modes
  from unnest(enum_range(null::public.session_mode)) as m
  where not exists (
    select 1
    from public.free_slot_cells(v_day, v_day, p_ignore_session) c
    where c.cell_start >= p_start and c.cell_start < v_end
      and not (m = any (c.allowed_modes))
  );

  return v_modes;
end;
$$;

-- -----------------------------------------------------------------------------
-- Public: free cells for the booking grid (times + modes only, never who booked).
-- -----------------------------------------------------------------------------
create or replace function public.get_available_slots(p_from date, p_to date)
returns table (slot_start timestamptz, slot_end timestamptz, allowed_modes public.session_mode[])
language sql
stable
security definer
set search_path = ''
as $$
  select c.cell_start, c.cell_end, c.allowed_modes
  from public.free_slot_cells(p_from, p_to, null) c;
$$;

-- -----------------------------------------------------------------------------
-- Public: book one or more sessions at once (all or nothing).
-- p_sessions: [{"starts_at": "<timestamptz>", "duration_minutes": 90, "mode": "online"}, …]
-- -----------------------------------------------------------------------------
drop function public.book_session(uuid, timestamptz, public.session_mode, text);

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

  select session_price_cents into v_price from public.app_settings where id;
  if not found then
    raise exception 'SETTINGS_MISSING' using errcode = 'P0001';
  end if;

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

    return next v_session;
  end loop;

  return;
end;
$$;

-- -----------------------------------------------------------------------------
-- Public: reschedule (same window rule as before, duration preserved).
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

  select cancellation_window_hours into v_window from public.app_settings where id;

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
-- Privileges: helpers are internal (called by SECURITY DEFINER functions only).
-- -----------------------------------------------------------------------------
revoke execute on function public.free_slot_cells(date, date, uuid)             from public, anon, authenticated;
revoke execute on function public.session_range_modes(timestamptz, integer, uuid) from public, anon, authenticated;
revoke execute on function public.book_sessions(uuid, jsonb, text)              from public, anon;
revoke execute on function public.get_available_slots(date, date)               from public, anon;
revoke execute on function public.reschedule_session(uuid, timestamptz, public.session_mode) from public, anon;

grant execute on function public.book_sessions(uuid, jsonb, text)               to authenticated;
grant execute on function public.get_available_slots(date, date)                to authenticated;
grant execute on function public.reschedule_session(uuid, timestamptz, public.session_mode) to authenticated;
