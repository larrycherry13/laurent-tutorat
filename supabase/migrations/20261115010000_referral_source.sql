-- =============================================================================
-- 002 — Acquisition source captured at sign-up.
-- Set once by the auth trigger from sign-up metadata; not editable by parents
-- (column-level UPDATE grant on profiles stays limited to full_name, phone).
-- =============================================================================

create type public.referral_source as enum ('facebook', 'word_of_mouth', 'google', 'other');

alter table public.profiles
  add column referral_source public.referral_source;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source text := new.raw_user_meta_data ->> 'referral_source';
begin
  insert into public.profiles (id, email, full_name, phone, referral_source)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    left(nullif(new.raw_user_meta_data ->> 'phone', ''), 30),
    case
      when v_source in ('facebook', 'word_of_mouth', 'google', 'other')
        then v_source::public.referral_source
      else null
    end
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
