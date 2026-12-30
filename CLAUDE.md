# Las Palmas Club de Pádel: v2 (3D)

The club's site rebuilt as a real 3D website. The plan lives in the claude.ai project as "Las Palmas Club de Pádel 3D website rebuild plan".

## Layout
- `web/`: the site (Vite, React 19, TS, Tailwind 4, React Three Fiber 9, react-router 7, i18next, zustand)
- `src/engine`, `src/server`, `tests`, `scripts`: tournament engine and backend (from padel-tournaments-main, unchanged)
- `supabase/`: migrations 0001–0005, functions/tournament-ops and functions/booking-hold; `docs/GO-LIVE.md` is the launch checklist. **`supabase/las-palmas/` is what the site really uses**: the club's bookings, packaged in their own schema inside the owner's `conectando-ensenada` project so they can be moved later (its README says how). Never touch anything else in that project
- `capture/`: the Spirula → web splat pipeline (`capture/README.md`)
- `legacy/`: the static site that is still live on `main`

## Commands
- `cd web && npm run dev | build | test | typecheck | e2e`
- `npm test` and `npm run typecheck` at the root run the engine tests
- `bash capture/scripts/prepare-splat.sh <ply>` rebuilds `web/public/3d/*.sog`
- `bash scripts/test-db.sh` runs every database check on a throwaway Postgres 16 (run it as a non-root user)
- `node --test tests/booking-hold.test.ts` tests the booking-hold handler

## How the site works
- `web/src/app/Shell.tsx` mounts the Nav and one persistent `<Canvas>` (`three/ClubScene.tsx`). Routes never unmount the canvas. They call `setStop()` to move the camera and `useBackdrop()` to lay a photo over the 3D.
- **The 3D is the modelled club** (`three/club/`): the nine low-poly courts, numbered, in their real positions (`MAP_2D` in `content/courts.ts`). The owner asked for these courts back in December 2026, so don't swap them for the scan. The Spirula scan (`public/3d/*.sog`, `capture/`) is kept but not loaded; its loader was `three/Splat.tsx`, see the git history.
- Camera stops are in `three/shots.ts`, in metres. On `/reservar` a layout puts `<MapSlot>` where it wants the map; the canvas is moved over it (`mapSlot` in the store) and draws `three/club/ClubPlan.tsx`, a landscaped model (`grounds.tsx`: plaza, gardens, road; deep green courts, a glowing orange choice with a pin) with its own camera. Drag turns it, a tap picks a court (`requestPick`). The owner wants resort and airline booking spacing: empty space, real photos, nothing toy-like, no number keypad. `MapBox.tsx` frames the map in a white square box and plays the hand (`DragDemo`): it really turns the map through `three/club/turn.ts` and stops at the first touch, so nobody takes the map for a picture. `CourtPicker.tsx` is the court selector (keyboard, and devices without 3D). The owner does not want sans serif in the selectors: court names, days and hours use `font-title`.
- `/reservar` is `pages/reservar/`: `useBooking.ts` (all the logic), `parts.tsx`, `Desk.tsx`. The layout is the owner's own sketch (December 29, 2026): the day and the hour are the main target, large, on the left; the map is second, top right, with a court already chosen; the booking details and the confirm button sit under the map. One white sheet with a lot of empty space, no cards. On a computer the court photo stays crisp in a strip on the left and shows softly through the sheet and the bar; on a phone the sheet is near white. Until the visitor picks a court the page proposes one that is free at the chosen hour (`picked` in `useBooking`). From 1024 px `Summary` takes name and WhatsApp; below that `Continue` opens `Details`. Only one is mounted (`b.wide`), so the field ids stay unique. The sheet's glass (`.desk-sheet`) is drawn by World between the photo and the shared canvas (`mapSlot.sheet`). `PHOTO_POS` keeps the court as the subject of tall crops. Text must stay at 4.5:1 or better over every court photo. The owner approved this page on December 29, 2026, and on December 30 asked to keep it white while the rest of the site went back to green.
- **Two looks** (the owner's choice, December 30, 2026): the site is dark green with orange buttons, and only the booking pages (`/reservar`, its confirmation and `/recepcion`) are white. `app/tone.ts` sets `data-tone='light'` on `<html>` for those, `index.html` sets it before the first paint, and the `light:` variant and the `html[data-tone='light']` rules in `styles.css` do the rest. A change to a shared component (Nav, Badge, Search) must be checked in both. The home page follows the owner's picture: the dusk film (`cielo-loop`) full screen, "Somos #MasQuePadel" centered, one orange button. `cielo-loop` and `apertura` are cut from the dusk Blender preview; swap both, same file names, when the final 4K render is ready. Eventos shares the bar, titles, cards and buttons of the other green pages (the owner said its older look seemed like another site). The gallery uses real photos only, never the 3D render.
- The walk-in is a ~2.5 s clip (`public/video/walkin*.{webm,mp4}`) played from "Ver el recorrido", and it ends on the "Llegaste" card. Tap or Esc cuts it short. Never turn it back into a long video with a skip button.
- Tiers come from `three/quality.ts`: desktop, mobile, or poster (no WebGL2, photos instead). You can force one with `?tier=`.
- Data comes from `web/src/lib/api.ts`, which keeps the same contract as legacy `js/api.js`. It runs in mock mode unless `VITE_BOOKING_URL` (the `las-palmas-booking` function) is set. That `booking` mode shows no made-up content: real holds and hours, the league table of `TABLE_DATE`, no sample events, matches or menu. The older `supabase` mode (`VITE_SUPABASE_*`, a project of its own) uses the `court_availability` and `next_free_slot` RPCs, and holds go to the `booking-hold` edge function.
- The owner wants no Playtomic on the site (December 29, 2026): this site replaces it. Every booking link goes to `/reservar`. Use `Link` from `ui/SiteLink.tsx`, never the router's.
- A web booking is confirmed at once (`auto_confirm` in `las_palmas.club_booking_settings`), so nobody arrives to a released court. The club sees, cancels and blocks courts at `/recepcion` with the staff key (`pages/Recepcion.tsx`, not linked from the site). Never commit that key.
- **Every page leads to the restaurant, the tournaments and the events** (the owner's rule, December 30, 2026): `ui/ClubLinks.tsx` closes each page; on one of those three the Shop takes its place. The home has them as scroll-down sections (`pages/HomeSections.tsx`), `/club` as its cards. An e2e test checks it.
- **One menu bar for the whole site** (the owner's rule, December 30, 2026): `ui/Nav.tsx` shows the same tabs, order, sizes and button on every page, with no icons on the links. The owner found a row of seven links too crowded, so there are three tabs: Inicio, and the drop-downs Jugar and El club; a new page goes inside one of them. No page gets its own version; the booking pages only turn its colors to white. `e2e/nav.spec.ts` checks it to the pixel.
- Side margins are wide (`--gutter`, 10vw on a computer; the owner's choice, December 30, 2026). Every green page uses it with a 1280px column; no page sets its own side padding (only `/club` narrows it below 1280px, for its five cards).
- `ui/Directions.tsx` shows Google's own map (`CLUB.mapEmbedUrl`, no key needed).
- **Photos move** with the phone's tilt, the mouse and the scroll (the owner's ask, December 30, 2026): wrap a photo in `ui/Depth.tsx`, inside a frame that is `relative overflow-hidden`; `app/tilt.ts` runs the one loop and `STRENGTH` in `Depth.tsx` is the dial (the owner wants it subtle). The menu bar, maps and the white booking pages stay still, and so does everything under reduced motion. iPhone gives its sensor only after a tap, so the home shows `ui/TiltButton.tsx` there (text only: the owner wants no new icons).
- Grids close their last row with `ui/PromoTile.tsx`.

## Rules
- Courts have no surface categories (no "arcilla"/"cristal" in the UI): they are all the same except the 1v1, court 9. `floor` is only the paint in the 3D.
- The service_role key and the DB password never go in `web/`. All official writes go through edge functions.
- Keep the `api.ts` contract stable.
- Days and hours are always the club's (America/Tijuana), whatever clock the visitor's device has: use `web/src/lib/clubTime.ts`, never `getHours()`, `setHours()` or a zoneless `new Date('…T00:00')`.
- Every UI string lives in `web/src/i18n/{es,en}.json`. ES comes first, and a test checks that both files have the same keys.
- Use the design tokens in `web/src/styles.css` and the components in `web/src/ui/`. No page styles its own nav, buttons or cards. On the green pages orange (`ball`, `.btn-cta`) is the action. On the white booking pages green (`brand`, `.desk-cta`) is the action and orange is only the chosen court and the map pin. Small orange labels use `--color-ball-text`.
- Respect `prefers-reduced-motion`: cut camera moves and use 200 ms fades.
- Budgets: LCP < 2.5 s on 4G. The 3D chunk loads after idle. Videos are 720p/540p H.264 at ≤ 3.5 MB.
- Never commit raw captures (`*.ply`) or `.env*`.
