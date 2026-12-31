-- Presenz user_profiles table
-- Run this in Supabase SQL editor to create the table

CREATE TABLE IF NOT EXISTS presenz_user_profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  clerk_user_id TEXT UNIQUE NOT NULL,
  full_name TEXT,
  role TEXT CHECK (role IN ('student', 'professional', 'other')),
  primary_goal TEXT CHECK (primary_goal IN ('get_hired', 'improve_speaking', 'perform_under_pressure', 'all_three')),
  active_modules TEXT[] DEFAULT ARRAY['recruitment', 'development', 'learning'],
  readiness_score NUMERIC(5,2) DEFAULT 0,
  onboarding_complete BOOLEAN DEFAULT false,
  plan_tier TEXT DEFAULT 'free' CHECK (plan_tier IN ('free', 'student', 'pro', 'enterprise')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Row level security
ALTER TABLE presenz_user_profiles ENABLE ROW LEVEL SECURITY;

-- Allow service role full access (used by our API routes)
CREATE POLICY "Service role full access" ON presenz_user_profiles
  FOR ALL USING (true);

-- Index on clerk_user_id for fast lookups
CREATE INDEX IF NOT EXISTS presenz_user_profiles_clerk_user_id_idx 
  ON presenz_user_profiles(clerk_user_id);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_presenz_user_profiles_updated_at
  BEFORE UPDATE ON presenz_user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
