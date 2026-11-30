# Las Palmas Club de Pádel: v2 (3D)

The club's site rebuilt as a real 3D website. The plan lives in the claude.ai project as "Las Palmas Club de Pádel 3D website rebuild plan".

## Layout
- `web/`: the site (Vite, React 19, TS, Tailwind 4, React Three Fiber 9, react-router 7, i18next, zustand)
- `src/engine`, `src/server`, `tests`, `scripts`: tournament engine and backend (from padel-tournaments-main, unchanged)
- `supabase/`: migrations 0001–0005, functions/tournament-ops and functions/booking-hold; `docs/GO-LIVE.md` is the launch checklist
- `capture/`: the Spirula → splat pipeline (`capture/README.md`). The site doesn't use splats right now
- `legacy/`: the static site that is still live on `main`

## Commands
- `cd web && npm run dev | build | test | typecheck | e2e`
- `npm test` and `npm run typecheck` at the root run the engine tests
- `bash scripts/test-db.sh` runs every database check on a throwaway Postgres 16 (run it as a non-root user)
- `node --test tests/booking-hold.test.ts` tests the booking-hold handler

## How the site works
- `web/src/app/Shell.tsx` mounts the Nav and one persistent `<Canvas>` (`three/ClubScene.tsx`). Routes never unmount the canvas. They call `setStop()` to move the camera and `useBackdrop()` to lay a photo over the 3D.
- The 3D club (`three/club/`) is built from `MAP_2D` in `content/courts.ts`, the satellite-traced court plan, in metres (`SITE` = 120 m). Courts light up free, taken or selected from the booking state in the store, and clicking a court picks it.
- Camera stops are in `three/shots.ts`. Every court is framed from the same bearing as the arrival. `CameraRig` offsets the projection so the court stays clear of the booking card.
- The walk-in is a real recording (`public/video/walkin*.mp4`). It plays full screen and fades into the 3D (`useTransition` in `app/backdrop.ts`).
- Tiers come from `three/quality.ts`: desktop (with shadows), mobile (lighter), or poster (no WebGL2, photos instead). You can force one with `?tier=`.
- Data comes from `web/src/lib/api.ts`, which keeps the same contract as legacy `js/api.js`. It runs in mock mode unless `VITE_SUPABASE_*` is set. Live mode uses the `court_availability` and `next_free_slot` RPCs, and holds go to the `booking-hold` edge function.
- Grids close their last row with `ui/PromoTile.tsx`.

## Rules
- The service_role key and the DB password never go in `web/`. All official writes go through edge functions.
- Keep the `api.ts` contract stable.
- Every UI string lives in `web/src/i18n/{es,en}.json`. ES comes first, and a test checks that both files have the same keys.
- Use the design tokens in `web/src/styles.css` and the components in `web/src/ui/`. No page styles its own nav, buttons or cards. Orange (`ball`) is for fills, outlines and badges, never for text.
- Respect `prefers-reduced-motion`: cut camera moves and use 200 ms fades.
- Budgets: LCP < 2.5 s on 4G. The 3D chunk loads after idle. Videos are 720p/540p H.264 at ≤ 3.5 MB.
- Never commit raw captures (`*.ply`) or `.env*`.
