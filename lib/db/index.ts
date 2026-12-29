/**
 * Presenz — Drizzle DB Client
 * Replaces: @supabase/supabase-js createClient / createAdminClient
 *
 * Usage in API routes:
 *   import { db } from "@/lib/db";
 *   import { presenzUserProfiles } from "@/lib/db/schema";
 *   import { eq } from "drizzle-orm";
 *
 *   const profile = await db
 *     .select()
 *     .from(presenzUserProfiles)
 *     .where(eq(presenzUserProfiles.clerkUserId, userId))
 *     .limit(1);
 *
 * Migration: 2026-08-09 — Independence Migration
 */

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const LEGACY_SSL_MODES = new Set(["prefer", "require", "verify-ca"]);
const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "db",
  "build-placeholder",
]);

export function normalizePgConnectionString(rawUrl: string): string {
  if (!rawUrl || !rawUrl.trim()) {
    return rawUrl;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return rawUrl;
  }

  const host = parsed.hostname.toLowerCase();
  if (LOCAL_HOSTS.has(host)) {
    return rawUrl;
  }

  if (parsed.searchParams.get("uselibpqcompat")?.toLowerCase() === "true") {
    return rawUrl;
  }

  const sslMode = parsed.searchParams.get("sslmode")?.toLowerCase();
  if (sslMode && LEGACY_SSL_MODES.has(sslMode)) {
    parsed.searchParams.set("sslmode", "verify-full");
    return parsed.toString();
  }

  return rawUrl;
}

// Validate environment — defer throw to runtime to allow `next build` without DATABASE_URL
const databaseUrl = process.env.DATABASE_URL;

// Build-time stub: pool/db are only accessed at request-time, so it's safe to
// assign lazily. The actual Pool throws if DATABASE_URL is missing at runtime.
const pool = new Pool(
  databaseUrl
    ? {
        connectionString: normalizePgConnectionString(databaseUrl),
        // Conservative defaults for a single-instance Next.js app on a CX32 VPS
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
      }
    : {
        // Placeholder to allow module import during build;
        // any actual query will throw with a clear error.
        connectionString: "postgresql://build-placeholder:5432/build-placeholder",
        max: 1,
      }
);

// If DATABASE_URL was missing, log a warning — queries will fail at runtime
if (!databaseUrl) {
  console.warn(
    "[presenz/db] DATABASE_URL is not set. " +
      "DB queries will fail at runtime. " +
      "Set DATABASE_URL in .env.local (dev) or Docker compose env (prod)."
  );
}

// Drizzle instance with schema introspection (enables relational queries)
export const db = drizzle(pool, { schema });

// Re-export schema for convenience in API routes
export * from "./schema";

// Expose pool for raw SQL when needed (e.g., pgvector similarity queries)
export { pool };

/**
 * Helper: test the DB connection. Call from a health-check endpoint.
 */
export async function testConnection(): Promise<boolean> {
  try {
    const client = await pool.connect();
    await client.query("SELECT 1");
    client.release();
    return true;
  } catch (err) {
    console.error("[presenz/db] Connection test failed:", err);
    return false;
  }
}
