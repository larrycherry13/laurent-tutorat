-- =============================================================================
-- 006 — Exams added by parents (calendar).
--
-- - exams: one row per exam / test / project, attached to a child.
-- - exam_date is a calendar date (local, no time zone); start_time is optional local time.
-- - Composite FK (student_id, parent_id) → students: a parent can only attach an exam
--   to their own child, and parent_id always equals the child's parent.
-- - RLS: parents manage their own children's exams; the admin reads and edits all.
-- - Hard delete is allowed (nothing references exams).
-- =============================================================================

create type public.exam_kind as enum ('exam', 'test', 'project');

create table public.exams (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null,
  parent_id    uuid not null default auth.uid(),
  kind         public.exam_kind not null default 'exam',
  subject      public.subject,
  title        text not null check (char_length(title) between 1 and 120),
  exam_date    date not null,
  start_time   time,
  notes        text check (notes is null or char_length(notes) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint exams_student_parent_fk
    foreign key (student_id, parent_id)
    references public.students (id, parent_id)
    on update cascade
    on delete cascade
);

create index exams_parent_date_idx  on public.exams (parent_id, exam_date);
create index exams_student_date_idx on public.exams (student_id, exam_date);
create index exams_date_idx         on public.exams (exam_date);

create trigger exams_set_updated_at
  before update on public.exams
  for each row execute function public.set_updated_at();

alter table public.exams enable row level security;

create policy "exams: read own or admin"
  on public.exams for select to authenticated
  using (parent_id = (select auth.uid()) or (select public.is_admin()));

create policy "exams: insert own or admin"
  on public.exams for insert to authenticated
  with check (parent_id = (select auth.uid()) or (select public.is_admin()));

create policy "exams: update own or admin"
  on public.exams for update to authenticated
  using (parent_id = (select auth.uid()) or (select public.is_admin()))
  with check (parent_id = (select auth.uid()) or (select public.is_admin()));

create policy "exams: delete own or admin"
  on public.exams for delete to authenticated
  using (parent_id = (select auth.uid()) or (select public.is_admin()));

revoke all on public.exams from anon;
