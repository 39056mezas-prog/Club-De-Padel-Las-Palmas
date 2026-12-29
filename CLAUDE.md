# Las Palmas Club de Pádel: v2 (3D)

The club's site rebuilt as a real 3D website. The plan lives in the claude.ai project as "Las Palmas Club de Pádel 3D website rebuild plan".

## Layout
- `web/`: the site (Vite, React 19, TS, Tailwind 4, React Three Fiber 9, react-router 7, i18next, zustand)
- `src/engine`, `src/server`, `tests`, `scripts`: tournament engine and backend (from padel-tournaments-main, unchanged)
- `supabase/`: migrations 0001–0005, functions/tournament-ops and functions/booking-hold; `docs/GO-LIVE.md` is the launch checklist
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
- Camera stops are in `three/shots.ts`, in metres. On `/reservar` a layout puts `<MapSlot>` where it wants the map; the canvas is moved over it (`mapSlot` in the store) and draws `three/club/ClubPlan.tsx`, a landscaped model (`grounds.tsx`: plaza, gardens, road; deep green courts, a glowing orange choice with a pin) with its own camera. Drag turns it, a tap picks a court (`requestPick`). The owner wants resort and airline booking spacing: empty space, real photos, nothing toy-like, no number keypad. The court dropdown is for the keyboard and for devices without 3D.
- `/reservar` is `pages/reservar/`: `useBooking.ts` (all the logic), `parts.tsx`, `Desk.tsx`. The owner chose this layout from five, found it too plain, and then asked for light iOS-style glass with the court photo as the background. So: `useBackdrop` shows the chosen court full screen, and light sheets float on it. The owner then sent a picture to match (December 29, 2026): icon bar, big white title with an orange stroke, and three sheets: map, date, "Tu reserva". From 1024 px the third sheet (`Summary`) takes name and WhatsApp and confirms; below that `Details` does it on its own sheet. Only one of them is mounted at a time (`b.wide`), so the field ids stay unique. The map's glass is `.world-slot` in World, under the shared canvas (`alpha: true`); the rest is `.glass-light`. Never put glass on glass: use plain white fills on it. `PHOTO_POS` keeps adverts out of tall crops. `html[data-tone='light']` turns this page and `/reservar/confirmada` light by overriding the tokens. Text on the glass must stay at 4.5:1 or better over every court photo.
- The layouts follow the owner's nine reference pictures. Each part of the site has its own bar in `ui/Nav.tsx` (`barFor`).
- The walk-in is a ~2.5 s clip (`public/video/walkin*.{webm,mp4}`) played from "Ver el recorrido", and it ends on the "Llegaste" card. Tap or Esc cuts it short. Never turn it back into a long video with a skip button.
- Tiers come from `three/quality.ts`: desktop, mobile, or poster (no WebGL2, photos instead). You can force one with `?tier=`.
- Data comes from `web/src/lib/api.ts`, which keeps the same contract as legacy `js/api.js`. It runs in mock mode unless `VITE_SUPABASE_*` is set. Live mode uses the `court_availability` and `next_free_slot` RPCs, and holds go to the `booking-hold` edge function.
- Grids close their last row with `ui/PromoTile.tsx`.

## Rules
- Courts have no surface categories (no "arcilla"/"cristal" in the UI): they are all the same except the 1v1, court 9. `floor` is only the paint in the 3D.
- The service_role key and the DB password never go in `web/`. All official writes go through edge functions.
- Keep the `api.ts` contract stable.
- Every UI string lives in `web/src/i18n/{es,en}.json`. ES comes first, and a test checks that both files have the same keys.
- Use the design tokens in `web/src/styles.css` and the components in `web/src/ui/`. No page styles its own nav, buttons or cards. Orange (`ball`) is for fills, outlines and badges; small orange labels use `--color-ball-text`.
- Respect `prefers-reduced-motion`: cut camera moves and use 200 ms fades.
- Budgets: LCP < 2.5 s on 4G. The 3D chunk loads after idle. Videos are 720p/540p H.264 at ≤ 3.5 MB.
- Never commit raw captures (`*.ply`) or `.env*`.
