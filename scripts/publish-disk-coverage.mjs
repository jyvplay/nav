#!/usr/bin/env node
// Publish an honest on-disk-measured coverage snapshot for deployments without PostgreSQL.
// This does NOT invent database rows: every database-backed value is null and the
// measurement is explicitly labelled databaseStatus: "unavailable".
import fs from 'node:fs/promises';
const { measureInventory } = await import('../src/lib/inventory');

const d = await measureInventory();
if (d.database.status !== 'unavailable') {
  console.error('PostgreSQL is reachable; refusing to overwrite with a disk-only snapshot. Run scripts/measure-corpus.ts instead.');
  process.exit(1);
}
const honest = {
  ...d.ledger,
  measurement: {
    schemaVersion: 1,
    databaseStatus: 'unavailable',
    measuredAt: d.measuredAt,
    source: 'on-disk SHA-256 verification only (PostgreSQL not configured; database fields are null, never zero)',
    note: 'Re-run scripts/measure-corpus.ts with a live PostgreSQL to publish a database-backed snapshot.',
  },
};
const text = JSON.stringify(honest, null, 2) + '\n';
for (const name of ['public/coverage.json', 'test-results/ledger-snapshot.json']) {
  await fs.writeFile(name + '.tmp', text);
  await fs.rename(name + '.tmp', name);
}
console.log(JSON.stringify({ measuredAt: d.measuredAt, database: d.database, files: d.files }, null, 2));
