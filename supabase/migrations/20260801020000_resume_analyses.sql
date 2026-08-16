CREATE TABLE IF NOT EXISTS presenz_resume_analyses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_user_id   TEXT NOT NULL,
  analysis_json   JSONB NOT NULL,
  ats_score       INTEGER NOT NULL CHECK (ats_score >= 0 AND ats_score <= 100),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE presenz_resume_analyses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access" ON presenz_resume_analyses
  FOR ALL USING (true);

CREATE INDEX IF NOT EXISTS idx_resume_analyses_clerk_user_id
  ON presenz_resume_analyses (clerk_user_id);

CREATE INDEX IF NOT EXISTS idx_resume_analyses_created_at
  ON presenz_resume_analyses (created_at DESC);
