import { db, databaseConfigured } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!databaseConfigured) {
    // Standalone / offline deployment: no PostgreSQL. The health endpoint must not
    // crash and must report the degraded state honestly.
    return Response.json(
      { ok: false, reason: "database_not_configured", offline: true },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, reason: "ok" });
  } catch {
    return Response.json({ ok: false, reason: "database_unreachable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
