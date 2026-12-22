import { db, databaseConfigured } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!databaseConfigured) {
    // Standalone / offline deployment: no PostgreSQL is required to serve the app,
    // its verified-distance map payloads, or /api/coverage. Liveness is therefore
    // healthy (200) while the database dependency is reported honestly as
    // not_configured + degraded. Alert on `degraded`, not on the HTTP status.
    // (Previously this returned 503, which preview platforms and load balancers
    // correctly interpreted as "app down" while the app was serving normally.)
    return Response.json(
      { ok: true, reason: "standalone_offline", database: "not_configured", offline: true, degraded: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, reason: "ok", database: "ok", degraded: false });
  } catch {
    return Response.json({ ok: false, reason: "database_unreachable", database: "unreachable", degraded: true }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
