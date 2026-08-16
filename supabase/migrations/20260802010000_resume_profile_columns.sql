-- ============================================================
-- PRESENZ — Sprint 4 Resume Columns Migration
-- WFO | JDV Labs | 2026-08-02
-- Fix: P1.1 — PGRST204: Missing Resume Columns in Supabase
--
-- Root cause: presenz_user_profiles was created in initial_schema.sql
-- without the 4 resume columns. The resume upload route (api/landit/resume)
-- attempts to upsert these columns, causing silent PGRST204 failures.
--
-- APPLIED: 2026-08-02 via Supabase exec_sql RPC by WFO
-- ============================================================

ALTER TABLE presenz_user_profiles
  ADD COLUMN IF NOT EXISTS resume_path TEXT,
  ADD COLUMN IF NOT EXISTS resume_filename TEXT,
  ADD COLUMN IF NOT EXISTS resume_uploaded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS resume_size_bytes BIGINT;

-- Verify
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'presenz_user_profiles'
  AND column_name IN ('resume_path', 'resume_filename', 'resume_uploaded_at', 'resume_size_bytes')
ORDER BY column_name;
