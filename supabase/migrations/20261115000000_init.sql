-- =============================================================================
-- Laurent Tutorat — initial schema
-- Timezone policy:
--   * Every instant is stored as timestamptz (absolute instant, UTC internally).
--   * Recurring availability is stored as local wall-clock time (weekday + time)
--     and interpreted in America/Toronto at query time, so DST is handled by
--     PostgreSQL and a "17:00" rule stays 17:00 local in both EST and EDT.
--   * The frontend always formats with timeZone: 'America/Toronto'.
-- Write policy:
--   * Parents never write to `sessions` directly. Booking, cancelling and
--     rescheduling go through SECURITY DEFINER functions that enforce
--     ownership, availability, the 24 h rule and payment-field immutability.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.user_role as enum ('parent', 'admin');

create type public.grade_level as enum ('sec1', 'sec2', 'sec3', 'sec4', 'sec5', 'cegep');

create type public.math_track as enum ('cst', 'ts', 'sn');

create type public.subject as enum (
  -- Secondaire
  'math',
  'science_tech',
  'physics',
  'chemistry',
  -- Cégep
  'cegep_calc_diff',
  'cegep_calc_int',
  'cegep_linear_algebra',
  'cegep_mechanics',
  'cegep_electricity_magnetism',
  'cegep_chemistry'
);

create type public.session_mode as enum ('online', 'in_person');

create type public.session_status as enum ('booked', 'completed', 'cancelled', 'no_show');

create type public.payment_status as enum ('pending', 'paid');

-- -----------------------------------------------------------------------------
-- Generic updated_at trigger
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.user_role not null default 'parent',
  full_name   text not null default '' check (char_length(full_name) <= 120),
  email       text not null check (char_length(email) <= 320),
  phone       text check (phone is null or char_length(phone) <= 30),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- New auth user => parent profile. Role is NEVER read from user metadata
-- (metadata is client-controlled). Admin is promoted manually via SQL.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    left(nullif(new.raw_user_meta_data ->> 'phone', ''), 30)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.email in sync when the user changes it through Supabase Auth.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- Role helper. SECURITY DEFINER bypasses RLS on profiles => no policy recursion.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- -----------------------------------------------------------------------------
-- students
-- -----------------------------------------------------------------------------
create table public.students (
  id            uuid primary key default gen_random_uuid(),
  parent_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  first_name    text not null check (char_length(first_name) between 1 and 80),
  last_name     text not null check (char_length(last_name) between 1 and 80),
  grade_level   public.grade_level not null,
  math_track    public.math_track,
  subjects      public.subject[] not null,
  school        text check (school is null or char_length(school) <= 120),
  difficulties  text check (difficulties is null or char_length(difficulties) <= 2000),
  goals         text check (goals is null or char_length(goals) <= 2000),
  archived_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  -- Needed for the composite FK from sessions (guarantees session.parent_id = student.parent_id).
  constraint students_id_parent_unique unique (id, parent_id),

  constraint students_subjects_not_empty check (cardinality(subjects) >= 1),

  -- Subjects must match the level.
  constraint students_subjects_match_level check (
    case
      when grade_level = 'cegep' then subjects <@ array[
        'cegep_calc_diff', 'cegep_calc_int', 'cegep_linear_algebra',
        'cegep_mechanics', 'cegep_electricity_magnetism', 'cegep_chemistry'
      ]::public.subject[]
      else subjects <@ array['math', 'science_tech', 'physics', 'chemistry']::public.subject[]
    end
  ),

  -- Math track (CST/TS/SN) exists only in Sec 4–5 and is required there if math is taken.
  constraint students_math_track_consistency check (
    case
      when grade_level in ('sec4', 'sec5') and 'math' = any (subjects) then math_track is not null
      when grade_level in ('sec4', 'sec5') then true
      else math_track is null
    end
  )
);

create index students_parent_id_idx on public.students (parent_id);

create trigger students_set_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- app_settings (singleton row)
-- -----------------------------------------------------------------------------
create table public.app_settings (
  id                          boolean primary key default true check (id),
  interac_email               text not null check (char_length(interac_email) between 3 and 320),
  session_price_cents         integer not null check (session_price_cents >= 0),
  booking_min_notice_hours    integer not null default 24 check (booking_min_notice_hours between 0 and 336),
  cancellation_window_hours   integer not null default 24 check (cancellation_window_hours between 0 and 336),
  booking_horizon_days        integer not null default 60 check (booking_horizon_days between 1 and 180),
  slot_step_minutes           integer not null default 60 check (slot_step_minutes in (15, 30, 60)),
  in_person_address           text check (in_person_address is null or char_length(in_person_address) <= 300),
  updated_at                  timestamptz not null default now()
);

create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- availability_rules (recurring weekly windows, local time America/Toronto)
-- -----------------------------------------------------------------------------
create table public.availability_rules (
  id             uuid primary key default gen_random_uuid(),
  weekday        smallint not null check (weekday between 1 and 7), -- ISO: 1 = lundi, 7 = dimanche
  start_time     time not null,
  end_time       time not null,
  allowed_modes  public.session_mode[] not null default array['online', 'in_person']::public.session_mode[],
  valid_from     date not null default current_date,
  valid_until    date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint availability_rules_window_fits_one_session
    check (end_time - start_time >= interval '60 minutes'),
  constraint availability_rules_modes_not_empty
    check (cardinality(allowed_modes) >= 1),
  constraint availability_rules_valid_range
    check (valid_until is null or valid_until >= valid_from)
);

create trigger availability_rules_set_updated_at
  before update on public.availability_rules
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- availability_blocks (one-off unavailability: vacation, exams, holidays)
-- The admin UI converts "block 2026-12-24" into local midnight → next local midnight.
-- -----------------------------------------------------------------------------
create table public.availability_blocks (
  id          uuid primary key default gen_random_uuid(),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  reason      text check (reason is null or char_length(reason) <= 300),
  created_at  timestamptz not null default now(),

  constraint availability_blocks_valid_range check (ends_at > starts_at)
);

create index availability_blocks_range_idx
  on public.availability_blocks using gist (tstzrange(starts_at, ends_at, '[)'));

-- -----------------------------------------------------------------------------
-- sessions
-- -----------------------------------------------------------------------------
create table public.sessions (
  id                   uuid primary key default gen_random_uuid(),
  student_id           uuid not null,
  parent_id            uuid not null,
  starts_at            timestamptz not null,
  ends_at              timestamptz not null,
  mode                 public.session_mode not null,
  status               public.session_status not null default 'booked',
  payment_status       public.payment_status not null default 'pending',
  price_cents          integer not null check (price_cents >= 0), -- snapshot at booking time
  paid_at              timestamptz,
  parent_message       text check (parent_message is null or char_length(parent_message) <= 1000),
  meeting_url          text check (meeting_url is null or char_length(meeting_url) <= 500),
  location             text check (location is null or char_length(location) <= 300),
  cancelled_at         timestamptz,
  cancelled_by         uuid references public.profiles (id) on delete set null,
  cancellation_reason  text check (cancellation_reason is null or char_length(cancellation_reason) <= 500),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  -- session.parent_id always equals the student's parent.
  constraint sessions_student_parent_fk
    foreign key (student_id, parent_id)
    references public.students (id, parent_id)
    on update cascade
    on delete restrict,

  -- timestamptz - timestamptz is immutable, so this is a valid CHECK.
  constraint sessions_duration_60_min
    check (ends_at - starts_at = interval '60 minutes'),

  constraint sessions_paid_at_consistency
    check ((payment_status = 'paid') = (paid_at is not null)),

  constraint sessions_cancel_consistency
    check ((status = 'cancelled') = (cancelled_at is not null)),

  -- Hard guarantee against double booking, even under concurrent requests.
  constraint sessions_no_overlap
    exclude using gist (tstzrange(starts_at, ends_at, '[)') with &&)
    where (status <> 'cancelled')
);

create index sessions_parent_starts_idx on public.sessions (parent_id, starts_at desc);
create index sessions_student_starts_idx on public.sessions (student_id, starts_at desc);
create index sessions_starts_idx on public.sessions (starts_at);
create index sessions_unpaid_idx on public.sessions (starts_at) where payment_status = 'pending' and status <> 'cancelled';

create trigger sessions_set_updated_at
  before update on public.sessions
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- session_reports (tutor write-up; visible to parent once published)
-- -----------------------------------------------------------------------------
create table public.session_reports (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null unique references public.sessions (id) on delete cascade,
  summary         text not null check (char_length(summary) between 1 and 5000),
  topics_covered  text check (topics_covered is null or char_length(topics_covered) <= 2000),
  homework        text check (homework is null or char_length(homework) <= 2000),
  next_steps      text check (next_steps is null or char_length(next_steps) <= 2000),
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger session_reports_set_updated_at
  before update on public.session_reports
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.students            enable row level security;
alter table public.app_settings        enable row level security;
alter table public.availability_rules  enable row level security;
alter table public.availability_blocks enable row level security;
alter table public.sessions            enable row level security;
alter table public.session_reports     enable row level security;

-- profiles ---------------------------------------------------------------------
create policy "profiles: read own or admin"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles: update own or admin"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

-- Column-level: nobody can change role/email/id through the API.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- students ---------------------------------------------------------------------
create policy "students: read own or admin"
  on public.students for select to authenticated
  using (parent_id = (select auth.uid()) or (select public.is_admin()));

create policy "students: insert own or admin"
  on public.students for insert to authenticated
  with check (parent_id = (select auth.uid()) or (select public.is_admin()));

create policy "students: update own or admin"
  on public.students for update to authenticated
  using (parent_id = (select auth.uid()) or (select public.is_admin()))
  with check (parent_id = (select auth.uid()) or (select public.is_admin()));

-- Delete succeeds only if the student has no sessions (FK restrict); otherwise archive.
create policy "students: delete own or admin"
  on public.students for delete to authenticated
  using (parent_id = (select auth.uid()) or (select public.is_admin()));

revoke all on public.students from anon;

-- app_settings -----------------------------------------------------------------
create policy "app_settings: read authenticated"
  on public.app_settings for select to authenticated
  using (true);

create policy "app_settings: admin write"
  on public.app_settings for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

revoke all on public.app_settings from anon;

-- availability_rules / availability_blocks: admin only.
-- Parents get free slots exclusively through get_available_slots().
create policy "availability_rules: admin all"
  on public.availability_rules for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "availability_blocks: admin all"
  on public.availability_blocks for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

revoke all on public.availability_rules  from anon;
revoke all on public.availability_blocks from anon;

-- sessions ---------------------------------------------------------------------
create policy "sessions: read own or admin"
  on public.sessions for select to authenticated
  using (parent_id = (select auth.uid()) or (select public.is_admin()));

create policy "sessions: admin insert"
  on public.sessions for insert to authenticated
  with check ((select public.is_admin()));

create policy "sessions: admin update"
  on public.sessions for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "sessions: admin delete"
  on public.sessions for delete to authenticated
  using ((select public.is_admin()));

revoke all on public.sessions from anon;

-- session_reports ----------------------------------------------------------------
create policy "session_reports: parent reads published own"
  on public.session_reports for select to authenticated
  using (
    (select public.is_admin())
    or (
      published_at is not null
      and exists (
        select 1 from public.sessions s
        where s.id = session_reports.session_id
          and s.parent_id = (select auth.uid())
      )
    )
  );

create policy "session_reports: admin insert"
  on public.session_reports for insert to authenticated
  with check ((select public.is_admin()));

create policy "session_reports: admin update"
  on public.session_reports for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "session_reports: admin delete"
  on public.session_reports for delete to authenticated
  using ((select public.is_admin()));

revoke all on public.session_reports from anon;

-- -----------------------------------------------------------------------------
-- RPC: free slots (exposes only times + allowed modes, never who booked)
-- -----------------------------------------------------------------------------
create or replace function public.get_available_slots(p_from date, p_to date)
returns table (slot_start timestamptz, slot_end timestamptz, allowed_modes public.session_mode[])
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
      least(
        p_to,
        (now() at time zone 'America/Toronto')::date + cfg.booking_horizon_days
      ) as d_to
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
      days.d + r.end_time - interval '60 minutes',
      make_interval(mins => cfg.slot_step_minutes)
    ) as slot_local
    cross join lateral unnest(r.allowed_modes) as m
  )
  select
    (c.slot_local at time zone 'America/Toronto')                               as slot_start,
    (c.slot_local at time zone 'America/Toronto') + interval '60 minutes'       as slot_end,
    array_agg(distinct c.m order by c.m)                                        as allowed_modes
  from candidates c
  cross join cfg
  where (c.slot_local at time zone 'America/Toronto')
          >= now() + make_interval(hours => cfg.booking_min_notice_hours)
    and not exists (
      select 1 from public.availability_blocks b
      where tstzrange(b.starts_at, b.ends_at, '[)')
         && tstzrange(c.slot_local at time zone 'America/Toronto',
                      (c.slot_local at time zone 'America/Toronto') + interval '60 minutes', '[)')
    )
    and not exists (
      select 1 from public.sessions s
      where s.status <> 'cancelled'
        and tstzrange(s.starts_at, s.ends_at, '[)')
         && tstzrange(c.slot_local at time zone 'America/Toronto',
                      (c.slot_local at time zone 'America/Toronto') + interval '60 minutes', '[)')
    )
  group by c.slot_local
  order by 1;
$$;

-- -----------------------------------------------------------------------------
-- RPC: book a session (parent)
-- Error messages are stable codes; the frontend maps them to French copy.
-- -----------------------------------------------------------------------------
create or replace function public.book_session(
  p_student_id      uuid,
  p_starts_at       timestamptz,
  p_mode            public.session_mode,
  p_parent_message  text default null
)
returns public.sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_student  public.students;
  v_modes    public.session_mode[];
  v_price    integer;
  v_session  public.sessions;
  v_day      date := (p_starts_at at time zone 'America/Toronto')::date;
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

  select allowed_modes into v_modes
  from public.get_available_slots(v_day, v_day)
  where slot_start = p_starts_at;
  if not found then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end if;

  if not (p_mode = any (v_modes)) then
    raise exception 'MODE_NOT_ALLOWED' using errcode = 'P0001';
  end if;

  begin
    insert into public.sessions (student_id, parent_id, starts_at, ends_at, mode, price_cents, parent_message)
    values (
      v_student.id, v_uid, p_starts_at, p_starts_at + interval '60 minutes',
      p_mode, v_price, nullif(btrim(p_parent_message), '')
    )
    returning * into v_session;
  exception when exclusion_violation then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;

  return v_session;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: cancel a session (parent ≥ window before start; admin anytime)
-- -----------------------------------------------------------------------------
create or replace function public.cancel_session(
  p_session_id  uuid,
  p_reason      text default null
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

  select cancellation_window_hours into v_window from public.app_settings where id;

  if not v_admin and v_session.starts_at < now() + make_interval(hours => coalesce(v_window, 24)) then
    raise exception 'CANCELLATION_WINDOW_PASSED' using errcode = 'P0001';
  end if;

  update public.sessions
  set status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = v_uid,
      cancellation_reason = nullif(btrim(p_reason), '')
  where id = p_session_id
  returning * into v_session;

  return v_session;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: reschedule a session (same 24 h rule, applied to the ORIGINAL start)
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
  v_modes    public.session_mode[];
  v_mode     public.session_mode;
  v_day      date := (p_new_starts_at at time zone 'America/Toronto')::date;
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

  v_mode := coalesce(p_mode, v_session.mode);

  select allowed_modes into v_modes
  from public.get_available_slots(v_day, v_day)
  where slot_start = p_new_starts_at;
  if not found then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end if;

  if not (v_mode = any (v_modes)) then
    raise exception 'MODE_NOT_ALLOWED' using errcode = 'P0001';
  end if;

  begin
    update public.sessions
    set starts_at = p_new_starts_at,
        ends_at   = p_new_starts_at + interval '60 minutes',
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
-- Function privileges: callable by signed-in users only.
-- -----------------------------------------------------------------------------
revoke execute on function public.get_available_slots(date, date)                                   from public, anon;
revoke execute on function public.book_session(uuid, timestamptz, public.session_mode, text)         from public, anon;
revoke execute on function public.cancel_session(uuid, text)                                         from public, anon;
revoke execute on function public.reschedule_session(uuid, timestamptz, public.session_mode)         from public, anon;
revoke execute on function public.handle_new_user()                                                  from public, anon, authenticated;
revoke execute on function public.handle_user_email_change()                                         from public, anon, authenticated;

grant execute on function public.get_available_slots(date, date)                                    to authenticated;
grant execute on function public.book_session(uuid, timestamptz, public.session_mode, text)          to authenticated;
grant execute on function public.cancel_session(uuid, text)                                          to authenticated;
grant execute on function public.reschedule_session(uuid, timestamptz, public.session_mode)          to authenticated;
grant execute on function public.is_admin()                                                          to authenticated;
