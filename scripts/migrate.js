#!/usr/bin/env node
/**
 * Presenz Database Migration Script
 * 
 * REQUIREMENTS:
 * Option A: Set SUPABASE_DB_PASSWORD env var and run with supabase CLI:
 *   SUPABASE_DB_PASSWORD=yourpassword npx supabase db push
 * 
 * Option B: Run SQL directly in Supabase Dashboard SQL Editor:
 *   See: supabase/migrations/20260801000000_initial_schema.sql
 * 
 * Option C: Set SUPABASE_DB_URL for direct psql connection:
 *   SUPABASE_DB_URL="postgresql://postgres.PROJECT_REF:PASSWORD@..." node scripts/migrate.js
 * 
 * This script verifies the migration status and shows what needs to be done.
 */

const fs = require("fs");
const path = require("path");

// Load env
const envPath = path.join(__dirname, "..", ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DB_URL = process.env.SUPABASE_DB_URL;

console.log("\n🏗️  Presenz Database Migration Check\n" + "=".repeat(50));
console.log(`📍 Supabase URL: ${SUPABASE_URL}`);

async function checkViaRest() {
  console.log("\n📡 Checking table status via REST API...\n");
  const { createClient } = require("../node_modules/@supabase/supabase-js");
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const tables = ["presenz_user_profiles", "presenz_sessions"];
  const status = {};

  for (const table of tables) {
    const { error } = await supabase.from(table).select("*").limit(0);
    const exists = !error || (!error.message.includes("schema cache") && error.code !== "42P01");
    status[table] = exists;
    console.log(`  ${exists ? "✅" : "❌"} ${table} — ${exists ? "EXISTS" : "NOT FOUND"}`);
  }

  return status;
}

async function runViaDbUrl() {
  if (!DB_URL) return null;
  console.log("\n🔌 Attempting direct DB connection via SUPABASE_DB_URL...\n");
  
  try {
    // Check if 'pg' is available
    const { Client } = require("pg");
    const client = new Client({ connectionString: DB_URL, ssl: { rejectUnauthorized: false } });
    await client.connect();
    console.log("  ✅ Connected to database");
    
    const migrationSql = fs.readFileSync(
      path.join(__dirname, "../supabase/migrations/20260801000000_initial_schema.sql"),
      "utf8"
    );
    
    await client.query(migrationSql);
    console.log("  ✅ Migration SQL executed successfully");
    await client.end();
    return true;
  } catch (err) {
    if (err.code === "MODULE_NOT_FOUND") {
      console.log("  ⚠️  'pg' module not installed. Run: npm install pg");
    } else {
      console.log(`  ❌ DB connection failed: ${err.message}`);
    }
    return false;
  }
}

async function main() {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    console.error("❌ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    process.exit(1);
  }

  const status = await checkViaRest();
  const allExist = Object.values(status).every(Boolean);

  if (allExist) {
    console.log("\n🎉 All tables already exist! No migration needed.");
    return;
  }

  const missing = Object.entries(status).filter(([, v]) => !v).map(([k]) => k);
  console.log(`\n⚠️  Missing tables: ${missing.join(", ")}`);

  // Try via DB URL
  if (DB_URL) {
    const success = await runViaDbUrl();
    if (success) {
      const postStatus = await checkViaRest();
      const allDone = Object.values(postStatus).every(Boolean);
      if (allDone) {
        console.log("\n✅ Migration complete!");
        return;
      }
    }
  }

  console.log("\n📋 MANUAL MIGRATION REQUIRED\n");
  console.log("Option 1 — Supabase Dashboard (EASIEST):");
  console.log("  1. Go to: https://supabase.com/dashboard/project/mtlgfieoxqdzyvsgklup/sql");
  console.log("  2. Copy and run the SQL from:");
  console.log("     supabase/migrations/20260801000000_initial_schema.sql\n");
  console.log("Option 2 — Supabase CLI:");
  console.log("  SUPABASE_DB_PASSWORD=<your-db-password> npx supabase db push\n");
  console.log("Option 3 — Direct psql:");
  console.log("  psql postgresql://postgres.mtlgfieoxqdzyvsgklup:<password>@aws-0-us-east-1.pooler.supabase.com:6543/postgres \\");
  console.log("    -f supabase/migrations/20260801000000_initial_schema.sql\n");
  console.log("Find your DB password at: https://supabase.com/dashboard/project/mtlgfieoxqdzyvsgklup/settings/database");
}

main().catch(err => {
  console.error("\n💥 Error:", err.message);
  process.exit(1);
});
