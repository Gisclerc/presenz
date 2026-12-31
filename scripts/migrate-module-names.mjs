#!/usr/bin/env node
/**
 * Presenz — Atomic Idempotent Neon PostgreSQL Migration (DEC-007A)
 * Complete Purge of Legacy Module Names:
 *   landit -> recruitment
 *   orate  -> development
 *   c3st   -> learning
 *
 * Usage:
 *   node scripts/migrate-module-names.mjs            # Execute & COMMIT atomically
 *   node scripts/migrate-module-names.mjs --dry-run  # Simulate inside tx & ROLLBACK
 *
 * Idempotency:
 *   Safe to run multiple times. Checks pg_enum, pg_constraint, information_schema.tables,
 *   and information_schema.columns before every DDL/DML operation.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DRY_RUN = process.argv.includes("--dry-run");

// ─── Load DATABASE_URL from .env.local if not already set in process.env ─────
function loadEnvLocal() {
  if (process.env.DATABASE_URL) return;
  const envPath = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (key && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

const ENUM_RENAMES = [
  ["landit", "recruitment"],
  ["orate", "development"],
  ["c3st", "learning"],
];

const COLUMN_RENAMES = [
  // presenz_user_profiles (3 score columns)
  { table: "presenz_user_profiles", from: "landit_score", to: "recruitment_score" },
  { table: "presenz_user_profiles", from: "orate_score", to: "development_score" },
  { table: "presenz_user_profiles", from: "c3st_score", to: "learning_score" },

  // presenz_org_reports (6 columns)
  { table: "presenz_org_reports", from: "avg_landit_score", to: "avg_recruitment_score" },
  { table: "presenz_org_reports", from: "avg_orate_score", to: "avg_development_score" },
  { table: "presenz_org_reports", from: "avg_c3st_score", to: "avg_learning_score" },
  { table: "presenz_org_reports", from: "landit_sessions", to: "recruitment_sessions" },
  { table: "presenz_org_reports", from: "orate_sessions", to: "development_sessions" },
  { table: "presenz_org_reports", from: "c3st_sessions", to: "learning_sessions" },

  // presenz_module_preferences (13 columns)
  { table: "presenz_module_preferences", from: "landit_industry", to: "recruitment_industry" },
  { table: "presenz_module_preferences", from: "landit_target_role", to: "recruitment_target_role" },
  { table: "presenz_module_preferences", from: "landit_experience", to: "recruitment_experience" },
  { table: "presenz_module_preferences", from: "landit_practice_areas", to: "recruitment_practice_areas" },
  { table: "presenz_module_preferences", from: "landit_challenge", to: "recruitment_challenge" },
  { table: "presenz_module_preferences", from: "orate_context", to: "development_context" },
  { table: "presenz_module_preferences", from: "orate_audience", to: "development_audience" },
  { table: "presenz_module_preferences", from: "orate_weaknesses", to: "development_weaknesses" },
  { table: "presenz_module_preferences", from: "orate_session_goal", to: "development_session_goal" },
  { table: "presenz_module_preferences", from: "c3st_industry", to: "learning_industry" },
  { table: "presenz_module_preferences", from: "c3st_role", to: "learning_role" },
  { table: "presenz_module_preferences", from: "c3st_pressure_level", to: "learning_pressure_level" },
  { table: "presenz_module_preferences", from: "c3st_scenario_goals", to: "learning_scenario_goals" },
];

const DEFAULT_UPDATES = [
  { table: "presenz_user_profiles", column: "active_modules" },
  { table: "presenz_organizations", column: "modules_enabled" },
];

const ARRAY_COLUMN_UPDATES = [
  { table: "presenz_user_profiles", column: "active_modules" },
  { table: "presenz_user_profiles", column: "preferred_modules" },
  { table: "presenz_organizations", column: "modules_enabled" },
];

const SCALAR_MODULE_UPDATES = [
  { table: "presenz_module_preferences", column: "module" },
  { table: "presenz_readiness_history", column: "module" },
  { table: "presenz_scenario_assignments", column: "module_name" },
  { table: "presenz_user_activity", column: "module" },
  // Defensive fallback if any of these tables store module as TEXT instead of session_module enum
  { table: "presenz_sessions", column: "module", textOnly: true },
  { table: "presenz_question_bank", column: "module", textOnly: true },
  { table: "presenz_usage", column: "module", textOnly: true },
];

function quoteIdent(ident) {
  return `"${String(ident).replace(/"/g, '""')}"`;
}

async function getColumnInfo(client, tableName, columnName) {
  const res = await client.query(
    `SELECT data_type, udt_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = $1
       AND column_name = $2
     LIMIT 1`,
    [tableName, columnName]
  );
  return res.rows[0] ?? null;
}

async function main() {
  loadEnvLocal();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("[migrate-module-names] ERROR: DATABASE_URL is not set (checked process.env and .env.local).");
    process.exit(1);
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
      ? undefined
      : { rejectUnauthorized: false },
  });

  await client.connect();
  console.log(`[migrate-module-names] Connected to PostgreSQL (${DRY_RUN ? "DRY-RUN" : "LIVE"} mode).`);

  try {
    await client.query("BEGIN");

    // ─── 1. Rename session_module enum values idempotently ───────────────────
    const enumRows = await client.query(
      `SELECT e.enumlabel
       FROM pg_enum e
       JOIN pg_type t ON t.oid = e.enumtypid
       JOIN pg_namespace n ON n.oid = t.typnamespace
       WHERE n.nspname = 'public' AND t.typname = 'session_module'`
    );

    if (enumRows.rows.length > 0) {
      const existingLabels = new Set(enumRows.rows.map((r) => r.enumlabel));
      for (const [oldLabel, newLabel] of ENUM_RENAMES) {
        if (existingLabels.has(oldLabel) && !existingLabels.has(newLabel)) {
          await client.query(
            `ALTER TYPE public.session_module RENAME VALUE '${oldLabel}' TO '${newLabel}'`
          );
          existingLabels.delete(oldLabel);
          existingLabels.add(newLabel);
          console.log(`  [enum] session_module: '${oldLabel}' -> '${newLabel}'`);
        } else if (existingLabels.has(newLabel)) {
          console.log(`  [enum] session_module: '${newLabel}' already present (skip)`);
        }
      }
    } else {
      console.log("  [enum] public.session_module type not found (skip)");
    }

    // ─── 2. Drop legacy CHECK constraints referencing old module literals ────
    // We re-add updated constraints after data rows are updated so UPDATEs never fail.
    const checkRows = await client.query(
      `SELECT c.conname,
              cls.relname AS table_name,
              pg_get_constraintdef(c.oid) AS condef
       FROM pg_constraint c
       JOIN pg_class cls ON cls.oid = c.conrelid
       JOIN pg_namespace n ON n.oid = cls.relnamespace
       WHERE n.nspname = 'public'
         AND c.contype = 'c'
         AND (
           pg_get_constraintdef(c.oid) LIKE '%''landit''%'
           OR pg_get_constraintdef(c.oid) LIKE '%''orate''%'
           OR pg_get_constraintdef(c.oid) LIKE '%''c3st''%'
         )`
    );

    const constraintsToRestore = [];
    for (const row of checkRows.rows) {
      const updatedDef = row.condef
        .replace(/'landit'/g, "'recruitment'")
        .replace(/'orate'/g, "'development'")
        .replace(/'c3st'/g, "'learning'");
      await client.query(
        `ALTER TABLE public.${quoteIdent(row.table_name)} DROP CONSTRAINT ${quoteIdent(row.conname)}`
      );
      constraintsToRestore.push({
        table: row.table_name,
        name: row.conname,
        def: updatedDef,
      });
      console.log(`  [check] Dropped legacy constraint ${row.table_name}.${row.conname} (will recreate with canonical values)`);
    }

    // ─── 3. Rename columns idempotently ──────────────────────────────────────
    for (const { table, from, to } of COLUMN_RENAMES) {
      const oldCol = await getColumnInfo(client, table, from);
      const newCol = await getColumnInfo(client, table, to);
      if (oldCol && !newCol) {
        await client.query(
          `ALTER TABLE public.${quoteIdent(table)} RENAME COLUMN ${quoteIdent(from)} TO ${quoteIdent(to)}`
        );
        console.log(`  [column] ${table}.${from} -> ${to}`);
      } else if (newCol) {
        console.log(`  [column] ${table}.${to} already exists (skip)`);
      } else {
        console.log(`  [column] ${table}.${from} not found (skip)`);
      }
    }

    // ─── 4. Update column defaults for active_modules & modules_enabled ──────
    for (const { table, column } of DEFAULT_UPDATES) {
      const colInfo = await getColumnInfo(client, table, column);
      if (!colInfo) {
        console.log(`  [default] ${table}.${column} not found (skip)`);
        continue;
      }
      await client.query(
        `ALTER TABLE public.${quoteIdent(table)}
         ALTER COLUMN ${quoteIdent(column)}
         SET DEFAULT ARRAY['recruitment'::text, 'development'::text, 'learning'::text]`
      );
      console.log(`  [default] ${table}.${column} -> ARRAY['recruitment', 'development', 'learning']`);
    }

    // ─── 5. Update existing data rows cleanly ────────────────────────────────
    for (const { table, column } of ARRAY_COLUMN_UPDATES) {
      const colInfo = await getColumnInfo(client, table, column);
      if (!colInfo) continue;

      const res = await client.query(
        `UPDATE public.${quoteIdent(table)}
         SET ${quoteIdent(column)} = ARRAY(
           SELECT DISTINCT CASE elem
             WHEN 'landit' THEN 'recruitment'
             WHEN 'orate' THEN 'development'
             WHEN 'c3st' THEN 'learning'
             ELSE elem
           END
           FROM unnest(${quoteIdent(column)}) AS elem
         )
         WHERE ${quoteIdent(column)} && ARRAY['landit'::text, 'orate'::text, 'c3st'::text]`
      );
      console.log(`  [data-array] ${table}.${column}: updated ${res.rowCount ?? 0} row(s)`);
    }

    for (const { table, column, textOnly } of SCALAR_MODULE_UPDATES) {
      const colInfo = await getColumnInfo(client, table, column);
      if (!colInfo) continue;
      if (textOnly && colInfo.data_type !== "text" && colInfo.data_type !== "character varying") {
        continue;
      }

      const res = await client.query(
        `UPDATE public.${quoteIdent(table)}
         SET ${quoteIdent(column)} = CASE ${quoteIdent(column)}
           WHEN 'landit' THEN 'recruitment'
           WHEN 'orate' THEN 'development'
           WHEN 'c3st' THEN 'learning'
           ELSE ${quoteIdent(column)}
         END
         WHERE ${quoteIdent(column)} IN ('landit', 'orate', 'c3st')`
      );
      console.log(`  [data-text] ${table}.${column}: updated ${res.rowCount ?? 0} row(s)`);
    }

    // Update presenz_sessions.session_type ('c3st' -> 'learning')
    const sessionTypeCol = await getColumnInfo(client, "presenz_sessions", "session_type");
    if (sessionTypeCol) {
      const res = await client.query(
        `UPDATE public.presenz_sessions
         SET session_type = 'learning'
         WHERE session_type = 'c3st'`
      );
      console.log(`  [data-text] presenz_sessions.session_type ('c3st' -> 'learning'): updated ${res.rowCount ?? 0} row(s)`);
    }

    // ─── 6. Recreate updated CHECK constraints ───────────────────────────────
    for (const c of constraintsToRestore) {
      await client.query(
        `ALTER TABLE public.${quoteIdent(c.table)} ADD CONSTRAINT ${quoteIdent(c.name)} ${c.def}`
      );
      console.log(`  [check] Recreated constraint ${c.table}.${c.name} -> ${c.def}`);
    }

    if (DRY_RUN) {
      await client.query("ROLLBACK");
      console.log("[migrate-module-names] DRY-RUN complete — transaction rolled back cleanly.");
    } else {
      await client.query("COMMIT");
      console.log("[migrate-module-names] LIVE migration committed atomically.");
    }
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback failure
    }
    console.error("[migrate-module-names] Migration failed — transaction rolled back:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
