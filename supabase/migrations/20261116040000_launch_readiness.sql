-- =============================================================================
-- 007 — Launch readiness.
--
-- 1. app_settings.online_meeting_url: default video link for online sessions
--    (sessions.meeting_url, already present, overrides it per session).
-- 2. sessions.reminder_sent_at: set by the daily reminder job (idempotency).
-- 3. Loi 25: profiles.privacy_consent_at (set at sign-up from metadata, or later through
--    accept_privacy_policy()), profiles.deletion_requested_at (request_account_deletion()).
--    Parents still can only UPDATE full_name and phone directly.
-- 4. documents: files uploaded by parents for a child, stored in the private
--    Storage bucket "documents" under "<parent_id>/<student_id>/<file>".
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1–2. Settings and sessions
-- -----------------------------------------------------------------------------
alter table public.app_settings
  add column online_meeting_url text
  check (online_meeting_url is null or char_length(online_meeting_url) <= 500);

alter table public.sessions add column reminder_sent_at timestamptz;

-- -----------------------------------------------------------------------------
-- 3. Loi 25
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column privacy_consent_at timestamptz,
  add column deletion_requested_at timestamptz;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source text := new.raw_user_meta_data ->> 'referral_source';
begin
  insert into public.profiles (id, email, full_name, phone, referral_source, privacy_consent_at)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    left(nullif(new.raw_user_meta_data ->> 'phone', ''), 30),
    case
      when v_source in ('facebook', 'word_of_mouth', 'google', 'other')
        then v_source::public.referral_source
      else null
    end,
    case when new.raw_user_meta_data ->> 'privacy_consent' = 'true' then now() else null end
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.accept_privacy_policy()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles
  set privacy_consent_at = coalesce(privacy_consent_at, now())
  where id = (select auth.uid());
$$;

create or replace function public.request_account_deletion()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles
  set deletion_requested_at = coalesce(deletion_requested_at, now())
  where id = (select auth.uid());
$$;

revoke execute on function public.accept_privacy_policy()    from public, anon;
revoke execute on function public.request_account_deletion() from public, anon;
grant execute on function public.accept_privacy_policy()     to authenticated;
grant execute on function public.request_account_deletion()  to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Documents
-- -----------------------------------------------------------------------------
create table public.documents (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null,
  parent_id     uuid not null default auth.uid(),
  storage_path  text not null unique check (char_length(storage_path) <= 500),
  file_name     text not null check (char_length(file_name) between 1 and 200),
  mime_type     text check (mime_type is null or char_length(mime_type) <= 200),
  size_bytes    integer not null check (size_bytes between 1 and 20971520),
  note          text check (note is null or char_length(note) <= 500),
  created_at    timestamptz not null default now(),

  constraint documents_student_parent_fk
    foreign key (student_id, parent_id)
    references public.students (id, parent_id)
    on update cascade
    on delete cascade,

  -- The row can only point to a file inside the parent's own folder for this child.
  constraint documents_path_in_folder
    check (starts_with(storage_path, parent_id::text || '/' || student_id::text || '/'))
);

create index documents_student_idx on public.documents (student_id, created_at desc);
create index documents_parent_idx  on public.documents (parent_id, created_at desc);

alter table public.documents enable row level security;

create policy "documents: read own or admin"
  on public.documents for select to authenticated
  using (parent_id = (select auth.uid()) or (select public.is_admin()));

create policy "documents: insert own"
  on public.documents for insert to authenticated
  with check (parent_id = (select auth.uid()));

create policy "documents: delete own or admin"
  on public.documents for delete to authenticated
  using (parent_id = (select auth.uid()) or (select public.is_admin()));

revoke all on public.documents from anon;
revoke update on public.documents from authenticated;

-- Private bucket, 20 MB per file. File types are filtered by the app (executables refused).
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

-- Path: <parent_id>/<student_id>/<file>. A parent uploads only into their own folder,
-- for one of their active children; reads/deletes only their own folder. Admin reads/deletes all.
create policy "documents bucket: parent upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.students s
      where s.id::text = (storage.foldername(name))[2]
        and s.parent_id = (select auth.uid())
        and s.archived_at is null
    )
  );

create policy "documents bucket: read own or admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'documents'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin()))
  );

create policy "documents bucket: delete own or admin"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'documents'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin()))
  );
