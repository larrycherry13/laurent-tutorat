-- =============================================================================
-- 012 — New role for student accounts.
--
-- Run this file ALONE first: a new enum value cannot be used in the same transaction
-- that adds it. 20261121000100_student_accounts.sql uses it.
-- =============================================================================

alter type public.user_role add value if not exists 'student';
