# Honesty audit — 2026-12-22 red-team pass

Guard: `node scripts/audit-honesty.mjs [--base-url=http://127.0.0.1:3000]` → `test-results/honesty-audit.json`. Exit 1 on any catalog/disk drift. Run it after every data publish (`scripts/reconcile-assets.mjs` → `publish-disk-coverage` → `publish-network-status` → `build-master-map`).

## What was wrong (found live against the running preview)

| # | Defect | Evidence before fix | Fix |
|---|---|---|---|
| H1 | PRISEC catalog claimed `installed:true` ×52 with 0 files on disk | `prisec/index.json` 52/52 vs 0 files; `loadPrsIndex()` treats `installed !== false` as loadable, so the router tried to fetch 52 missing states | `reconcile-assets.mjs` now disk-verifies PRISEC (+ demo-tiles, places, structure-cells, terrain/packs/scenes path lists); historical flag preserved as `referenceInstalled` |
| H2 | `master-map.json` (2026-12-18, prior workspace) displayed as current: 247 Geofabrik packs · 3,233 county files · 52/52 Census | Stats UI showed this next to live `/api/coverage` rows saying 0/52, 0 counties | `build-master-map.mjs` supports disk-only coverage (DB fields null, `measurement` provenance recorded); regenerated: T3=46, T2=0, T1=0, T0=1. UI rows now show the measured date |
| H3 | `/api/coverage` claimed 1,055 “verified joins”, 37 seam groups, 38,724 crossings | `inventory.ts` counted raw `seams.json` pairs with no installed-shard hash filter, while only 46 shards are installed | Joins/groups/crossings now count only pairs whose pinned shard SHA-256 matches an installed graph: **4 exact joins, 1051 stale, 43 groups, 105 crossings**, agreeing with `network-status.json` |
| H4 | Stats UI hard-coded “+ 100% of 52 US PRISEC state graphs = 1,545,465 km hosted” | `StatsAndLabSheet.tsx` string literal, false on this deployment (0 hosted) | Replaced with measured snapshot values (`present/cataloged`, km) |
| H5 | Test suites crashed `ENOENT` instead of skipping | `test-workspace-core` (DC range index, city_was, VT–NH), `test-signed-endpoints`, `test-edge-index` all died after their local checks when regional fixtures were absent | Honest SKIP with reason recorded in each report; assertions still run unchanged when fixtures are present |
| H6 | Terrain index shape mismatch | `inventory.ts` expected `{tiles:[{path,bytes,sha256}]}`, file ships `{files:[path]}` → terrain always reported 0 even if restored | Both shapes accepted; hash-verified when receipts exist, physical presence otherwise |
| H7 | `/api/health` returned 503 in standalone mode while the app served normally | Preview platforms/load balancers read this as “app down” | Liveness 200 with `database:"not_configured"`, `offline:true`, `degraded:true`; configured-but-unreachable DB still 503 |

## Measured corpus on this deployment (2026-12-22, disk-verified)

- **Directed graphs:** 46 neighborhood excerpts (`data/neighborhoods/*.wnz`, WNZ1 containers) — 138 payloads, all SHA-256 byte-exact vs `public/neighborhoods.json`.
- **Roads in excerpts:** **9,245** distinct OSM way IDs · 11,894 directed edges · 9,343 nodes · **1,067.04 directed-edge km** (directed edges double-count two-way ways; unique physical-way km is lower and is not claimed).
- **Addresses in excerpts:** **17,183** tagged OSM address nodes (mapped points, not verified entrances, not a postal census).
- **Buildings:** 32,731 footprints in excerpt scene payloads.
- **Regional/backbone directed graphs:** **0 / 361** catalogued non-neighborhood regions on disk.
- **Census PRISEC:** **0 / 52** state files on disk (0% of the US/DC/PR source-file set).
- **TIGER counties:** **0 / 3,233** US county files on disk (0% of the county source directory).
- **City main-street sectors:** **0 / 181** on disk.
- **Terrain/aerial/places payloads:** 0 hosted (catalogs retained, `installed:false`).
- **Connectivity:** 43 connected groups; largest is the 4-excerpt Golden join; 4 exact hash-bound seam joins; 1,051 catalogued seam pairs are stale (their shards are not installed here).
- **Continental overview (JS bundle only):** 97,943 generalized Natural Earth edges / 1,053,853 km — planning geometry, not turn-by-turn coverage.

### Percentages of the real world (honest units only)

| Quantity | Value | Denominator | Meaning |
|---|---:|---|---|
| Excerpt tagged addresses ÷ NA address reference | 17,183 / 218,500,000 = **0.0079%** | ~218.5M US+CA+MX delivery points/dwellings (mixed units) | Ratio to a statistical reference. **Not** an address-completeness percentage |
| Excerpt directed-edge-km ÷ NA road reference | 1,067 / 8,300,000 km = **0.0129%** | ~8.3M km US+CA+MX public-road length | Length ratio of directed excerpt arcs (double-counts two-way ways). **Not** routable coverage % |
| PRISEC source files hosted | **0%** (0/52) | 52 US/DC/PR source files | Source-set completeness only |
| TIGER county files hosted | **0%** (0/3,233) | 3,233-county Census source directory | Source-set completeness only |
| City main-street sectors hosted | **0%** (0/181) | 181-sector bounded catalog | Source-set completeness only |
| Arbitrary address→address NA routing | **not available** | — | True only inside connected installed excerpts (e.g. Golden 4-excerpt join) under represented restrictions |

No unit-consistent census of all physical North American roads or addresses exists; road-count and address-completeness percentages stay **null** everywhere by design.

## .bin persistence — confirmed

46/46 neighborhood `.wnz` shards verify on disk (audit above). `scripts/test-bin-persistence-real.ts` saves real graph bytes through production `saveMap`, survives modeled shell-cache rotation, reads back SHA-256-exact, and detects deliberate corruption. The `.bin` suffix alone guarantees nothing: durability comes from (a) git-tracked `.wnz` containers on the host, (b) SHA-256-verified browser Cache Storage saves, (c) `scripts/self-heal-assets.mjs` rebuilding missing payloads from authoritative sources on a host that can reach them. Browser eviction and Apple Watch retention remain unverified without hardware.

## Lossless recompression measurement (not applied)

Re-inflating all 138 excerpt payloads and re-deflating with stock zlib-9 saves **22,591 B of 2,475,294 B (0.91%)** with byte-exact inflated equality (138/138). The payloads are already Zopfli-class; applying this would change every payload SHA-256, invalidating seam pins and the routing catalog for a 22 KB saving. **Decision: measured, documented, not applied.** Revisit only alongside a full seam/catalog rebuild.

## Why continental expansion did not happen this turn

Probed 2026-12-22 from this sandbox: `download.geofabrik.de`, `www2.census.gov`, `api.openstreetmap.org`, `overpass-api.de`, Terrarium S3 — all fail TLS (`curl` exit 35, HTTP 000). Outbound data-source access is blocked here, so no Geofabrik/TIGER/PRISEC payload can be downloaded or compiled in this environment, and none was invented. `self-heal-assets.mjs --dry-run` confirms the restore path detects exactly what is missing (44 DEM tiles, 4 aerial windows, 52 PRISEC files, 6 default Geofabrik regions) for a host with source access. On such a host the pipeline is: `node scripts/self-heal-assets.mjs` (or per-region `scripts/geofabrik/pipeline.mjs`), then reconcile → publish coverage/network-status/master-map → `scripts/audit-honesty.mjs` must pass before any count is claimed.

## Verification this turn

- `next typegen` + `tsc --noEmit` + production build: pass.
- Suites: workspace-core 14 + 3 honest skips · signed-endpoints synthetic pass + 4 fixture skips · edge-index honest skip · lane-cohesion 19/19 · route-integrity 6/6 · directed-road-policy pass · NA-route-policies pass (overview scope) · start-tolerance 9/9 · lab-nav-hud 8/8 · release-watch pass · bin-persistence (all-46 inflate/hash) pass · bin-persistence-real pass.
- Live preview probes: `/`, `/wrist`, `/api/health` (200 degraded), `/api/coverage` (joins=4), `/master-map.json` (regenerated), static PRISEC catalog (0 installed), neighborhood graph/addr/scene byte-exact, wrong-digest rejection (409). Honesty audit with `--base-url`: **22/22**.
- Browser/Playwright and physical watchOS: not performed (no Chromium binary in this sandbox; no watch hardware).
