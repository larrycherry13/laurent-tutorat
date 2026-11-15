-- Run once after the migration (SQL Editor, as postgres).
-- Replace the values below with your real ones.

-- session_price_cents is the HOURLY rate (sessions of 1 h to 3 h are prorated).
-- slot_step_minutes = 30: the booking grid shows 30-minute cells.
insert into public.app_settings (interac_email, session_price_cents, in_person_address, slot_step_minutes)
values ('ton-courriel-interac@exemple.ca', 4500, 'Québec, QC', 30)
on conflict (id) do update
set interac_email       = excluded.interac_email,
    session_price_cents = excluded.session_price_cents,
    in_person_address   = excluded.in_person_address,
    slot_step_minutes   = excluded.slot_step_minutes;

-- Weeknights 16:00–21:00 (America/Toronto), online or in person.
insert into public.availability_rules (weekday, start_time, end_time)
select wd, time '16:00', time '21:00'
from generate_series(1, 5) as wd;

-- Promote your own account to admin AFTER signing up once through the app.
update public.profiles set role = 'admin' where email = 'ton-courriel-de-connexion@exemple.ca';
