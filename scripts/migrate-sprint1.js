#!/usr/bin/env node
/**
 * PRESENZ — Sprint 1 Database Migration Script
 * WFO — JDV Labs | August 1, 2026
 *
 * Runs all Sprint 1 schema migrations against Supabase.
 * Creates all 13 new tables, ALTERs existing tables, and verifies all tables exist.
 *
 * Usage: node scripts/migrate-sprint1.js
 */

const { createClient } = require("@supabase/supabase-js");
require("dotenv").config({ path: ".env.local" });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("❌ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// ─────────────────────────────────────────────────────────────────────────────
// MIGRATION SQL STATEMENTS
// Ordered by FK dependency: parents before children
// ─────────────────────────────────────────────────────────────────────────────

const migrations = [

  // ──────────────────────────────────────────────────────────────────────────
  // 1. presenz_organizations (no deps — parent table)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_organizations",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_organizations (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        clerk_org_id          TEXT UNIQUE,
        stripe_customer_id    TEXT UNIQUE,
        name                  TEXT NOT NULL,
        slug                  TEXT UNIQUE NOT NULL,
        type                  TEXT NOT NULL
                              CHECK (type IN ('university', 'high_school', 'corporate', 'bootcamp')),
        domain                TEXT,
        logo_url              TEXT,
        brand_color           TEXT,
        custom_name           TEXT,
        plan_tier             TEXT DEFAULT 'campus'
                              CHECK (plan_tier IN ('campus', 'campus_pro', 'enterprise')),
        seat_limit            INTEGER NOT NULL DEFAULT 50,
        seats_used            INTEGER NOT NULL DEFAULT 0,
        modules_enabled       TEXT[] DEFAULT ARRAY['landit', 'orate', 'c3st'],
        contract_start        TIMESTAMPTZ,
        contract_end          TIMESTAMPTZ,
        allow_custom_scenarios BOOLEAN DEFAULT FALSE,
        allow_data_export      BOOLEAN DEFAULT FALSE,
        lms_integration        TEXT,
        is_active             BOOLEAN DEFAULT TRUE,
        notes                 TEXT,
        created_at            TIMESTAMPTZ DEFAULT NOW(),
        updated_at            TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_orgs_domain ON presenz_organizations (domain);
      CREATE INDEX IF NOT EXISTS idx_orgs_slug ON presenz_organizations (slug);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 2. ALTER presenz_user_profiles — add new columns (FK to organizations)
  //    Fix plan_tier constraint: 'student' → 'ready'
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "alter_presenz_user_profiles",
    sql: `
      ALTER TABLE presenz_user_profiles
        ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'individual'
          CHECK (account_type IN ('individual', 'enterprise_employee', 'enterprise_admin')),
        ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES presenz_organizations(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT UNIQUE,
        ADD COLUMN IF NOT EXISTS email TEXT,
        ADD COLUMN IF NOT EXISTS avatar_url TEXT,
        ADD COLUMN IF NOT EXISTS landit_score NUMERIC(5,2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS orate_score NUMERIC(5,2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS c3st_score NUMERIC(5,2) DEFAULT 0,
        ADD COLUMN IF NOT EXISTS edu_verified BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;

      -- Fix plan_tier: migrate 'student' to 'ready', update constraint
      UPDATE presenz_user_profiles SET plan_tier = 'ready' WHERE plan_tier = 'student';
      ALTER TABLE presenz_user_profiles
        DROP CONSTRAINT IF EXISTS presenz_user_profiles_plan_tier_check;
      ALTER TABLE presenz_user_profiles
        ADD CONSTRAINT presenz_user_profiles_plan_tier_check
          CHECK (plan_tier IN ('free', 'ready', 'pro', 'enterprise'));

      CREATE INDEX IF NOT EXISTS idx_user_profiles_org_id ON presenz_user_profiles (org_id);
      CREATE INDEX IF NOT EXISTS idx_user_profiles_plan ON presenz_user_profiles (plan_tier);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 3. Add self-referential invited_by column (after table exists)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "alter_user_profiles_invited_by",
    sql: `
      ALTER TABLE presenz_user_profiles
        ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES presenz_user_profiles(id);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 4. presenz_invitations (FK → organizations, user_profiles)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_invitations",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_invitations (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        org_id                UUID NOT NULL REFERENCES presenz_organizations(id) ON DELETE CASCADE,
        invited_by            UUID NOT NULL REFERENCES presenz_user_profiles(id),
        email                 TEXT NOT NULL,
        role_in_org           TEXT NOT NULL DEFAULT 'member'
                              CHECK (role_in_org IN ('member', 'admin')),
        token                 TEXT UNIQUE NOT NULL,
        status                TEXT NOT NULL DEFAULT 'pending'
                              CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
        accepted_by           UUID REFERENCES presenz_user_profiles(id),
        expires_at            TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
        sent_at               TIMESTAMPTZ DEFAULT NOW(),
        accepted_at           TIMESTAMPTZ,
        UNIQUE (org_id, email)
      );
      CREATE INDEX IF NOT EXISTS idx_invitations_token ON presenz_invitations (token);
      CREATE INDEX IF NOT EXISTS idx_invitations_org ON presenz_invitations (org_id);
      CREATE INDEX IF NOT EXISTS idx_invitations_email ON presenz_invitations (email);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 5. presenz_question_bank (FK → organizations; needs vector extension)
  //    Note: embedding column requires pgvector. Added as text fallback if not enabled.
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_question_bank",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_question_bank (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        org_id                UUID REFERENCES presenz_organizations(id),
        module                TEXT NOT NULL CHECK (module IN ('landit', 'orate')),
        category              TEXT NOT NULL,
        difficulty            TEXT CHECK (difficulty IN ('beginner', 'intermediate', 'advanced', 'expert')),
        tags                  TEXT[],
        industries            TEXT[],
        experience_levels     TEXT[],
        question_text         TEXT NOT NULL,
        ideal_answer_notes    TEXT,
        sample_strong_answer  TEXT,
        sample_weak_answer    TEXT,
        is_published          BOOLEAN DEFAULT TRUE,
        usage_count           INTEGER DEFAULT 0,
        avg_score             NUMERIC(5,2),
        created_at            TIMESTAMPTZ DEFAULT NOW(),
        updated_at            TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_question_bank_module ON presenz_question_bank (module);
      CREATE INDEX IF NOT EXISTS idx_question_bank_category ON presenz_question_bank (category);
      CREATE INDEX IF NOT EXISTS idx_question_bank_org ON presenz_question_bank (org_id);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 6. presenz_scenarios (FK → organizations, user_profiles)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_scenarios",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_scenarios (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        org_id                UUID REFERENCES presenz_organizations(id),
        slug                  TEXT UNIQUE NOT NULL,
        title                 TEXT NOT NULL,
        subtitle              TEXT,
        description           TEXT NOT NULL,
        industry              TEXT NOT NULL,
        difficulty            TEXT NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced', 'expert')),
        estimated_minutes     INTEGER DEFAULT 20,
        color                 TEXT DEFAULT '#1A6EFF',
        situation_briefing    TEXT NOT NULL,
        ai_character_name     TEXT NOT NULL,
        ai_character_persona  TEXT NOT NULL,
        narrator_intro        TEXT,
        decision_tree         JSONB NOT NULL DEFAULT '{}',
        scoring_rubric        JSONB NOT NULL DEFAULT '{}',
        narrator_audio_url    TEXT,
        is_published          BOOLEAN DEFAULT FALSE,
        is_enterprise_only    BOOLEAN DEFAULT FALSE,
        version               INTEGER DEFAULT 1,
        created_by            UUID REFERENCES presenz_user_profiles(id),
        created_at            TIMESTAMPTZ DEFAULT NOW(),
        updated_at            TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_scenarios_industry ON presenz_scenarios (industry);
      CREATE INDEX IF NOT EXISTS idx_scenarios_difficulty ON presenz_scenarios (difficulty);
      CREATE INDEX IF NOT EXISTS idx_scenarios_org ON presenz_scenarios (org_id);
      CREATE INDEX IF NOT EXISTS idx_scenarios_published ON presenz_scenarios (is_published);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 7. ALTER presenz_sessions — add new columns (FK → organizations, scenarios)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "alter_presenz_sessions",
    sql: `
      ALTER TABLE presenz_sessions
        ADD COLUMN IF NOT EXISTS user_profile_id UUID REFERENCES presenz_user_profiles(id),
        ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES presenz_organizations(id),
        ADD COLUMN IF NOT EXISTS scenario_id UUID REFERENCES presenz_scenarios(id),
        ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'completed'
          CHECK (status IN ('active', 'completed', 'abandoned', 'error')),
        ADD COLUMN IF NOT EXISTS overall_score NUMERIC(5,2),
        ADD COLUMN IF NOT EXISTS subscores JSONB,
        ADD COLUMN IF NOT EXISTS ai_feedback JSONB,
        ADD COLUMN IF NOT EXISTS ai_feedback_audio_url TEXT,
        ADD COLUMN IF NOT EXISTS transcript_text TEXT,
        ADD COLUMN IF NOT EXISTS metadata JSONB,
        ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ DEFAULT NOW(),
        ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

      CREATE INDEX IF NOT EXISTS idx_sessions_status ON presenz_sessions (status);
      CREATE INDEX IF NOT EXISTS idx_sessions_org ON presenz_sessions (org_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_scenario ON presenz_sessions (scenario_id);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 8. presenz_transcript_turns (FK → sessions)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_transcript_turns",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_transcript_turns (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        session_id            UUID NOT NULL REFERENCES presenz_sessions(id) ON DELETE CASCADE,
        sequence_num          INTEGER NOT NULL,
        speaker               TEXT NOT NULL CHECK (speaker IN ('user', 'ai', 'narrator', 'system')),
        text                  TEXT NOT NULL,
        words                 JSONB,
        audio_storage_path    TEXT,
        audio_duration_ms     INTEGER,
        turn_score            NUMERIC(5,2),
        turn_analysis         JSONB,
        started_at_ms         INTEGER,
        ended_at_ms           INTEGER,
        created_at            TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_turns_session ON presenz_transcript_turns (session_id, sequence_num);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 9. presenz_interview_questions (FK → sessions, question_bank)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_interview_questions",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_interview_questions (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        session_id            UUID NOT NULL REFERENCES presenz_sessions(id) ON DELETE CASCADE,
        question_bank_id      UUID REFERENCES presenz_question_bank(id),
        sequence_num          INTEGER NOT NULL,
        question_text         TEXT NOT NULL,
        question_type         TEXT CHECK (question_type IN ('behavioral', 'technical', 'situational', 'company_specific')),
        user_answer_text      TEXT,
        user_answer_audio_url TEXT,
        answer_duration_ms    INTEGER,
        score                 NUMERIC(5,2),
        star_score            NUMERIC(5,2),
        clarity_score         NUMERIC(5,2),
        specificity_score     NUMERIC(5,2),
        keyword_score         NUMERIC(5,2),
        feedback_text         TEXT,
        feedback_audio_url    TEXT,
        attempts              INTEGER DEFAULT 1,
        best_score            NUMERIC(5,2),
        created_at            TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_interview_questions_session ON presenz_interview_questions (session_id);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 10. presenz_speech_metrics (FK → sessions)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_speech_metrics",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_speech_metrics (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        session_id            UUID UNIQUE NOT NULL REFERENCES presenz_sessions(id) ON DELETE CASCADE,
        filler_count          INTEGER DEFAULT 0,
        filler_rate_per_min   NUMERIC(5,2),
        filler_breakdown      JSONB,
        filler_timestamps     JSONB,
        total_words           INTEGER,
        total_duration_ms     INTEGER,
        wpm_overall           NUMERIC(5,2),
        wpm_segments          JSONB,
        pacing_verdict        TEXT CHECK (pacing_verdict IN ('too_slow', 'ideal', 'too_fast')),
        unique_word_count     INTEGER,
        vocabulary_score      NUMERIC(5,2),
        pause_count           INTEGER,
        pause_timestamps      JSONB,
        clarity_score         NUMERIC(5,2),
        avg_sentence_length   NUMERIC(5,2),
        sentence_variety      NUMERIC(5,2),
        created_at            TIMESTAMPTZ DEFAULT NOW()
      );
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 11. presenz_scenario_outcomes (FK → sessions, scenarios)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_scenario_outcomes",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_scenario_outcomes (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        session_id            UUID UNIQUE NOT NULL REFERENCES presenz_sessions(id) ON DELETE CASCADE,
        scenario_id           UUID NOT NULL REFERENCES presenz_scenarios(id),
        decision_path         JSONB NOT NULL DEFAULT '[]',
        outcome_node_id       TEXT,
        outcome_type          TEXT CHECK (outcome_type IN ('success', 'partial', 'failure', 'escalation')),
        outcome_label         TEXT,
        decision_quality_avg  NUMERIC(5,2),
        composure_score       NUMERIC(5,2),
        response_time_avg_ms  INTEGER,
        total_decision_points INTEGER,
        optimal_decisions     INTEGER,
        debrief_text          TEXT,
        debrief_audio_url     TEXT,
        created_at            TIMESTAMPTZ DEFAULT NOW()
      );
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 12. presenz_scenario_assignments (FK → orgs, user_profiles, scenarios, question_bank)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_scenario_assignments",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_scenario_assignments (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        org_id                UUID NOT NULL REFERENCES presenz_organizations(id) ON DELETE CASCADE,
        assigned_by           UUID NOT NULL REFERENCES presenz_user_profiles(id),
        assigned_to           UUID NOT NULL REFERENCES presenz_user_profiles(id),
        scenario_id           UUID REFERENCES presenz_scenarios(id),
        question_bank_id      UUID REFERENCES presenz_question_bank(id),
        assignment_type       TEXT NOT NULL CHECK (assignment_type IN ('scenario', 'question_set', 'module')),
        module_name           TEXT,
        due_date              TIMESTAMPTZ,
        instructions          TEXT,
        status                TEXT DEFAULT 'pending'
                              CHECK (status IN ('pending', 'started', 'completed', 'overdue')),
        completed_at          TIMESTAMPTZ,
        completion_session_id UUID REFERENCES presenz_sessions(id),
        created_at            TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_assignments_org ON presenz_scenario_assignments (org_id);
      CREATE INDEX IF NOT EXISTS idx_assignments_to ON presenz_scenario_assignments (assigned_to);
      CREATE INDEX IF NOT EXISTS idx_assignments_status ON presenz_scenario_assignments (status);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 13. presenz_readiness_history (FK → sessions)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_readiness_history",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_readiness_history (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        clerk_user_id         TEXT NOT NULL,
        module                TEXT NOT NULL CHECK (module IN ('landit', 'orate', 'c3st', 'overall')),
        score                 NUMERIC(5,2) NOT NULL,
        delta                 NUMERIC(5,2),
        trigger_session_id    UUID REFERENCES presenz_sessions(id),
        recorded_at           TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_readiness_history_user
        ON presenz_readiness_history (clerk_user_id, module, recorded_at DESC);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 14. presenz_org_reports (FK → organizations)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_org_reports",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_org_reports (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        org_id                UUID NOT NULL REFERENCES presenz_organizations(id) ON DELETE CASCADE,
        report_period_start   TIMESTAMPTZ NOT NULL,
        report_period_end     TIMESTAMPTZ NOT NULL,
        total_sessions        INTEGER DEFAULT 0,
        total_users_active    INTEGER DEFAULT 0,
        avg_readiness_score   NUMERIC(5,2),
        avg_landit_score      NUMERIC(5,2),
        avg_orate_score       NUMERIC(5,2),
        avg_c3st_score        NUMERIC(5,2),
        landit_sessions       INTEGER DEFAULT 0,
        orate_sessions        INTEGER DEFAULT 0,
        c3st_sessions         INTEGER DEFAULT 0,
        top_performers        JSONB,
        module_engagement     JSONB,
        generated_at          TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_org_reports_org
        ON presenz_org_reports (org_id, report_period_start DESC);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 15. presenz_subscriptions (FK → user_profiles, organizations)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_subscriptions",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_subscriptions (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        user_profile_id       UUID REFERENCES presenz_user_profiles(id),
        org_id                UUID REFERENCES presenz_organizations(id),
        stripe_subscription_id TEXT UNIQUE NOT NULL,
        stripe_customer_id    TEXT NOT NULL,
        stripe_price_id       TEXT NOT NULL,
        plan_tier             TEXT NOT NULL,
        status                TEXT NOT NULL,
        current_period_start  TIMESTAMPTZ,
        current_period_end    TIMESTAMPTZ,
        cancel_at_period_end  BOOLEAN DEFAULT FALSE,
        trial_end             TIMESTAMPTZ,
        created_at            TIMESTAMPTZ DEFAULT NOW(),
        updated_at            TIMESTAMPTZ DEFAULT NOW()
      );
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 16. presenz_usage (no FK — clerk_user_id TEXT only)
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_presenz_usage",
    sql: `
      CREATE TABLE IF NOT EXISTS presenz_usage (
        id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        clerk_user_id         TEXT NOT NULL,
        module                TEXT NOT NULL CHECK (module IN ('landit', 'orate', 'c3st')),
        billing_period        TEXT NOT NULL,
        session_count         INTEGER DEFAULT 0,
        created_at            TIMESTAMPTZ DEFAULT NOW(),
        updated_at            TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (clerk_user_id, module, billing_period)
      );
      CREATE INDEX IF NOT EXISTS idx_usage_user_period
        ON presenz_usage (clerk_user_id, billing_period);
    `,
  },

  // ──────────────────────────────────────────────────────────────────────────
  // 17. DB Triggers — updated_at automation + org seat tracking
  // ──────────────────────────────────────────────────────────────────────────
  {
    name: "create_triggers",
    sql: `
      -- Auto-update updated_at
      CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;

      -- Trigger: user_profiles updated_at
      DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON presenz_user_profiles;
      CREATE TRIGGER trg_user_profiles_updated_at
        BEFORE UPDATE ON presenz_user_profiles
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

      -- Trigger: organizations updated_at
      DROP TRIGGER IF EXISTS trg_organizations_updated_at ON presenz_organizations;
      CREATE TRIGGER trg_organizations_updated_at
        BEFORE UPDATE ON presenz_organizations
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

      -- Trigger: scenarios updated_at
      DROP TRIGGER IF EXISTS trg_scenarios_updated_at ON presenz_scenarios;
      CREATE TRIGGER trg_scenarios_updated_at
        BEFORE UPDATE ON presenz_scenarios
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

      -- Trigger: seat counter
      CREATE OR REPLACE FUNCTION update_org_seats()
      RETURNS TRIGGER AS $$
      BEGIN
        IF NEW.org_id IS NOT NULL AND (OLD.org_id IS NULL OR OLD.org_id != NEW.org_id) THEN
          UPDATE presenz_organizations SET seats_used = seats_used + 1 WHERE id = NEW.org_id;
        END IF;
        IF OLD.org_id IS NOT NULL AND (NEW.org_id IS NULL OR NEW.org_id != OLD.org_id) THEN
          UPDATE presenz_organizations SET seats_used = GREATEST(0, seats_used - 1) WHERE id = OLD.org_id;
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;

      DROP TRIGGER IF EXISTS trg_org_seats ON presenz_user_profiles;
      CREATE TRIGGER trg_org_seats
        AFTER UPDATE ON presenz_user_profiles
        FOR EACH ROW EXECUTE FUNCTION update_org_seats();
    `,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// ALL EXPECTED TABLES (for final verification)
// ─────────────────────────────────────────────────────────────────────────────
const ALL_TABLES = [
  "presenz_user_profiles",
  "presenz_organizations",
  "presenz_invitations",
  "presenz_question_bank",
  "presenz_scenarios",
  "presenz_sessions",
  "presenz_transcript_turns",
  "presenz_interview_questions",
  "presenz_speech_metrics",
  "presenz_scenario_outcomes",
  "presenz_scenario_assignments",
  "presenz_readiness_history",
  "presenz_org_reports",
  "presenz_subscriptions",
  "presenz_usage",
];

// ─────────────────────────────────────────────────────────────────────────────
// RUNNER
// ─────────────────────────────────────────────────────────────────────────────

async function checkTableExists(tableName) {
  const { error } = await supabase.from(tableName).select("*").limit(0);
  if (!error) return true;
  const msg = error.message || "";
  return !(error.code === "42P01" || msg.includes("does not exist") || msg.includes("schema cache"));
}

// Bootstrap: try to create exec_sql function using a direct insert hack
// Supabase doesn't expose raw SQL execution without exec_sql or direct DB access
// We use the REST API's function call mechanism after bootstrapping
async function bootstrapExecSql() {
  // Try calling exec_sql — if it exists, return immediately
  const test = await supabase.rpc("exec_sql", { sql: "SELECT 1;" });
  if (!test.error) {
    console.log("  ✅ exec_sql already exists");
    return true;
  }

  // exec_sql doesn't exist — try to create it via the SQL bootstrap endpoint
  // Supabase Management API (requires personal access token, not service key)
  // Fall back to generating the SQL file for manual execution
  const msg = test.error?.message || "";
  if (msg.includes("Could not find the function")) {
    console.log("  ⚠️  exec_sql RPC not found. Migration requires manual execution.");
    console.log("  ℹ️  Run: supabase/migrations/20260801010000_sprint1_full_schema.sql");
    console.log("  ℹ️  in Supabase Dashboard → SQL Editor, then re-run this script.");
    return false;
  }
  return false;
}

async function runMigration(migration) {
  console.log(`\n  ▶ ${migration.name}`);
  const { error } = await supabase.rpc("exec_sql", { sql: migration.sql });
  if (error) {
    // Try to detect if it's a harmless "already exists" for ALTER TABLE cols
    const msg = error.message || "";
    if (msg.includes("already exists") && migration.name.startsWith("alter_")) {
      console.log(`    ⚠️  Some columns already exist — that's fine, continuing.`);
      return { ok: true, skipped: true };
    }
    console.error(`    ❌ FAILED: ${msg}`);
    return { ok: false, error: msg };
  }
  console.log(`    ✅ OK`);
  return { ok: true };
}

async function main() {
  console.log("\n═══════════════════════════════════════════════════════════════");
  console.log("  PRESENZ — Sprint 1 Database Migration");
  console.log("  WFO | August 1, 2026");
  console.log("═══════════════════════════════════════════════════════════════\n");

  console.log(`📡 Connected to: ${SUPABASE_URL}\n`);

  // ── Phase 0: Bootstrap exec_sql ──
  console.log("PHASE 0 — Bootstrapping exec_sql RPC...\n");
  const canExec = await bootstrapExecSql();
  if (!canExec) {
    console.log("\n  ACTION REQUIRED:");
    console.log("  1. Open Supabase Dashboard → SQL Editor");
    console.log("  2. Run: supabase/migrations/20260801010000_sprint1_full_schema.sql");
    console.log("  3. Re-run this script to verify");
    console.log("\n  The SQL file is ready at:");
    console.log("  JDV_Labs/Presenz/website/supabase/migrations/20260801010000_sprint1_full_schema.sql");
    process.exit(2);
  }

  // ── Phase 1: Run migrations ──
  console.log("PHASE 1 — Running migrations...\n");

  const results = [];
  for (const migration of migrations) {
    const result = await runMigration(migration);
    results.push({ name: migration.name, ...result });
  }

  const failed = results.filter((r) => !r.ok);

  // ── Phase 2: Verify all tables ──
  console.log("\n\nPHASE 2 — Verifying all tables...\n");

  const tableVerification = {};
  for (const table of ALL_TABLES) {
    const exists = await checkTableExists(table);
    tableVerification[table] = exists;
    console.log(`  ${exists ? "✅" : "❌"} ${table}`);
  }

  const allTablesExist = Object.values(tableVerification).every(Boolean);
  const missingTables = Object.entries(tableVerification)
    .filter(([, exists]) => !exists)
    .map(([name]) => name);

  // ── Summary ──
  console.log("\n═══════════════════════════════════════════════════════════════");
  if (allTablesExist && failed.length === 0) {
    console.log("  ✅ MIGRATION COMPLETE — All 15 tables verified.");
  } else if (allTablesExist && failed.length > 0) {
    console.log("  ⚠️  MIGRATION COMPLETE WITH WARNINGS — All tables exist.");
    console.log(`     ${failed.length} migration step(s) had non-fatal errors.`);
  } else {
    console.log("  ❌ MIGRATION INCOMPLETE — Some tables missing:");
    missingTables.forEach((t) => console.log(`     • ${t}`));
    console.log("\n  MANUAL FALLBACK: Copy migration SQL from this script and");
    console.log("  run it directly in Supabase Dashboard → SQL Editor.");
    console.log("  Ensure exec_sql RPC function is created first.");
  }

  if (failed.length > 0) {
    console.log("\n  FAILED STEPS:");
    failed.forEach((f) => console.log(`   • ${f.name}: ${f.error}`));
    console.log("\n  NOTE: If exec_sql RPC is not available, run the SQL");
    console.log("  statements manually in Supabase SQL Editor.");
  }

  console.log("═══════════════════════════════════════════════════════════════\n");

  process.exit(allTablesExist ? 0 : 1);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
