-- Presenz Initial Database Schema
-- Migration: 20260801000000_initial_schema
-- Created: 2026-08-01

-- ============================================================
-- Table: presenz_user_profiles
-- Stores user profile data linked to Clerk user IDs
-- ============================================================
CREATE TABLE IF NOT EXISTS presenz_user_profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  clerk_user_id TEXT UNIQUE NOT NULL,
  full_name TEXT,
  role TEXT CHECK (role IN ('student', 'professional', 'other')),
  primary_goal TEXT CHECK (primary_goal IN ('get_hired', 'improve_speaking', 'perform_under_pressure', 'all_three')),
  active_modules TEXT[] DEFAULT ARRAY['landit', 'orate', 'c3st'],
  readiness_score NUMERIC DEFAULT 0,
  onboarding_complete BOOLEAN DEFAULT FALSE,
  plan_tier TEXT DEFAULT 'free' CHECK (plan_tier IN ('free', 'student', 'pro', 'enterprise')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Table: presenz_sessions
-- Stores individual training session records
-- ============================================================
CREATE TABLE IF NOT EXISTS presenz_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  clerk_user_id TEXT NOT NULL,
  module TEXT NOT NULL CHECK (module IN ('landit', 'orate', 'c3st')),
  session_type TEXT,
  score NUMERIC,
  feedback JSONB,
  transcript TEXT,
  duration_seconds INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- Indexes for performance
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_presenz_sessions_clerk_user_id
  ON presenz_sessions (clerk_user_id);

CREATE INDEX IF NOT EXISTS idx_presenz_sessions_module
  ON presenz_sessions (module);

CREATE INDEX IF NOT EXISTS idx_presenz_sessions_created_at
  ON presenz_sessions (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_presenz_user_profiles_clerk_user_id
  ON presenz_user_profiles (clerk_user_id);

-- ============================================================
-- Auto-update updated_at trigger
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_presenz_user_profiles_updated_at
  ON presenz_user_profiles;

CREATE TRIGGER update_presenz_user_profiles_updated_at
  BEFORE UPDATE ON presenz_user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- Row Level Security (RLS) — disabled for now, service role bypasses
-- Enable when adding user-facing queries with anon key
-- ============================================================
-- ALTER TABLE presenz_user_profiles ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE presenz_sessions ENABLE ROW LEVEL SECURITY;
