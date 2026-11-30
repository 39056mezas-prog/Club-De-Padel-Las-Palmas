# Las Palmas Club de Pádel: v2 (3D)

Branch `v2-3d`. The current static site is still live from `main`, and its files are in `legacy/` for reference.

```
cd web && npm install && npm run dev     # the site, on mock data
npm test                                 # tournament engine tests (root)
cd web && npm test && npm run e2e        # unit + booking flow (desktop + phone)
```

- The site is in `web/` (React Three Fiber + Spark Gaussian splats). Read `CLAUDE.md` for how it fits together.
- The 3D capture pipeline is in `capture/`. `capture/README.md` covers what the current splat covers and what still needs filming.
- Tournaments are in `src/`, `tests/` and `supabase/` (from padel-tournaments-main), with the docs in `docs/`.
