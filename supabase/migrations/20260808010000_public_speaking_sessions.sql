-- ============================================================
-- Public Speaking Training — Sessions Table
-- CTO | JDV Labs | 2026-08-08
-- SIP: Public Speaking Module
-- Created via exec_sql RPC | Applied to production Supabase
-- ============================================================

CREATE TABLE IF NOT EXISTS public_speaking_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL,
  session_id TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  drill_type TEXT NOT NULL,
  topic TEXT,
  target_audience TEXT,
  target_duration_seconds INTEGER,
  actual_duration_seconds INTEGER,
  recording_time_seconds INTEGER,
  word_count INTEGER,
  words_per_minute NUMERIC(6,2),
  overall_score INTEGER CHECK (overall_score >= 0 AND overall_score <= 100),
  clarity_score INTEGER CHECK (clarity_score >= 0 AND clarity_score <= 100),
  pacing_score INTEGER CHECK (pacing_score >= 0 AND pacing_score <= 100),
  confidence_score INTEGER CHECK (confidence_score >= 0 AND confidence_score <= 100),
  vocabulary_score INTEGER CHECK (vocabulary_score >= 0 AND vocabulary_score <= 100),
  filler_word_count INTEGER DEFAULT 0,
  filler_words_detected JSONB DEFAULT '[]',
  transcript TEXT,
  ai_feedback TEXT,
  strengths JSONB DEFAULT '[]',
  improvements JSONB DEFAULT '[]',
  intake_context JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_pss_user_id ON public_speaking_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_pss_created_at ON public_speaking_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pss_drill_type ON public_speaking_sessions(drill_type);
