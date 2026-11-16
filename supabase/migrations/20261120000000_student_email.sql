-- =============================================================================
-- 011 — Optional student email.
--
-- students.email: when set (by the parent or the tutor), the student receives a copy of
-- every email about their sessions (confirmation, reminder with the meeting link, tutor
-- cancellation, published report). The parent keeps receiving everything.
-- =============================================================================

alter table public.students
  add column email text
  check (email is null or (char_length(email) <= 320 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'));
