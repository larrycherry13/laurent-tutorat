-- =============================================================================
-- 008 — Google Calendar connection (tutor's agenda).
--
-- - google_integration: singleton row holding the OAuth refresh token of the tutor's
--   Google account. RLS is enabled with NO policy and every privilege is revoked from
--   anon/authenticated: only the service role (server-only code in src/lib/google/)
--   can read or write it. The token never reaches a browser, parent or admin page.
-- - google_integration_status(): lets the admin see whether (and as whom) the agenda
--   is connected, without exposing the token.
-- Calendar events use a deterministic id derived from the session id, so no column
-- is needed on sessions.
-- =============================================================================

create table public.google_integration (
  id             boolean primary key default true check (id),
  refresh_token  text not null check (char_length(refresh_token) between 10 and 2048),
  google_email   text check (google_email is null or char_length(google_email) <= 320),
  calendar_id    text not null default 'primary' check (char_length(calendar_id) <= 320),
  connected_at   timestamptz not null default now()
);

alter table public.google_integration enable row level security;
revoke all on public.google_integration from public, anon, authenticated;

create or replace function public.google_integration_status()
returns table (google_email text, connected_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select g.google_email, g.connected_at
  from public.google_integration g
  where (select public.is_admin());
$$;

revoke execute on function public.google_integration_status() from public, anon;
grant execute on function public.google_integration_status() to authenticated;
