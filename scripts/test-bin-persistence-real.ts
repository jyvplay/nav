// Persistence confirmation for REAL local map bytes, using the production save/readback path.
//
// This harness is honest about its scope: it confirms that the explicit-map .bin persistence
// mechanism (save → byte + SHA-256 verification → shell-cache rotation → readback) works for the
// 46 hash-verified local neighborhood packs that are actually hosted on this deployment.
// It does NOT confirm browser eviction/retention or Apple Watch behavior, and it is not a
// substitute for the real browser test (scripts/test-browser-bin-persistence.mjs).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { saveMap, savedMaps, verifySavedFiles } from '../src/reference/engine/deviceLibrary';
import { readShardSync } from '../src/lib/shardContainer';

class MemoryCache {
  entries = new Map();
  private key(input) { const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url; const url = new URL(raw, 'https://watchnav.test'); return `${url.pathname}${url.search}`; }
  async match(input) { return this.entries.get(this.key(input))?.clone(); }
  async put(input, response) { this.entries.set(this.key(input), response.clone()); }
  async delete(input) { return this.entries.delete(this.key(input)); }
  async keys() { return [...this.entries.keys()].map((key) => new Request(new URL(key, 'https://watchnav.test'))); }
  async clear() { this.entries.clear(); }
}
class MemoryCacheStorage {
  stores = new Map();
  async open(name) { if (!this.stores.has(name)) this.stores.set(name, new MemoryCache()); return this.stores.get(name); }
  async keys() { return [...this.stores.keys()]; }
  async delete(name) { return this.stores.delete(name); }
  async match(input) { for (const cache of this.stores.values()) { const r = await cache.match(input); if (r) return r; } return undefined; }
}

const globals = globalThis;
const oldCaches = Object.getOwnPropertyDescriptor(globals, 'caches');
const oldNavigator = Object.getOwnPropertyDescriptor(globals, 'navigator');
const oldWindow = Object.getOwnPropertyDescriptor(globals, 'window');
const storage = new MemoryCacheStorage();
Object.defineProperty(globals, 'caches', { value: storage, configurable: true });
Object.defineProperty(globals, 'navigator', { value: { serviceWorker: { controller: {} }, storage: { estimate: async () => ({ quota: 100_000_000, usage: 0 }) } }, configurable: true });
Object.defineProperty(globals, 'window', { value: { innerWidth: 205 }, configurable: true });

async function main(): Promise<void> {
  try {
  const id = process.argv[2] || 'golden-sixth-center';
  const graph = readShardSync('data/neighborhoods', id).payloads.graph;
  assert.ok(graph, `graph payload for ${id} not found`);
  const meta = JSON.parse(await readFile('public/neighborhoods.json', 'utf8')).find((n) => n.id === id);
  assert.ok(meta, `hosted receipt for ${id} not found`);
  const sha = createHash('sha256').update(graph).digest('hex');
  assert.equal(graph.byteLength, meta.bytes, 'graph payload byte length must match hosted receipt');
  assert.equal(sha, meta.sha256, 'graph payload SHA-256 must match hosted receipt');

  const item = {
    id: `persistence-real-${id}`,
    label: `${id} (local OSM neighborhood)`,
    place: 'Local neighborhood graph',
    kind: 'Saved maps',
    detail: 'Real verified local graph bytes through the production save path.',
    parts: [{ url: `/api/map-asset/scenes/${id}-center.graph.bin`, bytes: graph.byteLength, sha }],
  };

  const receipt = await saveMap(item, new AbortController().signal, () => {}, async () => new Response(new Uint8Array(graph), { headers: { 'X-WatchNav-SHA256': sha } }), false);
  assert.equal(receipt.bytes, graph.byteLength);

  // Model the production service-worker activation policy: shell caches rotate,
  // explicit-map and receipt caches are preserved.
  const shellOld = await storage.open('advosm-watchnav-shell-old');
  await shellOld.put('/shell-old', new Response('old'));
  await (await storage.open('advosm-watchnav-shell-current')).put('/shell-current', new Response('current'));
  const sw = await readFile('public/sw.js', 'utf8');
  assert.match(sw, /name\.startsWith\('advosm-watchnav-shell-'\)\s*&&\s*name\s*!==\s*SHELL/);
  for (const name of await storage.keys()) {
    if (name.startsWith('advosm-watchnav-shell-') && name !== 'advosm-watchnav-shell-current') await storage.delete(name);
  }

  const saved = await savedMaps();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].id, item.id);

  const audit = await verifySavedFiles();
  assert.deepEqual(audit, { files: 1, bytes: graph.byteLength, failed: [] });
  assert.ok((await storage.keys()).includes('watchnav-explicit-maps-v1'));
  assert.ok((await storage.keys()).includes('watchnav-library-receipts-v2'));

  // Corrupt one cached body; the saved receipt must no longer read as verified.
  const cache = await storage.open('watchnav-explicit-maps-v1');
  const body = await cache.match(item.parts[0].url);
  const corrupted = new Uint8Array(await body.arrayBuffer());
  corrupted[corrupted.length - 1] ^= 0xff;
  await cache.put(item.parts[0].url, new Response(new Uint8Array(corrupted), { headers: { 'X-WatchNav-SHA256': sha } }));
  const corruptAudit = await verifySavedFiles();
  assert.equal(corruptAudit.files, 0, 'a corrupted cached payload must not read as verified');
  assert.ok(corruptAudit.failed.length >= 1);
  console.log(`PASS real .bin persistence: ${id} · ${graph.byteLength.toLocaleString()} B graph payload · SHA-256 verified · survives modeled shell-cache rotation · corruption detected. Browser eviction/retention is NOT covered by this harness.`);
  } finally {
  if (oldCaches) Object.defineProperty(globals, 'caches', oldCaches); else Reflect.deleteProperty(globals, 'caches');
  if (oldNavigator) Object.defineProperty(globals, 'navigator', oldNavigator); else Reflect.deleteProperty(globals, 'navigator');
  if (oldWindow) Object.defineProperty(globals, 'window', oldWindow); else Reflect.deleteProperty(globals, 'window');
}
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });
