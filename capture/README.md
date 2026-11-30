# 3D capture pipeline

> **Status (30 Nov):** the site now uses the nine-court 3D model built from the club's plan (`web/src/three/club/`) instead of the splat. The splat covered only two courts. The pipeline below is kept for when a full capture exists. The old `.sog` files are in git history (commit 17166e2).

Raw footage, Spirula datasets and training runs live in `capture/raw/` and `capture/runs/` (git-ignored). Only the compressed splats in `web/public/3d/` ship.

## Current capture: `splat_edited.ply` (30 Nov 2026)

| | |
| --- | --- |
| Source | Spirula Studio, all walk-through videos merged |
| Splats | 999,300 (SH degree 3), 248 MB PLY |
| Axes | **Z-up**, not Y-up. The ground is tilted about 4° |
| Scale | Arbitrary. About 16 m per unit, measured from the blue court's length. Provisional until the drone pass adds GPS scale |
| Coverage | The turf walkway between the blue court ("La Jaula" sign, Teriyaki banner) and the glass court ("Phone Center Reforma" banner). The other courts, the entrance building, the shop and La Bolea did not reconstruct |
| Quality | Sharp along the walk path at eye height and smeared away from it. An aerial view from above shows the sky gaussians and isn't usable |

`bash capture/scripts/prepare-splat.sh splat_edited.ply` produces:

- `web/public/3d/club.sog` (970k splats, SH0, 13.5 MB) for desktop
- `web/public/3d/club-mobile.sog` (437k splats, SH0, 6.2 MB) for phones

Both are inside the plan's budgets (30 MB desktop, 10 MB mobile).

## Finding camera stops

`npm run dev` in `web/`, then open `/dev/splat-preview.html?url=/3d/club-mobile.sog&pos=x,y,z&at=x,y,z&fov=60` (splat units). Add `views=` with `;`-separated `x,y,z,tx,ty,tz,fov` lists to render several at once. Paste good poses into `web/src/three/shots.ts`.

## What the next capture needs (gap list)

1. **Courts 3–9, the entrance building, the shop and La Bolea.** Film each one as its own clip: walk slowly at chest height, with 60–70% overlap between clips so Spirula can join them. Also do one slow 360° turn at the court gate.
2. **Train one dataset per area** (plan, Phase 1) rather than one merged run. The merged run dropped most of the clips.
3. **Export Y-up** in Spirula. If an export is Z-up again, the script above corrects it.
4. **The drone pass (D1–D4)** for the sky loop, the dive and true metric scale.
