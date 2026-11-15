-- =============================================================================
-- 005 — Late cancellation fee.
--
-- - app_settings.late_cancellation_fee_percent (default 50): share of the session
--   price owed when a parent cancels less than cancellation_window_hours before.
-- - sessions.cancellation_fee_cents: set only by a late parent cancellation.
-- - sessions.amount_due_cents (generated): what the family owes for the row —
--   full price unless cancelled; the fee (or 0) when cancelled. A no_show keeps the
--   full price. Every "to pay" total reads this column.
-- - cancel_session(p_session_id, p_reason, p_accept_late_fee):
--     * parents may now cancel inside the window, but only with p_accept_late_fee = true
--       (otherwise LATE_CANCELLATION_FEE), and never once the session has started;
--     * the admin cancels without fee.
-- - reschedule_session is unchanged: parents still cannot move a session inside the window.
-- =============================================================================

alter table public.app_settings
  add column late_cancellation_fee_percent integer not null default 50
  check (late_cancellation_fee_percent between 0 and 100);

alter table public.sessions
  add column cancellation_fee_cents integer,
  add constraint sessions_cancellation_fee_valid check (
    cancellation_fee_cents is null
    or (status = 'cancelled' and cancellation_fee_cents between 0 and price_cents)
  ),
  add column amount_due_cents integer generated always as (
    case when status = 'cancelled' then coalesce(cancellation_fee_cents, 0) else price_cents end
  ) stored;

drop index if exists public.sessions_unpaid_idx;
create index sessions_unpaid_idx on public.sessions (starts_at)
  where payment_status = 'pending' and amount_due_cents > 0;

-- -----------------------------------------------------------------------------
-- cancel_session: new signature (third parameter), so drop and recreate.
-- -----------------------------------------------------------------------------
drop function public.cancel_session(uuid, text);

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
      v_fee := nullif(round(v_session.price_cents * coalesce(v_percent, 50) / 100.0)::integer, 0);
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

revoke execute on function public.cancel_session(uuid, text, boolean) from public, anon;
grant execute on function public.cancel_session(uuid, text, boolean) to authenticated;
