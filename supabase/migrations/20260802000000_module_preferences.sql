-- ============================================================
-- PRESENZ — Module Intake Preferences
-- Migration: 20260802000000_module_preferences.sql
-- Sprint: Intake Forms — 2026-08-02
-- ============================================================

CREATE TABLE IF NOT EXISTS presenz_module_preferences (
  id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_profile_id       UUID NOT NULL REFERENCES presenz_user_profiles(id) ON DELETE CASCADE,
  module                TEXT NOT NULL CHECK (module IN ('landit', 'orate', 'c3st')),

  -- ── LandIt fields ──────────────────────────────────────────
  landit_industry       TEXT,
  landit_target_role    TEXT,
  landit_experience     TEXT CHECK (landit_experience IN (
                          'student', 'early', 'building', 'seasoned', 'senior'
                        )),
  landit_practice_areas TEXT[],    -- e.g. ['resume','mock_interview','salary','cover_letter']
  landit_challenge      TEXT,      -- free text, max 280 chars

  -- ── Orate fields ───────────────────────────────────────────
  orate_context         TEXT CHECK (orate_context IN (
                          'presentation', 'media_interview', 'conference', 'pitch', 'everyday'
                        )),
  orate_audience        TEXT CHECK (orate_audience IN (
                          'executives', 'peers', 'general_public', 'academic', 'clients'
                        )),
  orate_weaknesses      TEXT[],    -- e.g. ['fillers','pacing','nerves','clarity','structure','presence']
  orate_session_goal    TEXT,      -- free text, max 240 chars

  -- ── C3ST fields ────────────────────────────────────────────
  c3st_industry         TEXT,
  c3st_role             TEXT,
  c3st_pressure_level   TEXT CHECK (c3st_pressure_level IN (
                          'beginner', 'intermediate', 'advanced', 'expert'
                        )),
  c3st_scenario_goals   TEXT[],    -- e.g. ['salary_negotiation','conflict','investor_pitch','crisis']

  -- ── Meta ───────────────────────────────────────────────────
  intake_skipped        BOOLEAN DEFAULT FALSE,
  intake_completed_at   TIMESTAMPTZ,
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE (user_profile_id, module)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_module_prefs_user ON presenz_module_preferences (user_profile_id);
CREATE INDEX IF NOT EXISTS idx_module_prefs_module ON presenz_module_preferences (module);

-- RLS
ALTER TABLE presenz_module_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role full access" ON presenz_module_preferences
  FOR ALL USING (true);

-- Auto-update updated_at
CREATE TRIGGER update_presenz_module_preferences_updated_at
  BEFORE UPDATE ON presenz_module_preferences
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
