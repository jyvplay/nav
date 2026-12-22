import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * Database access is intentionally lazy: this module must be importable even when
 * DATABASE_URL is not configured (standalone / offline deployments). Any route that
 * actually uses the database will get a clear DatabaseUnavailableError and can fall
 * back to the hash-verified on-disk payloads.
 */

export class DatabaseUnavailableError extends Error {
  constructor() {
    super(
      "DATABASE_URL is not configured. PostgreSQL-backed features are unavailable; " +
        "offline on-disk payloads and the catalog are still served.",
    );
    this.name = "DatabaseUnavailableError";
  }
}

export const databaseConfigured = Boolean(process.env.DATABASE_URL);

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
  __arenaNextJsDrizzle?: ReturnType<typeof drizzle>;
};

function getPool(): Pool {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new DatabaseUnavailableError();
  if (!globalForDb.__arenaNextJsPostgresqlPool) {
    globalForDb.__arenaNextJsPostgresqlPool = new Pool({ connectionString: databaseUrl });
  }
  return globalForDb.__arenaNextJsPostgresqlPool;
}

function getDrizzle(): ReturnType<typeof drizzle> {
  if (!globalForDb.__arenaNextJsDrizzle) {
    globalForDb.__arenaNextJsDrizzle = drizzle(getPool());
  }
  return globalForDb.__arenaNextJsDrizzle;
}

/** Lazily-created pool. Throws DatabaseUnavailableError only when a query is actually issued. */
export const pool = new Proxy({} as Pool, {
  get(_target, prop, receiver) {
    const value = Reflect.get(getPool(), prop, receiver) as unknown;
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(getPool()) : value;
  },
});

/** Lazily-created Drizzle client. Throws DatabaseUnavailableError only when a query is actually issued. */
export const db = new Proxy({} as ReturnType<typeof drizzle>, {
  get(_target, prop, receiver) {
    const instance = getDrizzle();
    const value = Reflect.get(instance as object, prop, receiver) as unknown;
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(instance) : value;
  },
});
