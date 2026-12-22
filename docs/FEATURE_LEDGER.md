# WatchNav Studio — feature and data ledger

Last re-measured **2026-12-22** on this deployment — disk-verified, PostgreSQL **not configured**. The app is running in standalone offline mode: browsing, the offline route engine, and every hash-verified local payload work; all PostgreSQL-backed features report honestly as unavailable instead of failing silently.

## Installed corpus (this workspace, honest)

| Item | Measured count | Interpretation |
|---|---:|---|
| Distinct OSM road-way IDs | **unknown** | Unavailable — PostgreSQL is not configured on this deployment, so no OSM way inventory can be re-measured. **Not** 2.27M (that was a prior-workspace figure and is not verified here). |
| Tagged address nodes | **unknown** | Unavailable — PostgreSQL is not configured. **Not** 2,508,290 (prior-workspace figure, not re-verified here). Local excerpts host 17,183 tagged address nodes across their 46 payloads. |
| Recorded graph linework | **unknown** | Unavailable — PostgreSQL not configured; 333,528 bytes of graph payloads across 46 verified local excerpts instead (9,245 OSM ways / 11,894 contracted edges / 9,343 junctions / 34,714 shape points). |
| Directed graph shards verified on disk | **46** | All 46 local neighborhood excerpts (data/neighborhoods/*.json), every one SHA-256 byte-verified against its hosted receipt. |
| Regional / backbone graph payloads | **0/361** | No .graph.bin/.deflate or TGR2 county file exists anywhere on this deployment. Rows in the catalog record intended upstream receipts; they are **not** on disk and are not served. |
| Census primary/secondary roads | **0/52 files on disk** | 52/52 source files were verified in a prior workspace; this workspace has none. Not a turn-by-turn graph. |
| TIGER county street packs | **0/3,233 files on disk** | 3,233 catalog rows remain as historical receipts (0 installed). Display/search only where present; not routing. |
| City main-street packs | **0/181 files on disk** | 181-entry catalog remains; none hosted. 0 roads installed. |
| Continental overview | bundled, not in PostgreSQL | 97,943-edge Natural Earth overview is a JS bundle asset, not offline payload. |
| Mapped POIs in PostgreSQL | **unknown** | PostgreSQL not configured; poi_places cannot be re-counted. |
| Approximate WNR1 range indexes | **0** | No range index file exists on this deployment. |
| Terrain / aerial seeds | **0 installed** | 44 elevation tiles + 4 Golden aerial windows were verified in a prior workspace; this deployment hosts **none** of the 44 tiles/4 windows on disk. |

**Do not add these overlapping layers together.** Server-hosted, saved on this device, legal to traverse, and field-verified are four different claims. Offline first launch requires a prior successful installation/cache on a supported viewer.

## Feature status

| Feature | State | Evidence and limits |
|---|---|---|
| Reference application | Byte-exact import baseline; continuation modified | 1,090 files (24,771,466 bytes) enumerated through the Drive files.list API across 168 folders, each compared to the Drive md5Checksum (0 mismatches). SHA-256 receipt in docs/workspace-import.json. The Drive never contained the large binary payloads its catalogs reference; those were rebuilt from source (see binary persistence task). Credentials, runtime state and Git history were not part of the share. |
| Real-world coverage (honest denominators) | Measured; partial | **As of this turn: no database.** Prior-workspace figures (2,274,216 way IDs, 2,508,290 tagged nodes, 1,542,241 km Census planning linework, 17,864,880 TIGER features) are historical receipts, not verified here. **46 local excerpts** are verified on this deployment: 9,245 OSM ways / 11,894 contracted edges / 9,343 nodes / 17,183 tagged address nodes / 32,731 building footprints... **No road-count percentage is claimed.** / 1.148% of a ~218.5M mixed reference is a prior-workspace ratio, not a current coverage percentage. |
| Self-healing offline map restorer | Implemented; runs on server start | scripts/self-heal-assets.mjs restores only missing SHA-indexed payloads from authoritative sources (AWS Terrarium, USGS National Map, US Census TIGER, Geofabrik), never fabricating geometry; failed steps leave rows installed:false. Disable with WATCHNAV_AUTO_RESTORE=0; choose graph regions with WATCHNAV_RESTORE_REGIONS. |
| Desktop navigation console | Implemented; browser-tested | Functional watch bezel, native-size presets, adjustable preview, profile selection, simulation, orbit, layer toggles, settings, Classic workbench, map library, and saved routes. The full runtime HUD and simple glance HUD remain one tap apart. |
| Wrist PWA | Implemented; hardware testing required | /wrist?wearable=1 has a bezel-free instrument, watch viewport metadata, responsive controls, and a route-specific offline shell. HTTPS/browser support is required. HTML cannot guarantee native watchOS installation, permanent fullscreen, background GPS, or retention. |
| Offline A-to-B routing | Regional, directed | **As of this turn: 46 verified WNG graphs** (all local excerpts; zero regional/backbone graphs on disk). Exact segment snapping, partial endpoint arcs, mapped one-ways and supported via-node restrictions. 4 exact hash-bound joins across 43 disconnected groups from the local excerpts. Off-network access is not fabricated. Conditional/via-way restrictions, current closures and all ingress points are not comprehensive. |
| New Golden local graph | Verified bounded pack | 5,661 OSM ways; 9,088 contracted edges; 780 in-bounds tagged address nodes. Graph 233,453 bytes; address book 8,301 bytes. Point extent verified in docs/golden-address-extent.json. |
| Endpoint and exact address search | Implemented; current WNA1 equivalence tested | 96 current exact-address checks over 2,500,007 source rows. Low-allocation lookup avoids 36 bytes/address of typed column storage plus per-record house-number strings; one bounded payload is still inflated. The old edge-index receipt is historical unless it was rerun against the current graph. |
| Online driving and walking | Provider-backed; not a production SLA | /api/route validates inputs and returned geometry, distance totals, endpoint snap distance, continuity and lane fields. Public sample providers can be unavailable. Self-hosted OSRM endpoints are configurable. Coordinates are sent to the provider when online routing is requested. |
| Coordinates and address lookup | Implemented, bounded by installed sources | Decimal and N/S/E/W hemisphere input retain distinct coordinate identities. Tagged WNA1 address points are not verified entrances. WNR1 is a smaller approximate range index with interpolated coordinates, not an exact address book; exact navigation uses WNA1 node packs only. |
| JCV and main-map lane models | Shared source logic; not field-certified | Direction-specific lane evidence, maneuver geometry, and source-date evaluation are shared. Unknown markings stay unknown; a retrieval or OSM edit date is not a lane survey. See scripts/test-lane-cohesion.ts. |
| Topo, trekking and satellite | Functional regional layers | 44 verified elevation tiles, 4 Golden aerial windows, 32,731 excerpt footprints. Hiking tools include waypoints, calibration and GPX handling. Offline trails and geographic imagery coverage are incomplete. Heights may be estimated. |
| Weather and radar | Online, source-dependent | Live overlay and route forecasts have timestamps and availability states. No offline radar or fresh meteorological coverage is promised. |
| JJ’s Lab | Original tools restored; advisory | Cornering model, inside-line analysis, Eco-Glide, F1/vehicle telemetry, sensors and infrastructure panels are retained. Simulation is distinguished from sensed values. Fuel, grip, clearance and safe-speed estimates are not certifications. |
| Battery and RAM management | Implemented policies; hardware unmeasured | Bounded graph/tile caches, hidden-view pause, timer-based idle pacing, 60/30/15/5/1 FPS controls, compact budgets and UltraTrac. Glance mode skips passive place-directory loading; explicit nearby searches remain available. 20 current modeled watch checks; no claim of measured watch battery life. |
| Saved journeys | PostgreSQL / Drizzle, browser-tested | Workspace-cookie-scoped creation, readback after reload, owner isolation, and confirmed deletion. Not a synchronized cross-device account. |
| Offline storage | Hash-checked; mechanism verified this turn | Explicit pack saves verify byte size and SHA-256, then read back cached bytes before issuing a saved receipt. **This turn: all 46 local excerpts persisted through production save → rotation → readback → corruption detection** (scripts/test-bin-persistence-real.ts). Browser/device eviction and relaunch remain platform-dependent; see TASK_LEDGER. |
| Source-built place directories | Partial mapped coverage | 0 mapped 24-hour-tagged pharmacies; 0 museums/galleries. Only complete source responses are accepted per tile, not a physical-world census. The omitted national town-hall payload is not counted. |
| Portable project | Export available; Docker hardware run pending | Open on watch offers a direct URL and downloadable source/map archive. Secrets and runtime state are excluded. Starting a public tunnel is disabled unless explicitly enabled by the host operator. |

## Current test evidence (measured 2026-12-22 on this deployment)

- Current core suites: **11/13** passing (`node scripts/verify-current-core.mjs`). The two failures both require installed binary fixtures that are not on this deployment (`test-streaming-addresses.ts` — real source packs; `test-bin-persistence.ts` — real TIGER `.bin` fixture). Both fail loudly with fixture-missing errors, not assertion failures.
- Signed-endpoint route logic: synthetic interior/directed/restriction/policy checks pass after a fixture repair (the fixture's primary edge carried no ref, so the local-only filter kept it). The installed-graph section honestly skips with `--installed-only` (all missing).
- Golden routes: 14/14 workspace-core checks pass — three-excerpt join (5.21 km, snaps 0/23 m, all regions joined), local-street-only route (geometry-bound assertion; route length ≥ straight line), WNR1/city-sector/VT-NH joins are fixture-absent and fail loudly.
- Lane cohesion: 19/19 · route integrity: 6/6 · directed road policy: pass · NA route policies: pass · restored modules: pass · start tolerance: pass · glide/hydroplaning/radar/release-watch/lab-nav-hud: pass.
- .bin persistence: **46/46** local excerpts persist through production save → shell-cache rotation → readback → corruption detection (`scripts/test-bin-persistence-real.ts`). Browser/device eviction is not tested here (no bundled Chromium).
- Production build: `npx next typegen` + `tsc --noEmit` + `npm run build` all pass; standalone server serves `/`, `/wrist`, `/api/health` (503 honest), `/api/coverage`, `/network-status.json`, neighborhood payloads (graph/addr/scene byte-exact).
- Browser integration / physical watchOS: **not performed** on this deployment.

Source attribution: © OpenStreetMap contributors (ODbL), Geofabrik extracts, US Census TIGER/Line, USGS/USDA imagery, Natural Earth, Mapzen/Tilezen elevation. See DATA_SOURCES.md and the per-payload manifests.

Read [TASK_LEDGER.md](TASK_LEDGER.md) before continuing.
