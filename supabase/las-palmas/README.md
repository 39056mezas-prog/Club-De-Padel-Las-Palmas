# Las Palmas bookings: a package that can be moved

The club's bookings live inside the Supabase project `conectando-ensenada`, in a schema of their own, `las_palmas`.
Nothing in that project uses it, and it uses nothing from that project, so it can be lifted out later.

| Piece | Where |
| --- | --- |
| Tables and rules | `01_schema.sql` (schema `las_palmas`, cron job `las-palmas-expire-holds`) |
| The club: courts, hours, slot grid | `02_club.sql` |
| Bookings confirmed at once, and the staff page | `03_own_bookings.sql` |
| 60, 90 and 120 minute games, and the email notice | `04_schedule_and_email.sql` |
| Card payment with Stripe (off until `pay_online`) | `05_payments.sql` |
| The door to the website | `../functions/las-palmas-booking` (edge function, no JWT check: visitors have no account) |
| The website's only setting | `VITE_BOOKING_URL` in Vercel, the address of that function |

The function works as the role `las_palmas_web`, which can only call nine functions of this schema.
The schema is closed to `anon` and `authenticated` and is not exposed through the project's API.
Shared with the host project: the extensions `btree_gist` (added for this) and `pg_cron` (already there).

## Move it to its own project
1. In the old project's SQL editor run `select las_palmas.export_json();` and save the result.
   It holds customers' names and phone numbers: keep it private and never commit it.
2. In the new project run `01_schema.sql`, `03_own_bookings.sql`, `04_schedule_and_email.sql` and `05_payments.sql`. Do not run `02_club.sql`.
3. In the new project run `select las_palmas.import_json('<the saved result>'::jsonb);`
4. Deploy the function: `supabase functions deploy las-palmas-booking --no-verify-jwt`
5. Point `VITE_BOOKING_URL` in Vercel at the new function and redeploy.
6. Repeat 1 and 3 into an empty copy if bookings came in while you moved. When all is well, clean the old project:
   `select cron.unschedule('las-palmas-expire-holds'); drop schema las_palmas cascade; drop role las_palmas_web;` and delete the function there.

## Daily use
- See bookings: `select b.code, c.number, lower(b.during) at time zone 'America/Tijuana' as starts, b.status, b.contact_name, b.contact_phone from las_palmas.bookings b join las_palmas.club_courts c on c.id = b.club_court_id order by lower(b.during);`
- The club does this on the website at `/recepcion`: see the day, cancel, and block courts sold at the desk.
- New staff key (the old one stops working): `update las_palmas.club_booking_settings set staff_key_hash = encode(sha256(convert_to('<at least 20 random characters>', 'UTF8')), 'hex');`
  Its private link is `/recepcion#clave=<key>`. Never commit it.
- Go back to 15-minute holds that the club confirms by hand: `update las_palmas.club_booking_settings set auto_confirm = false;`
- Hours, slot length and booking window: `las_palmas.club_hours` and `las_palmas.club_booking_settings` (and `web/src/content/club.ts`).

## Still pending
- The email for each new booking works once the function secret `RESEND_API_KEY` is set. The Resend account must belong to
  the address in `club_booking_settings.staff_email`, because the shared sender only delivers to its own account.
- Courts sold anywhere else must be blocked at `/recepcion`, or the website can sell them again.
