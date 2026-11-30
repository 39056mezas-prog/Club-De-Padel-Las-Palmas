# Las Palmas Club de Pádel: v2 (3D)

The club's site rebuilt as a real 3D website. The plan lives in the claude.ai project as "Las Palmas Club de Pádel 3D website rebuild plan".

## Layout
- `web/`: the site (Vite, React 19, TS, Tailwind 4, React Three Fiber 9, Spark 2 Gaussian splats, react-router 7, i18next, zustand)
- `src/engine`, `src/server`, `tests`, `scripts`: tournament engine and backend (from padel-tournaments-main, unchanged)
- `supabase/`: migrations 0001–0004 and functions/tournament-ops
- `capture/`: the Spirula → web splat pipeline (`capture/README.md`)
- `legacy/`: the static site that is still live on `main`

## Commands
- `cd web && npm run dev | build | test | typecheck | e2e`
- `npm test` and `npm run typecheck` at the root run the engine tests
- `bash capture/scripts/prepare-splat.sh <ply>` rebuilds `web/public/3d/*.sog`

## How the site works
- `web/src/app/Shell.tsx` mounts the Nav and one persistent `<Canvas>` (`three/ClubScene.tsx`). Routes never unmount the canvas. They call `setStop()` to move the camera and `useBackdrop()` to lay a photo over the 3D.
- Camera stops are in `web/src/three/shots.ts`, in splat units × `SPLAT_TO_METRES`. Only courts listed in `COURT_STOP` have live 3D. The other courts show `COURT_PHOTO` until they are captured.
- Tiers come from `three/quality.ts`: desktop splat, mobile splat, or poster (no WebGL2). You can force one with `?tier=`.
- Data comes from `web/src/lib/api.ts`, which keeps the same contract as legacy `js/api.js`. It runs in mock mode unless `VITE_SUPABASE_*` is set. Holds go to the `booking-hold` edge function (not written yet).

## Rules
- The service_role key and the DB password never go in `web/`. All official writes go through edge functions.
- Keep the `api.ts` contract stable.
- Every UI string lives in `web/src/i18n/{es,en}.json`. ES comes first, and a test checks that both files have the same keys.
- Use the design tokens in `web/src/styles.css` and the components in `web/src/ui/`. No page styles its own nav, buttons or cards. Orange (`ball`) is for fills, outlines and badges, never for text.
- Respect `prefers-reduced-motion`: cut camera moves and use 200 ms fades.
- Budgets: mobile splat ≤ 10 MB, desktop ≤ 30 MB, LCP < 2.5 s on 4G. The 3D chunk loads after idle.
- Never commit raw captures (`*.ply`) or `.env*`.
