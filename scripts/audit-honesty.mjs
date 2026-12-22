#!/usr/bin/env node
/**
 * Honesty audit — every published `installed` claim and headline count must equal
 * size+SHA-256-verified disk truth on THIS deployment. Exits 1 on any drift so a
 * stale prior-workspace catalog can never again be displayed as current coverage.
 *
 * Usage: node scripts/audit-honesty.mjs [--base-url=http://127.0.0.1:3000]
 * With --base-url it also probes the running server (/api/health, /api/coverage,
 * /network-status.json, one neighborhood payload of each kind) and compares the
 * live numbers against disk. Writes test-results/honesty-audit.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const readJson = (rel) => { try { return JSON.parse(fs.readFileSync(rel, 'utf8')); } catch { return null; } };
const fileSha = (rel) => { try { const b = fs.readFileSync(path.join('public', rel.replace(/^\//, ''))); return { bytes: b.length, sha256: sha(b) }; } catch { return null; } };
function verified(rel, bytes, hash) {
  if (!rel || !Number.isSafeInteger(bytes) || !/^[a-f0-9]{64}$/i.test(hash ?? '')) return false;
  const got = fileSha(rel); return !!got && got.bytes === bytes && got.sha256 === hash.toLowerCase();
}
const failures = [], checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail }); if (!ok) failures.push(`${name}${detail ? ` — ${detail}` : ''}`); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` · ${detail}` : ''}`); };

// --- Catalog installed flags vs disk -------------------------------------------------
const prisec = readJson('public/prisec/index.json');
if (prisec?.states) {
  const falseClaimed = prisec.states.filter(s => s.installed && !verified(s.file, s.bytes, s.sha256));
  const present = prisec.states.filter(s => verified(s.file, s.bytes, s.sha256));
  check('PRISEC installed flags = disk truth', falseClaimed.length === 0, `${present.length}/${prisec.states.length} verified on disk${falseClaimed.length ? `; falsely installed: ${falseClaimed.map(s => s.state).join(',')}` : ''}`);
}
const tiger = readJson('public/tiger/index.json');
if (tiger?.counties) {
  const falseClaimed = tiger.counties.filter(c => c.installed && !verified(c.file, c.bytes, c.sha256));
  const present = tiger.counties.filter(c => verified(c.file, c.bytes, c.sha256));
  check('TIGER installed flags = disk truth', falseClaimed.length === 0, `${present.length}/${tiger.counties.length} verified on disk`);
}
const city = readJson('public/city/index.json');
if (city?.sectors) {
  const falseClaimed = city.sectors.filter(c => c.installed && !verified(c.asset?.path, c.asset?.bytes, c.asset?.sha256));
  const present = city.sectors.filter(c => verified(c.asset?.path, c.asset?.bytes, c.asset?.sha256));
  check('City sector installed flags = disk truth', falseClaimed.length === 0, `${present.length}/${city.sectors.length} verified on disk`);
}
const demoTiles = readJson('public/demo-tiles/index.json');
if (Array.isArray(demoTiles)) {
  const falseClaimed = demoTiles.filter(t => t.installed && !verified(t.url, t.bytes, t.sha256));
  check('Demo-tile installed flags = disk truth', falseClaimed.length === 0, `${demoTiles.filter(t => t.installed).length}/${demoTiles.length} claimed installed`);
}
for (const key of ['cityhalls', 'pharmacy24', 'museums']) {
  const places = readJson('public/places/index.json'); const m = places?.[key];
  if (m) check(`Places manifest ${key} installed flag = disk truth`, !m.installed || verified(m.path, m.bytes, m.sha256), m.path);
}
const structure = readJson('public/structure-cells/index.json');
if (structure?.cells) {
  const falseClaimed = structure.cells.filter(c => c.installed && !verified(c.path, c.bytes, c.sha256));
  check('Structure-cell installed flags = disk truth', falseClaimed.length === 0, `${structure.cells.filter(c => c.installed).length}/${structure.cells.length} claimed installed`);
}
for (const [name, rel] of [['terrain', 'public/terrain/index.json'], ['packs', 'public/packs/index.json'], ['scenes', 'public/scenes/index.json']]) {
  const doc = readJson(rel);
  if (doc?.files) {
    const missing = doc.files.filter(f => !fs.existsSync(path.join('public', f.replace(/^\//, ''))));
    check(`${name} available-files list = hosted files`, missing.length === 0, `${doc.files.length} listed, ${missing.length} missing${doc.catalogFiles ? ` (catalogFiles keeps ${doc.catalogFiles.length} historical entries)` : ''}`);
  }
}

// --- Neighborhood .wnz payloads (the only directed graphs hosted standalone) ----------
const neighborhoods = readJson('public/neighborhoods.json') ?? [];
let wnzOk = 0, wnzParts = 0, totalWays = 0, totalAddr = 0;
for (const n of neighborhoods) {
  totalWays += n.ways ?? 0; totalAddr += n.addrCount ?? 0;
  const p = path.join('data/neighborhoods', `${n.id}.wnz`);
  if (!fs.existsSync(p)) continue;
  const buf = fs.readFileSync(p);
  if (buf.length < 9 || buf.toString('ascii', 0, 4) !== 'WNZ1') continue;
  const { inflateRawSync } = await import('node:zlib');
  let o = 4; const metaLen = buf.readUInt32LE(o); o += 4;
  const meta = JSON.parse(inflateRawSync(buf.subarray(o, o + metaLen)).toString('utf8')).m; o += metaLen;
  const count = buf.readUInt8(o); o += 1;
  const keyById = { 1: 'graph', 2: 'address', 3: 'scene' }, hashField = { graph: 'sha256', address: 'addrSha256', scene: 'sceneSha256' };
  let allOk = true;
  for (let i = 0; i < count; i++) {
    const key = keyById[buf.readUInt8(o)], len = buf.readUInt32LE(o + 1); o += 5;
    const part = buf.subarray(o, o + len); o += len; wnzParts++;
    if (sha(part) !== meta[hashField[key]]) allOk = false;
  }
  if (allOk && meta.sha256 === n.sha256) wnzOk++;
}
check('Neighborhood .wnz containers verify (WNZ1 payload SHA-256 vs meta + neighborhoods.json)', wnzOk === neighborhoods.length, `${wnzOk}/${neighborhoods.length} shards · ${wnzParts} payloads · ${totalWays.toLocaleString()} OSM ways · ${totalAddr.toLocaleString()} tagged address nodes`);

// --- Routing catalog vs disk (neighborhoods served from .wnz; regions from public/) --
const routing = readJson('public/routing/index.json');
if (routing?.regions) {
  const nbIds = new Set(neighborhoods.map(n => n.id));
  const falseClaimed = routing.regions.filter(r => r.installed && r.scope !== 'neighborhood' && !verified(`/routing/${r.file}`, r.bytes, r.sha256));
  const nbMissing = neighborhoods.filter(n => !routing.regions.some(r => r.id === n.id && r.installed) && !nbIds.has(n.id));
  check('Regional graph installed flags = disk truth', falseClaimed.length === 0 && nbMissing.length === 0, `${routing.regions.filter(r => r.installed).length} installed flags (${neighborhoods.length} neighborhoods served from .wnz, ${routing.regions.filter(r => r.installed && r.scope !== 'neighborhood').length} regional)`);
}

// --- Cross-file consistency: master-map vs coverage, joins vs network-status ----------
const coverage = readJson('public/coverage.json');
const master = readJson('public/master-map.json');
const network = readJson('public/network-status.json');
if (coverage && master?.totals) {
  const covPrisec = coverage.catalogs?.prisec?.present ?? -1;
  const covTiger = coverage.tiger?.installedVerified ?? -1;
  check('master-map.json totals match coverage.json', master.totals.prisecStates === covPrisec && master.totals.tigerChunks === covTiger && master.totals.neighborhoodShards === coverage.routing?.installedVerified,
    `master: prisec=${master.totals.prisecStates} tiger=${master.totals.tigerChunks} shards=${master.totals.neighborhoodShards} (generatedAt=${master.generatedAt}) | coverage: prisec=${covPrisec} tiger=${covTiger} shards=${coverage.routing?.installedVerified}`);
  check('master-map generation is not older than coverage by >1 day', Math.abs(Date.parse(master.generatedAt) - Date.parse(coverage.measuredAt)) < 86400000, `master ${master.generatedAt} vs coverage ${coverage.measuredAt}`);
}
if (coverage?.directedGraphs && network?.counts) {
  check('coverage directedGraphs joins match network-status exact joins', coverage.directedGraphs.verifiedJoins === network.counts.exactJoins,
    `coverage verifiedJoins=${coverage.directedGraphs.verifiedJoins} staleJoins=${coverage.directedGraphs.staleJoins ?? 'n/a'} | network-status exactJoins=${network.counts.exactJoins} staleJoins=${network.counts.staleJoins}`);
}
if (coverage?.routing) {
  check('coverage neighborhood totals match neighborhoods.json', coverage.routing.ways === totalWays && coverage.routing.addrRecords === totalAddr && coverage.routing.installedVerified === neighborhoods.length,
    `coverage ways=${coverage.routing.ways} addr=${coverage.routing.addrRecords} installed=${coverage.routing.installedVerified}`);
}

// --- Optional live server probes -------------------------------------------------------
const baseArg = process.argv.find(a => a.startsWith('--base-url='));
if (baseArg) {
  const base = baseArg.slice('--base-url='.length).replace(/\/$/, '');
  const get = async (p) => { const r = await fetch(base + p, { signal: AbortSignal.timeout(20000) }); const body = await r.arrayBuffer(); return { status: r.status, body }; };
  try {
    const health = JSON.parse(Buffer.from((await get('/api/health')).body).toString());
    check('live /api/health explains database state', typeof health.ok === 'boolean' && ('degraded' in health || health.database), JSON.stringify(health));
    const covLive = JSON.parse(Buffer.from((await get('/api/coverage')).body).toString());
    check('live /api/coverage PRISEC present matches disk', covLive.ledger?.catalogs?.prisec?.present === (prisec?.states.filter(s => verified(s.file, s.bytes, s.sha256)).length ?? 0),
      `live present=${covLive.ledger?.catalogs?.prisec?.present}`);
    check('live /api/coverage verifiedJoins matches network-status', covLive.ledger?.directedGraphs?.verifiedJoins === network?.counts?.exactJoins,
      `live=${covLive.ledger?.directedGraphs?.verifiedJoins} network-status=${network?.counts?.exactJoins}`);
    const sample = neighborhoods.find(n => n.id === 'golden-center');
    const graph = await get(`/routing/${sample.file}?sha256=${sample.sha256}`);
    const addr = await get(`/routing/${sample.addrFile}?sha256=${sample.addrSha256}`);
    const scene = await get(`/routing/${sample.sceneFile}?sha256=${sample.sceneSha256}`);
    check('live neighborhood payloads byte-exact (graph/addr/scene)', graph.status === 200 && sha(Buffer.from(graph.body)) === sample.sha256 && sha(Buffer.from(addr.body)) === sample.addrSha256 && sha(Buffer.from(scene.body)) === sample.sceneSha256,
      `golden-center graph=${graph.body.byteLength}B addr=${addr.body.byteLength}B scene=${scene.body.byteLength}B`);
    const bad = await get(`/routing/${sample.file}?sha256=${'0'.repeat(64)}`);
    check('live payload rejects wrong digest (409/400)', bad.status === 400 || bad.status === 409, `status=${bad.status}`);
  } catch (e) { check('live server probes', false, String(e?.message ?? e)); }
}

const report = { measuredAt: new Date().toISOString(), passed: failures.length === 0, checks: checks.length, failures, neighborhoods: neighborhoods.length, ways: totalWays, addresses: totalAddr };
fs.mkdirSync('test-results', { recursive: true });
fs.writeFileSync('test-results/honesty-audit.json', JSON.stringify(report, null, 2) + '\n');
console.log(`\n${report.passed ? 'PASS' : 'FAIL'} honesty audit: ${checks.length - failures.length}/${checks.length} checks passed${failures.length ? ` — ${failures.length} drift(s):\n - ${failures.join('\n - ')}` : ''}`);
process.exit(report.passed ? 0 : 1);
