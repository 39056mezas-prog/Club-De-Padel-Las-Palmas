# Going live with Supabase

> December 29, 2026: the free Supabase plan had no room for a new project, so the owner chose to keep the bookings inside `conectando-ensenada`. Steps 1 to 5 below are for a project of its own; what runs today is described in `supabase/las-palmas/README.md`.

The site runs on sample data until `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set. Everything the live mode needs is in the repo and tested: `bash scripts/test-db.sh` runs 70 database checks, 33 of them for the website.

## 1. Create the project (one approval)
Create a new project, **las-palmas-padel**, in **us-west-1**, in the `propesa_org` organization. Do this in the Supabase dashboard, or ask Claude to do it and approve the cost prompt.

## 2. Apply the migrations, in order
```
supabase link --project-ref <ref>
supabase db push
```
This applies `0001` core schema, `0002` trusted backend, `0003` schedule generation, `0004` club booking and `0005` web v2. `0005` adds `request_hold`, `next_free_slot`, `court_availability()`, `events`, `products`, `club_staff`, and the pg_cron job that expires holds.

## 3. Seed the club (once, in the SQL editor)
First create the owner's login: Authentication → Users → Add user. Then run:
```sql
select public.seed_las_palmas('<owner user id>');
```
This creates the club, the nine courts (in walking order from the hallway), opening hours, the 90-minute slot grid and the Shop catalog. **Confirm the hours and the slot grid with the club.**

To add staff:
```sql
insert into club_staff (club_id, user_id) values (...);
```

## 4. Deploy the functions
```
supabase functions deploy booking-hold --no-verify-jwt
supabase functions deploy tournament-ops
supabase secrets set IP_SALT=$(openssl rand -hex 16) ALLOWED_ORIGINS=https://<domain>
# optional: one webhook per new hold (Make/Zapier/n8n → WhatsApp or email to staff)
supabase secrets set STAFF_WEBHOOK_URL=https://…
```

## 5. Point the site at it
In Vercel, open the `padelpalmas` project → Settings → Environment Variables. Set these for Preview and Production:
- `VITE_SUPABASE_URL` = `https://<ref>.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY` = the `sb_publishable_…` key

Redeploy. The "Datos de muestra" badges disappear.

## 6. Checks
- Run Security Advisor and Performance Advisor (`get_advisors`). The old `court_availability` view, which bypassed RLS, is gone. Public reads now go through `court_availability(p_from, p_to)`, which returns only court, time and status.
- Book a slot on the preview. A `held` row appears with a `LP-XXXXXX` code. Booking the same slot again gets a 409, and the site offers the next free court.
- Staff confirm a hold by setting `status = 'confirmed', hold_expires_at = null`, either in the Table editor or through an admin view later.

## Still needed from the club
- The WhatsApp number that receives holds (`CLUB.whatsapp` in `web/src/content/club.ts`, and `club_booking_settings.staff_whatsapp`)
- Prices for each court and for the Shop items
- Real events, entered in the `events` table
- Confirmed hours and slot length
