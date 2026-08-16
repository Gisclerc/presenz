-- ============================================================
-- Presenz — Extended User Profile Fields
-- Migration: 20260808020000_user_profile_extended.sql
-- Sprint: Custom Profile Page — 2026-08-08
-- WFO, JDV Labs — August 8, 2026
-- ============================================================
-- Extends presenz_user_profiles with coaching-specific fields.
-- All columns are optional/nullable — no breaking changes.
-- ============================================================

-- Personal Info (extended)
ALTER TABLE presenz_user_profiles
  ADD COLUMN IF NOT EXISTS display_name        TEXT,
  ADD COLUMN IF NOT EXISTS job_title           TEXT,
  ADD COLUMN IF NOT EXISTS industry            TEXT,
  ADD COLUMN IF NOT EXISTS years_experience    TEXT CHECK (years_experience IN ('0-1', '1-3', '3-5', '5-10', '10+')),
  ADD COLUMN IF NOT EXISTS location            TEXT;

-- Coaching Goals
ALTER TABLE presenz_user_profiles
  ADD COLUMN IF NOT EXISTS coaching_goal       TEXT CHECK (coaching_goal IN (
                                                  'land_a_job',
                                                  'get_promoted',
                                                  'improve_public_speaking',
                                                  'build_confidence',
                                                  'prepare_for_interviews',
                                                  'other'
                                                )),
  ADD COLUMN IF NOT EXISTS target_role         TEXT,
  ADD COLUMN IF NOT EXISTS coaching_timeline   TEXT CHECK (coaching_timeline IN (
                                                  'asap',
                                                  '1_3_months',
                                                  '3_6_months',
                                                  '6_12_months',
                                                  'just_exploring'
                                                )),
  ADD COLUMN IF NOT EXISTS biggest_challenge   TEXT;

-- Module Preferences
ALTER TABLE presenz_user_profiles
  ADD COLUMN IF NOT EXISTS preferred_modules   TEXT[],
  ADD COLUMN IF NOT EXISTS preferred_duration  TEXT CHECK (preferred_duration IN ('5', '10', '15', '30')),
  ADD COLUMN IF NOT EXISTS preferred_time      TEXT CHECK (preferred_time IN ('morning', 'afternoon', 'evening', 'weekends'));

-- Profile completeness tracking
ALTER TABLE presenz_user_profiles
  ADD COLUMN IF NOT EXISTS profile_updated_at  TIMESTAMPTZ;
