-- =============================================================================
-- 010 — Travel fee for in-person sessions outside the tutor's neighbourhood.
--
-- - In-person sessions take place at the family's address: profiles.address and
--   profiles.postal_code (normalized « G1L 2A3 »), editable by the parent.
-- - app_settings.travel_fee_cents (default 1000 = 10 $) is added to each in-person session
--   whose postal code does not start with one of app_settings.travel_fee_free_prefixes
--   (default G1J, G1L = Limoilou).
-- - sessions.travel_fee_cents records that fee; sessions.price_cents is the TOTAL
--   (prorated hourly price + travel fee), so amount_due_cents and every total include it.
--   sessions.location records the address of the in-person session.
-- - book_sessions computes it (ADDRESS_REQUIRED when an in-person session has no address).
-- - cancel_session: the late-cancellation fee is a percentage of the price WITHOUT the travel fee.
-- =============================================================================

alter table public.profiles
  add column address text check (address is null or char_length(address) <= 200),
  add column postal_code text check (postal_code is null or postal_code ~ '^[A-Z][0-9][A-Z] [0-9][A-Z][0-9]$');

grant update (address, postal_code) on public.profiles to authenticated;

alter table public.app_settings
  add column travel_fee_cents integer not null default 1000 check (travel_fee_cents between 0 and 10000),
  add column travel_fee_free_prefixes text[] not null default '{G1J,G1L}'
    check (array_to_string(travel_fee_free_prefixes, ',') ~ '^([A-Z][0-9][A-Z](,[A-Z][0-9][A-Z])*)?$');

alter table public.sessions
  add column travel_fee_cents integer not null default 0 check (travel_fee_cents >= 0);

alter table public.sessions
  add constraint sessions_travel_fee_within_price check (travel_fee_cents <= price_cents);

-- -----------------------------------------------------------------------------
-- Public: book one or more sessions at once (all or nothing), daily limit, travel buffer,
-- travel fee. Same signature as before.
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

  select session_price_cents, daily_limit_minutes, travel_fee_cents, travel_fee_free_prefixes
  into v_price, v_limit, v_fee, v_free
  from public.app_settings where id;
  if not found then
    raise exception 'SETTINGS_MISSING' using errcode = 'P0001';
  end if;

  -- In-person sessions happen at the family's address (saved in the profile just before booking).
  select nullif(btrim(address), ''), postal_code into v_address, v_postal
  from public.profiles where id = v_uid;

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
        v_student.id, v_uid, v_start, v_start + make_interval(mins => v_minutes), v_mode,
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
    if public.parent_day_minutes(v_uid, v_start, null) > v_limit then
      raise exception 'DAILY_LIMIT_EXCEEDED' using errcode = 'P0001';
    end if;

    return next v_session;
  end loop;

  return;
end;
$$;

-- -----------------------------------------------------------------------------
-- Public: cancel a session (same signature); the late fee excludes the travel fee.
-- -----------------------------------------------------------------------------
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
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;

  select * into v_session from public.sessions where id = p_session_id for update;
  if not found or (v_session.parent_id <> v_uid and not v_admin) then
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
