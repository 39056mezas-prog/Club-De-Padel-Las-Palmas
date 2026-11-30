# Las Palmas Club de Pádel: v2 (3D)

The club's site rebuilt as a real 3D website. The plan lives in the claude.ai project as "Las Palmas Club de Pádel 3D website rebuild plan".

## Layout
- `web/`: the site (Vite, React 19, TS, Tailwind 4, React Three Fiber 9, Spark 2 Gaussian splats, react-router 7, i18next, zustand)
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
- **The 3D is the club's own Spirula scan** (`public/3d/*.sog`, loaded by `three/Splat.tsx`). Never replace it with hand-built geometry: the owner explicitly doesn't want modelled courts.
- Camera stops are in `three/shots.ts`, in splat units × `SPLAT_TO_METRES`. Only courts in `COURT_STOP` were captured. The other courts show real walk-through footage (`COURT_VIDEO`) until the next capture covers them. Find new poses with `web/dev/splat-preview.html` (dev server only).
- The walk-in is a **transition, not a screen**: a ~2.5 s clip of the real walk (`public/video/walkin*.{webm,mp4}`) with no UI. Tap or Esc cuts it short. It has the same grade as the scan and crossfades in 150 ms to the scan's `gate` pose, then the camera moves to the court (1.2–2.4 s). Back plays the reversed copy. La entrada prefetches the clip. Never turn it back into a long video with a skip button.
- Tiers come from `three/quality.ts`: desktop scan, mobile scan, or poster (no WebGL2, photos instead). You can force one with `?tier=`.
- Data comes from `web/src/lib/api.ts`, which keeps the same contract as legacy `js/api.js`. It runs in mock mode unless `VITE_SUPABASE_*` is set. Live mode uses the `court_availability` and `next_free_slot` RPCs, and holds go to the `booking-hold` edge function.
- Grids close their last row with `ui/PromoTile.tsx`.

## Rules
- The service_role key and the DB password never go in `web/`. All official writes go through edge functions.
- Keep the `api.ts` contract stable.
- Every UI string lives in `web/src/i18n/{es,en}.json`. ES comes first, and a test checks that both files have the same keys.
- Use the design tokens in `web/src/styles.css` and the components in `web/src/ui/`. No page styles its own nav, buttons or cards. Orange (`ball`) is for fills, outlines and badges, never for text.
- Respect `prefers-reduced-motion`: cut camera moves and use 200 ms fades.
- Budgets: mobile splat ≤ 10 MB, desktop ≤ 30 MB, LCP < 2.5 s on 4G. The 3D chunk and the scan load after idle. Videos are 720p/540p H.264 at ≤ 3.5 MB.
- Never commit raw captures (`*.ply`) or `.env*`.
