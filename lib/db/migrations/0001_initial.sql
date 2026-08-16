-- ============================================================================
-- Presenz — Initial Migration
-- Target: PostgreSQL 16 (self-hosted Docker)
-- Migration: 0001_initial.sql
-- Date: 2026-08-09
--
-- Run this file to create the full Presenz schema on a fresh PostgreSQL instance.
-- Docker Compose mounts this file to /docker-entrypoint-initdb.d/ so it runs
-- automatically on first container start.
--
-- Prerequisites:
--   1. PostgreSQL 16 with pgvector extension available
--   2. Database `presenz` already created (handled by Docker POSTGRES_DB env var)
-- ============================================================================

-- Enable pgvector for question bank embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- ─────────────────────────────────────────────────────────────────────────────
-- ENUMS
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TYPE account_type AS ENUM (
  'individual', 'enterprise_employee', 'enterprise_admin'
);

CREATE TYPE plan_tier_enum AS ENUM (
  'free', 'ready', 'pro', 'enterprise'
);

CREATE TYPE org_plan_tier_enum AS ENUM (
  'campus', 'campus_pro', 'enterprise'
);

CREATE TYPE org_type AS ENUM (
  'university', 'high_school', 'corporate', 'bootcamp'
);

CREATE TYPE session_module AS ENUM (
  'landit', 'orate', 'c3st'
);

CREATE TYPE session_status AS ENUM (
  'active', 'completed', 'abandoned', 'error'
);

CREATE TYPE invitation_status AS ENUM (
  'pending', 'accepted', 'expired', 'revoked'
);

CREATE TYPE difficulty_level AS ENUM (
  'beginner', 'intermediate', 'advanced', 'expert'
);

CREATE TYPE question_type AS ENUM (
  'behavioral', 'technical', 'situational', 'company_specific'
);

CREATE TYPE pacing_verdict AS ENUM (
  'too_slow', 'ideal', 'too_fast'
);

CREATE TYPE subscription_status AS ENUM (
  'active', 'past_due', 'canceled', 'trialing', 'incomplete'
);

CREATE TYPE assignment_status AS ENUM (
  'pending', 'started', 'completed', 'overdue'
);

CREATE TYPE outcome_type AS ENUM (
  'success', 'partial', 'failure', 'escalation'
);

-- ─────────────────────────────────────────────────────────────────────────────
-- SHARED TRIGGER: auto-update updated_at
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE 'plpgsql';

-- ─────────────────────────────────────────────────────────────────────────────
-- USER LAYER
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_user_profiles (
  id                   UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  -- Note: column named clerk_user_id for compatibility;
  -- populated with Better-Auth user IDs after migration script runs.
  clerk_user_id        TEXT UNIQUE NOT NULL,
  stripe_customer_id   TEXT,
  email                TEXT,
  full_name            TEXT,
  avatar_url           TEXT,
  account_type         account_type NOT NULL DEFAULT 'individual',
  org_id               UUID,
  role                 TEXT CHECK (role IN ('student', 'professional', 'other')),
  primary_goal         TEXT CHECK (primary_goal IN ('get_hired', 'improve_speaking', 'perform_under_pressure', 'all_three')),
  active_modules       TEXT[] DEFAULT ARRAY['landit', 'orate', 'c3st'],
  onboarding_complete  BOOLEAN NOT NULL DEFAULT false,
  plan_tier            plan_tier_enum NOT NULL DEFAULT 'free',
  readiness_score      NUMERIC(5,2) NOT NULL DEFAULT 0,
  landit_score         NUMERIC(5,2) NOT NULL DEFAULT 0,
  orate_score          NUMERIC(5,2) NOT NULL DEFAULT 0,
  c3st_score           NUMERIC(5,2) NOT NULL DEFAULT 0,
  edu_verified         BOOLEAN NOT NULL DEFAULT false,
  invited_by           UUID,
  last_active_at       TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX presenz_user_profiles_clerk_user_id_idx ON presenz_user_profiles(clerk_user_id);

CREATE TRIGGER update_presenz_user_profiles_updated_at
  BEFORE UPDATE ON presenz_user_profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_organizations (
  id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  clerk_org_id          TEXT,
  stripe_customer_id    TEXT,
  name                  TEXT NOT NULL,
  slug                  TEXT NOT NULL UNIQUE,
  type                  org_type NOT NULL,
  domain                TEXT,
  logo_url              TEXT,
  brand_color           TEXT,
  custom_name           TEXT,
  plan_tier             org_plan_tier_enum NOT NULL DEFAULT 'campus',
  seat_limit            INTEGER NOT NULL DEFAULT 0,
  seats_used            INTEGER NOT NULL DEFAULT 0,
  modules_enabled       TEXT[] DEFAULT ARRAY['landit', 'orate', 'c3st'],
  contract_start        TIMESTAMPTZ,
  contract_end          TIMESTAMPTZ,
  allow_custom_scenarios BOOLEAN NOT NULL DEFAULT false,
  allow_data_export     BOOLEAN NOT NULL DEFAULT false,
  lms_integration       TEXT,
  is_active             BOOLEAN NOT NULL DEFAULT true,
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER update_presenz_organizations_updated_at
  BEFORE UPDATE ON presenz_organizations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_invitations (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id      UUID NOT NULL,
  invited_by  UUID NOT NULL,
  email       TEXT NOT NULL,
  role_in_org TEXT NOT NULL DEFAULT 'member' CHECK (role_in_org IN ('member', 'admin')),
  token       TEXT NOT NULL UNIQUE,
  status      invitation_status NOT NULL DEFAULT 'pending',
  accepted_by UUID,
  expires_at  TIMESTAMPTZ NOT NULL,
  sent_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ
);

CREATE INDEX presenz_invitations_email_org_idx ON presenz_invitations(email, org_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- SESSION LAYER
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_sessions (
  id                      UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  clerk_user_id           TEXT NOT NULL,
  user_profile_id         UUID,
  org_id                  UUID,
  module                  session_module NOT NULL,
  session_type            TEXT NOT NULL,
  status                  session_status NOT NULL DEFAULT 'active',
  started_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at            TIMESTAMPTZ,
  duration_seconds        INTEGER,
  overall_score           NUMERIC(5,2),
  subscores               JSONB,
  metadata                JSONB,
  scenario_id             UUID,
  ai_feedback             JSONB,
  ai_feedback_audio_url   TEXT,
  transcript_text         TEXT,
  -- Legacy columns kept for compatibility during migration
  score                   NUMERIC(5,2),
  feedback                JSONB,
  transcript              TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX presenz_sessions_clerk_user_id_idx ON presenz_sessions(clerk_user_id);
CREATE INDEX presenz_sessions_module_idx ON presenz_sessions(module);

-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_transcript_turns (
  id                  UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id          UUID NOT NULL,
  sequence_num        INTEGER NOT NULL,
  speaker             TEXT NOT NULL CHECK (speaker IN ('user', 'ai', 'narrator', 'system')),
  text                TEXT NOT NULL,
  words               JSONB,
  audio_storage_path  TEXT,
  audio_duration_ms   INTEGER,
  turn_score          NUMERIC(5,2),
  turn_analysis       JSONB,
  started_at_ms       INTEGER,
  ended_at_ms         INTEGER,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX presenz_transcript_turns_session_id_idx ON presenz_transcript_turns(session_id);

-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_interview_questions (
  id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id            UUID NOT NULL,
  question_bank_id      UUID,
  sequence_num          INTEGER NOT NULL,
  question_text         TEXT NOT NULL,
  question_type         question_type,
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
  attempts              INTEGER NOT NULL DEFAULT 1,
  best_score            NUMERIC(5,2),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX presenz_interview_questions_session_id_idx ON presenz_interview_questions(session_id);

-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_speech_metrics (
  id                  UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id          UUID NOT NULL UNIQUE,
  filler_count        INTEGER NOT NULL DEFAULT 0,
  filler_rate_per_min NUMERIC(6,2),
  filler_breakdown    JSONB,
  filler_timestamps   JSONB,
  total_words         INTEGER,
  total_duration_ms   INTEGER,
  wpm_overall         NUMERIC(6,2),
  wpm_segments        JSONB,
  pacing_verdict      pacing_verdict,
  unique_word_count   INTEGER,
  vocabulary_score    NUMERIC(5,2),
  pause_count         INTEGER,
  pause_timestamps    JSONB,
  clarity_score       NUMERIC(5,2),
  avg_sentence_length NUMERIC(6,2),
  sentence_variety    NUMERIC(5,2),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX presenz_speech_metrics_session_id_idx ON presenz_speech_metrics(session_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- SCENARIO LAYER
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_scenarios (
  id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id                UUID,
  slug                  TEXT NOT NULL UNIQUE,
  title                 TEXT NOT NULL,
  subtitle              TEXT,
  description           TEXT NOT NULL,
  industry              TEXT NOT NULL,
  difficulty            difficulty_level NOT NULL,
  estimated_minutes     INTEGER NOT NULL,
  color                 TEXT NOT NULL,
  situation_briefing    TEXT NOT NULL,
  ai_character_name     TEXT NOT NULL,
  ai_character_persona  TEXT NOT NULL,
  narrator_intro        TEXT,
  decision_tree         JSONB NOT NULL,
  scoring_rubric        JSONB NOT NULL,
  narrator_audio_url    TEXT,
  is_published          BOOLEAN NOT NULL DEFAULT false,
  is_enterprise_only    BOOLEAN NOT NULL DEFAULT false,
  version               INTEGER NOT NULL DEFAULT 1,
  created_by            UUID,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER update_presenz_scenarios_updated_at
  BEFORE UPDATE ON presenz_scenarios
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_scenario_outcomes (
  id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id            UUID NOT NULL,
  scenario_id           UUID NOT NULL,
  decision_path         JSONB NOT NULL,
  outcome_node_id       TEXT,
  outcome_type          outcome_type,
  outcome_label         TEXT,
  decision_quality_avg  NUMERIC(5,2),
  composure_score       NUMERIC(5,2),
  response_time_avg_ms  INTEGER,
  total_decision_points INTEGER,
  optimal_decisions     INTEGER,
  debrief_text          TEXT,
  debrief_audio_url     TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX presenz_scenario_outcomes_session_id_idx ON presenz_scenario_outcomes(session_id);

-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_scenario_assignments (
  id                     UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id                 UUID NOT NULL,
  assigned_by            UUID NOT NULL,
  assigned_to            UUID NOT NULL,
  scenario_id            UUID,
  question_bank_id       UUID,
  assignment_type        TEXT NOT NULL CHECK (assignment_type IN ('scenario', 'question_set', 'module')),
  module_name            TEXT,
  due_date               TIMESTAMPTZ,
  instructions           TEXT,
  status                 assignment_status NOT NULL DEFAULT 'pending',
  completed_at           TIMESTAMPTZ,
  completion_session_id  UUID,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- QUESTION BANK (with pgvector for embedding search)
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_question_bank (
  id                  UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id              UUID,
  module              session_module NOT NULL,
  category            TEXT NOT NULL,
  difficulty          difficulty_level,
  tags                TEXT[],
  industries          TEXT[],
  experience_levels   TEXT[],
  question_text       TEXT NOT NULL,
  ideal_answer_notes  TEXT,
  sample_strong_answer TEXT,
  sample_weak_answer  TEXT,
  -- pgvector embedding for semantic similarity search (1536 dims = OpenAI text-embedding-ada-002)
  embedding           vector(1536),
  is_published        BOOLEAN NOT NULL DEFAULT false,
  usage_count         INTEGER NOT NULL DEFAULT 0,
  avg_score           NUMERIC(5,2),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER update_presenz_question_bank_updated_at
  BEFORE UPDATE ON presenz_question_bank
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Index for vector similarity search (IVFFlat — good for beta scale)
-- Run AFTER loading question data, when there are enough rows for clustering
-- CREATE INDEX presenz_question_bank_embedding_idx ON presenz_question_bank
--   USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- ─────────────────────────────────────────────────────────────────────────────
-- PROGRESS + REPORTING
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_readiness_history (
  id                  UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  clerk_user_id       TEXT NOT NULL,
  module              TEXT NOT NULL CHECK (module IN ('landit', 'orate', 'c3st', 'overall')),
  score               NUMERIC(5,2) NOT NULL,
  delta               NUMERIC(5,2),
  trigger_session_id  UUID,
  recorded_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX presenz_readiness_history_clerk_user_id_idx ON presenz_readiness_history(clerk_user_id);

-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_org_reports (
  id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id                UUID NOT NULL,
  report_period_start   TIMESTAMPTZ NOT NULL,
  report_period_end     TIMESTAMPTZ NOT NULL,
  total_sessions        INTEGER NOT NULL DEFAULT 0,
  total_users_active    INTEGER NOT NULL DEFAULT 0,
  avg_readiness_score   NUMERIC(5,2),
  avg_landit_score      NUMERIC(5,2),
  avg_orate_score       NUMERIC(5,2),
  avg_c3st_score        NUMERIC(5,2),
  landit_sessions       INTEGER NOT NULL DEFAULT 0,
  orate_sessions        INTEGER NOT NULL DEFAULT 0,
  c3st_sessions         INTEGER NOT NULL DEFAULT 0,
  top_performers        JSONB,
  module_engagement     JSONB,
  generated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- BILLING
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_subscriptions (
  id                      UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_profile_id         UUID,
  org_id                  UUID,
  stripe_subscription_id  TEXT NOT NULL UNIQUE,
  stripe_customer_id      TEXT NOT NULL,
  stripe_price_id         TEXT NOT NULL,
  plan_tier               plan_tier_enum NOT NULL,
  status                  subscription_status NOT NULL,
  current_period_start    TIMESTAMPTZ,
  current_period_end      TIMESTAMPTZ,
  cancel_at_period_end    BOOLEAN NOT NULL DEFAULT false,
  trial_end               TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER update_presenz_subscriptions_updated_at
  BEFORE UPDATE ON presenz_subscriptions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE presenz_usage (
  id             UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  clerk_user_id  TEXT NOT NULL,
  module         session_module NOT NULL,
  billing_period TEXT NOT NULL, -- 'YYYY-MM'
  session_count  INTEGER NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(clerk_user_id, module, billing_period)
);

CREATE TRIGGER update_presenz_usage_updated_at
  BEFORE UPDATE ON presenz_usage
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─────────────────────────────────────────────────────────────────────────────
-- BETTER-AUTH TABLES
-- Better-Auth will auto-create these via its CLI migrate command,
-- but they are included here for documentation and manual setup.
-- If Better-Auth has already run `npx better-auth migrate`, skip these.
-- ─────────────────────────────────────────────────────────────────────────────

-- NOTE: Better-Auth auto-generates its own tables (user, session, account,
-- verification) when you run `npx better-auth migrate`. The names and exact
-- columns depend on the Better-Auth version and plugins configured.
-- Do NOT pre-create Better-Auth tables manually here to avoid schema conflicts.
-- Let Better-Auth manage its own tables.

-- ─────────────────────────────────────────────────────────────────────────────
-- END OF MIGRATION
-- ─────────────────────────────────────────────────────────────────────────────
