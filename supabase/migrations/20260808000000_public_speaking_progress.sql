-- ============================================================
-- Public Speaking Progress Tracking
-- Sprint 4 · 2026-08-08
-- SIP: Section 3.3 & 3.4
-- ============================================================

-- Ensure presenz_sessions has the required orate fields
-- (These may already exist — using IF NOT EXISTS is safe)

ALTER TABLE presenz_sessions
  ADD COLUMN IF NOT EXISTS drill_type VARCHAR,
  ADD COLUMN IF NOT EXISTS target_audience VARCHAR,
  ADD COLUMN IF NOT EXISTS target_duration_seconds INTEGER,
  ADD COLUMN IF NOT EXISTS actual_duration_seconds INTEGER,
  ADD COLUMN IF NOT EXISTS transcript TEXT,
  ADD COLUMN IF NOT EXISTS transcript_word_count INTEGER,
  ADD COLUMN IF NOT EXISTS intake_context JSONB;

-- Index for user history queries (orate module)
CREATE INDEX IF NOT EXISTS idx_presenz_sessions_user_module
  ON presenz_sessions(clerk_user_id, module, created_at DESC);

-- Ensure presenz_speech_metrics has all required fields
ALTER TABLE presenz_speech_metrics
  ADD COLUMN IF NOT EXISTS recommendations JSONB,
  ADD COLUMN IF NOT EXISTS what_went_well TEXT,
  ADD COLUMN IF NOT EXISTS pacing_note TEXT,
  ADD COLUMN IF NOT EXISTS structure_analysis TEXT,
  ADD COLUMN IF NOT EXISTS filler_note TEXT;

-- Index for user metrics queries
CREATE INDEX IF NOT EXISTS idx_speech_metrics_user
  ON presenz_speech_metrics(session_id);

-- ============================================================
-- NEW TABLE: public_speaking_progress
-- Aggregated per-user progress metrics for Public Speaking Training
-- Updated after each completed orate session (UPSERT)
-- ============================================================

CREATE TABLE IF NOT EXISTS public_speaking_progress (
  user_id                 VARCHAR PRIMARY KEY,  -- Clerk user ID
  total_sessions          INTEGER DEFAULT 0,
  total_practice_seconds  INTEGER DEFAULT 0,
  avg_overall_score       FLOAT DEFAULT 0,
  avg_clarity_score       FLOAT DEFAULT 0,
  avg_structure_score     FLOAT DEFAULT 0,
  avg_presence_score      FLOAT DEFAULT 0,
  avg_pacing_score        FLOAT DEFAULT 0,
  avg_filler_count        FLOAT DEFAULT 0,
  avg_wpm                 FLOAT DEFAULT 0,
  best_overall_score      INTEGER DEFAULT 0,
  best_scores_by_drill    JSONB DEFAULT '{}',
  most_practiced_drill    VARCHAR,
  current_streak_days     INTEGER DEFAULT 0,
  longest_streak_days     INTEGER DEFAULT 0,
  last_session_date       DATE,
  filler_baseline         FLOAT,
  filler_current_avg      FLOAT,
  filler_trend            VARCHAR DEFAULT 'stable' CHECK (filler_trend IN ('improving', 'stable', 'worsening')),
  score_trend             VARCHAR DEFAULT 'stable' CHECK (score_trend IN ('improving', 'stable', 'declining')),
  updated_at              TIMESTAMPTZ DEFAULT now()
);

-- Row-level security
ALTER TABLE public_speaking_progress ENABLE ROW LEVEL SECURITY;

-- Policy: users can only see and modify their own progress
-- Note: uses Clerk JWT claims for auth — update auth function name if different
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'public_speaking_progress' 
    AND policyname = 'Users can only access their own progress'
  ) THEN
    CREATE POLICY "Users can only access their own progress"
      ON public_speaking_progress
      FOR ALL
      USING (user_id = auth.jwt() ->> 'sub');
  END IF;
END $$;

-- Allow service role to upsert (bypasses RLS for server-side API calls)
-- Service role key already bypasses RLS by default in Supabase

COMMENT ON TABLE public_speaking_progress IS 'Aggregated per-user Public Speaking Training progress. Updated after each completed session via upsert.';
