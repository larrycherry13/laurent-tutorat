-- =============================================================================
-- In-person service area
--   * In-person sessions are offered only to families whose postal code starts with one of
--     app_settings.in_person_postal_prefixes (FSA, default {G1J,G1L} = Limoilou).
--     book_sessions raises IN_PERSON_OUT_OF_AREA otherwise; online sessions stay open to all.
--   * travel_fee_cents (10 $) now applies to every in-person session.
--   * Existing sessions keep their mode and price; reschedule_session keeps the mode, so
--     the tutor (or the parent, 24 h ahead) can still move an existing in-person session.
-- =============================================================================

alter table public.app_settings
  rename column travel_fee_free_prefixes to in_person_postal_prefixes;

alter table public.app_settings
  alter column in_person_postal_prefixes set default '{G1J,G1L}';

update public.app_settings set in_person_postal_prefixes = '{G1J,G1L}' where id;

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
  v_area     text[];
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

  select session_price_cents, daily_limit_minutes, travel_fee_cents, in_person_postal_prefixes
  into v_price, v_limit, v_fee, v_area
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

    -- In person: only at a family address inside the service area, with the travel fee.
    v_travel := 0;
    if v_mode = 'in_person' then
      if v_address is null or v_postal is null then
        raise exception 'ADDRESS_REQUIRED' using errcode = 'P0001';
      end if;
      if not (left(v_postal, 3) = any (v_area)) then
        raise exception 'IN_PERSON_OUT_OF_AREA' using errcode = 'P0001';
      end if;
      v_travel := v_fee;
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

revoke execute on function public.book_sessions(uuid, jsonb, text) from public, anon;
grant execute on function public.book_sessions(uuid, jsonb, text) to authenticated;
