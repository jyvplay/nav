#!/usr/bin/env node
/** Publish a measured layer inventory; overlapping centerlines are never summed as coverage. */
import { readFileSync, writeFileSync } from 'node:fs';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const coverage = read('public/coverage.json');
const { routing, tiger, postgres, fieldAtlas, realWorldPercentages, geofabrikSummary, catalogs, naOverview, backbone, internationalRegional, civic } = coverage;
// Disk-only deployments (no PostgreSQL) publish an honest disk-measured master map:
// tier counts come from size+SHA-256-verified files on this deployment, DB fields stay
// null, and `measurement` records that provenance. Refusing to regenerate here left a
// stale prior-workspace master-map.json (247 Geofabrik packs / 3233 counties / 52 PRISEC)
// being displayed as current alongside live 0/52 coverage — see docs/HONESTY_AUDIT.md.
const diskOnly = !postgres;
if (!diskOnly && !Array.isArray(geofabrikSummary?.installedStateIds)) throw new Error('Run scripts/ledger-snapshot.mjs against the current database before publishing.');

const doc = {
  version: 2,
  generatedAt: coverage.measuredAt,
  measurement: diskOnly
    ? { source: 'disk-measured coverage.json (scripts/publish-disk-coverage.mjs)', databaseStatus: 'unavailable', note: 'Tier counts are size+SHA-256-verified files on this deployment only. Database-backed fields are null, never carried over from a prior workspace.' }
    : { source: 'database-backed coverage.json (scripts/measure-corpus.ts)', databaseStatus: 'ok' },
  civic,
  method: 'Layers have separate source coverage, quality and device cache requirements. Hosted, saved, and legally routable are different properties.',
  referenceNaRoadKm: realWorldPercentages.denominators.northAmericaRoadKm,
  tiers: [
    { tier: 3, name: 'Directed OpenStreetMap (Geofabrik regions and local excerpts)',
      partitions: routing.installedVerified + (geofabrikSummary?.installedStatePacks ?? 0) + (geofabrikSummary?.verifiedSubregions?.length ?? 0) + (backbone?.regions ?? 0) + (internationalRegional?.length ?? 0),
      compactPacks: geofabrikSummary?.verifiedSubregions ?? [],
      verifiedRegionalGraphs: geofabrikSummary?.installedStateIds ?? [], neighborhoodShards: routing.installedVerified,
      dbRoadKm: fieldAtlas?.roadKm ?? null, dbWayRecords: postgres?.osmWays ?? null, dbAddressNodes: postgres?.addresses ?? null,
      policy: 'Enforces mapped one-ways and supported via-node restrictions. Coverage, access, live closures and lane legality are not certified.' },
    { tier: 2, name: 'TIGER county streets', partitions: tiger.installedVerified, usCounties: tiger.usCounties,
      roadFeatures: tiger.roads, bytes: tiger.bytes, policy: 'Offline display and street search after saving. Linework is not legal-turn guidance.' },
    { tier: 1, name: 'TIGER PRISECROADS primary and secondary routes', partitions: catalogs.prisec.present,
      edges: catalogs.prisec.edges, roadKm: catalogs.prisec.km, bytes: catalogs.prisec.bytes,
      policy: 'U.S., D.C. and Puerto Rico source areas. Planning-only topology; no verified turn restrictions or lanes.' },
    { tier: 0, name: 'Natural Earth North America overview', partitions: 1, edges: naOverview.edges, roadKm: naOverview.totalKm,
      policy: 'Generalized source geometry and simulated planning only. Not live turn-by-turn guidance.' },
  ],
  totals: {
    neighborhoodShards: routing.installedVerified,
    geofabrikGraphs: (geofabrikSummary?.installedStatePacks ?? 0) + (internationalRegional?.length ?? 0) + (backbone?.regions ?? 0) + (geofabrikSummary?.verifiedSubregions?.length ?? 0),
    highwayBackbones: backbone?.regions ?? 0,
    compactGeofabrikPacks: geofabrikSummary.verifiedSubregions?.length ?? 0,
    tigerChunks: tiger.installedVerified,
    prisecStates: catalogs.prisec.present,
    dbOsmRoadKm: fieldAtlas.roadKm,
    dbOsmRoadKmPctOfUsCanadaMexicoReference: realWorldPercentages.routableRoadKmPctOfNorthAmerica,
    allLayerUniqueKm: null,
    allLayerTrueRoadCoveragePct: null,
    note: 'Road layers overlap; there is no valid sum. The OSM length ratio to the US/Canada/Mexico road inventory is not a coverage or accuracy percentage.',
  },
  persistence: 'SHA-256 verified explicitly saved map parts in watchnav-explicit-maps-v1. The small Golden starter is separate; devices may evict storage.',
};
writeFileSync('public/master-map.json', JSON.stringify(doc, null, 2) + '\n');
console.log('Published independent layer measurements:', doc.tiers.map(t => `T${t.tier}=${t.partitions}`).join(' · '));
