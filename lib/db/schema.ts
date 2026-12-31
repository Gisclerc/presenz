/**
 * Presenz — Drizzle ORM Schema
 * Replaces: @supabase/supabase-js + schema.sql
 * Target: PostgreSQL 16 (self-hosted in Docker)
 *
 * Migration: 2026-08-09 — Independence Migration
 * Maps 1:1 with the original schema.sql and CTO Architecture tables.
 * Note: clerk_user_id columns are preserved as-is for compatibility;
 *       they will hold Better-Auth user IDs after the user migration script runs.
 *       The column is renamed to auth_user_id at the Drizzle layer via .as() alias.
 *
 * pgvector: handled via raw SQL in migrations — Drizzle doesn't have native vector type yet.
 * Use db.execute(sql`SELECT ... <-> $1`) for similarity queries.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  pgTable,
  uuid,
  text,
  boolean,
  numeric,
  integer,
  timestamp,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
/* eslint-enable @typescript-eslint/no-explicit-any */

// ─────────────────────────────────────────────────────────────────────────────
// ENUMS
// ─────────────────────────────────────────────────────────────────────────────

export const accountTypeEnum = pgEnum("account_type", [
  "individual",
  "enterprise_employee",
  "enterprise_admin",
]);

export const planTierEnum = pgEnum("plan_tier_enum", [
  "free",
  "ready",
  "pro",
  "enterprise",
]);

export const orgPlanTierEnum = pgEnum("org_plan_tier_enum", [
  "campus",
  "campus_pro",
  "enterprise",
]);

export const orgTypeEnum = pgEnum("org_type", [
  "university",
  "high_school",
  "corporate",
  "bootcamp",
]);

export const sessionModuleEnum = pgEnum("session_module", [
  "recruitment",
  "development",
  "learning",
]);

export const sessionStatusEnum = pgEnum("session_status", [
  "active",
  "completed",
  "abandoned",
  "error",
]);

export const invitationStatusEnum = pgEnum("invitation_status", [
  "pending",
  "accepted",
  "expired",
  "revoked",
]);

export const difficultyEnum = pgEnum("difficulty_level", [
  "beginner",
  "intermediate",
  "advanced",
  "expert",
]);

export const questionTypeEnum = pgEnum("question_type", [
  "behavioral",
  "technical",
  "situational",
  "company_specific",
]);

export const pacingVerdictEnum = pgEnum("pacing_verdict", [
  "too_slow",
  "ideal",
  "too_fast",
]);

export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "active",
  "past_due",
  "canceled",
  "trialing",
  "incomplete",
]);

export const assignmentStatusEnum = pgEnum("assignment_status", [
  "pending",
  "started",
  "completed",
  "overdue",
]);

export const outcomeTypeEnum = pgEnum("outcome_type", [
  "success",
  "partial",
  "failure",
  "escalation",
]);

// ─────────────────────────────────────────────────────────────────────────────
// USER LAYER
// ─────────────────────────────────────────────────────────────────────────────

export const presenzUserProfiles = pgTable(
  "presenz_user_profiles",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),

    // auth_user_id stores the Better-Auth user ID (was clerk_user_id in Supabase era)
    // Column name kept as clerk_user_id for zero-migration-risk compatibility;
    // populated with Better-Auth IDs after scripts/migrate-clerk-users.ts runs.
    clerkUserId: text("clerk_user_id").unique().notNull(),

    stripeCustomerId: text("stripe_customer_id"),
    email: text("email"),
    fullName: text("full_name"),
    avatarUrl: text("avatar_url"),

    accountType: accountTypeEnum("account_type").default("individual").notNull(),
    orgId: uuid("org_id"),

    role: text("role"),
    primaryGoal: text("primary_goal"),
    activeModules: text("active_modules")
      .array()
      .default(sql`ARRAY['recruitment', 'development', 'learning']`),
    onboardingComplete: boolean("onboarding_complete").default(false).notNull(),

    planTier: planTierEnum("plan_tier").default("free").notNull(),

    readinessScore: numeric("readiness_score", { precision: 5, scale: 2 }).default("0").notNull(),
    recruitmentScore: numeric("recruitment_score", { precision: 5, scale: 2 }).default("0").notNull(),
    developmentScore: numeric("development_score", { precision: 5, scale: 2 }).default("0").notNull(),
    learningScore: numeric("learning_score", { precision: 5, scale: 2 }).default("0").notNull(),

    eduVerified: boolean("edu_verified").default(false).notNull(),
    invitedBy: uuid("invited_by"),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => ({
    clerkUserIdIdx: index("presenz_user_profiles_clerk_user_id_idx").on(
      table.clerkUserId
    ),
  })
);

export const presenzOrganizations = pgTable("presenz_organizations", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  clerkOrgId: text("clerk_org_id"),
  stripeCustomerId: text("stripe_customer_id"),

  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  type: orgTypeEnum("type").notNull(),
  domain: text("domain"),

  logoUrl: text("logo_url"),
  brandColor: text("brand_color"),
  customName: text("custom_name"),

  planTier: orgPlanTierEnum("plan_tier").default("campus").notNull(),
  seatLimit: integer("seat_limit").default(0).notNull(),
  seatsUsed: integer("seats_used").default(0).notNull(),
  modulesEnabled: text("modules_enabled").array().default(sql`ARRAY['recruitment', 'development', 'learning']`),

  contractStart: timestamp("contract_start", { withTimezone: true }),
  contractEnd: timestamp("contract_end", { withTimezone: true }),

  allowCustomScenarios: boolean("allow_custom_scenarios").default(false).notNull(),
  allowDataExport: boolean("allow_data_export").default(false).notNull(),
  lmsIntegration: text("lms_integration"),

  isActive: boolean("is_active").default(true).notNull(),
  notes: text("notes"),

  createdAt: timestamp("created_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
});

export const presenzInvitations = pgTable(
  "presenz_invitations",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
    orgId: uuid("org_id").notNull(),
    invitedBy: uuid("invited_by").notNull(),
    email: text("email").notNull(),
    roleInOrg: text("role_in_org").default("member").notNull(),
    token: text("token").notNull().unique(),
    status: invitationStatusEnum("status").default("pending").notNull(),
    acceptedBy: uuid("accepted_by"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  },
  (table) => ({
    emailOrgIdx: index("presenz_invitations_email_org_idx").on(
      table.email,
      table.orgId
    ),
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// SESSION LAYER
// ─────────────────────────────────────────────────────────────────────────────

export const presenzSessions = pgTable(
  "presenz_sessions",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
    clerkUserId: text("clerk_user_id").notNull(),
    userProfileId: uuid("user_profile_id"),
    orgId: uuid("org_id"),

    module: sessionModuleEnum("module").notNull(),
    sessionType: text("session_type").notNull(),
    status: sessionStatusEnum("status").default("active").notNull(),

    startedAt: timestamp("started_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    durationSeconds: integer("duration_seconds"),

    overallScore: numeric("overall_score", { precision: 5, scale: 2 }),
    subscores: jsonb("subscores"),

    metadata: jsonb("metadata"),
    scenarioId: uuid("scenario_id"),

    aiFeedback: jsonb("ai_feedback"),
    aiFeedbackAudioUrl: text("ai_feedback_audio_url"),
    transcriptText: text("transcript_text"),

    // Legacy columns kept for compatibility
    score: numeric("score", { precision: 5, scale: 2 }),
    feedback: jsonb("feedback"),
    transcript: text("transcript"),

    // Wave 3: Session Persistence columns
    conversationHistory: jsonb("conversation_history"),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
    turnCount: integer("turn_count").default(0).notNull(),
    topicOrScenario: text("topic_or_scenario"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => ({
    clerkUserIdIdx: index("presenz_sessions_clerk_user_id_idx").on(
      table.clerkUserId
    ),
    moduleIdx: index("presenz_sessions_module_idx").on(table.module),
  })
);

export const presenzTranscriptTurns = pgTable(
  "presenz_transcript_turns",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
    sessionId: uuid("session_id").notNull(),
    sequenceNum: integer("sequence_num").notNull(),
    speaker: text("speaker").notNull(),
    text: text("text").notNull(),
    words: jsonb("words"),
    audioStoragePath: text("audio_storage_path"),
    audioDurationMs: integer("audio_duration_ms"),
    turnScore: numeric("turn_score", { precision: 5, scale: 2 }),
    turnAnalysis: jsonb("turn_analysis"),
    startedAtMs: integer("started_at_ms"),
    endedAtMs: integer("ended_at_ms"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => ({
    sessionIdIdx: index("presenz_transcript_turns_session_id_idx").on(
      table.sessionId
    ),
  })
);

export const presenzInterviewQuestions = pgTable(
  "presenz_interview_questions",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
    sessionId: uuid("session_id").notNull(),
    questionBankId: uuid("question_bank_id"),
    sequenceNum: integer("sequence_num").notNull(),
    questionText: text("question_text").notNull(),
    questionType: questionTypeEnum("question_type"),
    userAnswerText: text("user_answer_text"),
    userAnswerAudioUrl: text("user_answer_audio_url"),
    answerDurationMs: integer("answer_duration_ms"),
    score: numeric("score", { precision: 5, scale: 2 }),
    starScore: numeric("star_score", { precision: 5, scale: 2 }),
    clarityScore: numeric("clarity_score", { precision: 5, scale: 2 }),
    specificityScore: numeric("specificity_score", { precision: 5, scale: 2 }),
    keywordScore: numeric("keyword_score", { precision: 5, scale: 2 }),
    feedbackText: text("feedback_text"),
    feedbackAudioUrl: text("feedback_audio_url"),
    attempts: integer("attempts").default(1).notNull(),
    bestScore: numeric("best_score", { precision: 5, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => ({
    sessionIdIdx: index("presenz_interview_questions_session_id_idx").on(
      table.sessionId
    ),
  })
);

export const presenzSpeechMetrics = pgTable(
  "presenz_speech_metrics",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
    sessionId: uuid("session_id").notNull().unique(),
    fillerCount: integer("filler_count").default(0).notNull(),
    fillerRatePerMin: numeric("filler_rate_per_min", { precision: 6, scale: 2 }),
    fillerBreakdown: jsonb("filler_breakdown"),
    fillerTimestamps: jsonb("filler_timestamps"),
    totalWords: integer("total_words"),
    totalDurationMs: integer("total_duration_ms"),
    wpmOverall: numeric("wpm_overall", { precision: 6, scale: 2 }),
    wpmSegments: jsonb("wpm_segments"),
    pacingVerdict: pacingVerdictEnum("pacing_verdict"),
    uniqueWordCount: integer("unique_word_count"),
    vocabularyScore: numeric("vocabulary_score", { precision: 5, scale: 2 }),
    pauseCount: integer("pause_count"),
    pauseTimestamps: jsonb("pause_timestamps"),
    clarityScore: numeric("clarity_score", { precision: 5, scale: 2 }),
    avgSentenceLength: numeric("avg_sentence_length", { precision: 6, scale: 2 }),
    sentenceVariety: numeric("sentence_variety", { precision: 5, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => ({
    sessionIdIdx: index("presenz_speech_metrics_session_id_idx").on(
      table.sessionId
    ),
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// SCENARIO LAYER
// ─────────────────────────────────────────────────────────────────────────────

export const presenzScenarios = pgTable("presenz_scenarios", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  orgId: uuid("org_id"),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  subtitle: text("subtitle"),
  description: text("description").notNull(),
  industry: text("industry").notNull(),
  difficulty: difficultyEnum("difficulty").notNull(),
  estimatedMinutes: integer("estimated_minutes").notNull(),
  color: text("color").notNull(),
  situationBriefing: text("situation_briefing").notNull(),
  aiCharacterName: text("ai_character_name").notNull(),
  aiCharacterPersona: text("ai_character_persona").notNull(),
  narratorIntro: text("narrator_intro"),
  decisionTree: jsonb("decision_tree").notNull(),
  scoringRubric: jsonb("scoring_rubric").notNull(),
  narratorAudioUrl: text("narrator_audio_url"),
  isPublished: boolean("is_published").default(false).notNull(),
  isEnterpriseOnly: boolean("is_enterprise_only").default(false).notNull(),
  version: integer("version").default(1).notNull(),
  createdBy: uuid("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
});

export const presenzScenarioOutcomes = pgTable(
  "presenz_scenario_outcomes",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
    sessionId: uuid("session_id").notNull(),
    scenarioId: uuid("scenario_id").notNull(),
    decisionPath: jsonb("decision_path").notNull(),
    outcomeNodeId: text("outcome_node_id"),
    outcomeType: outcomeTypeEnum("outcome_type"),
    outcomeLabel: text("outcome_label"),
    decisionQualityAvg: numeric("decision_quality_avg", { precision: 5, scale: 2 }),
    composureScore: numeric("composure_score", { precision: 5, scale: 2 }),
    responseTimeAvgMs: integer("response_time_avg_ms"),
    totalDecisionPoints: integer("total_decision_points"),
    optimalDecisions: integer("optimal_decisions"),
    debriefText: text("debrief_text"),
    debriefAudioUrl: text("debrief_audio_url"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => ({
    sessionIdIdx: index("presenz_scenario_outcomes_session_id_idx").on(
      table.sessionId
    ),
  })
);

export const presenzScenarioAssignments = pgTable(
  "presenz_scenario_assignments",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
    orgId: uuid("org_id").notNull(),
    assignedBy: uuid("assigned_by").notNull(),
    assignedTo: uuid("assigned_to").notNull(),
    scenarioId: uuid("scenario_id"),
    questionBankId: uuid("question_bank_id"),
    assignmentType: text("assignment_type").notNull(),
    moduleName: text("module_name"),
    dueDate: timestamp("due_date", { withTimezone: true }),
    instructions: text("instructions"),
    status: assignmentStatusEnum("status").default("pending").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    completionSessionId: uuid("completion_session_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// QUESTION BANK
// Note: The `embedding vector(1536)` column requires pgvector extension.
// It's defined via raw SQL in the migration file — Drizzle doesn't have
// native vector type support. Use db.execute(sql`...`) for similarity queries.
// ─────────────────────────────────────────────────────────────────────────────

export const presenzQuestionBank = pgTable("presenz_question_bank", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  orgId: uuid("org_id"),
  module: sessionModuleEnum("module").notNull(),
  category: text("category").notNull(),
  difficulty: difficultyEnum("difficulty"),
  tags: text("tags").array(),
  industries: text("industries").array(),
  experienceLevels: text("experience_levels").array(),
  questionText: text("question_text").notNull(),
  idealAnswerNotes: text("ideal_answer_notes"),
  sampleStrongAnswer: text("sample_strong_answer"),
  sampleWeakAnswer: text("sample_weak_answer"),
  isPublished: boolean("is_published").default(false).notNull(),
  usageCount: integer("usage_count").default(0).notNull(),
  avgScore: numeric("avg_score", { precision: 5, scale: 2 }),
  // embedding: handled via raw SQL migration (pgvector)
  createdAt: timestamp("created_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
});

// ─────────────────────────────────────────────────────────────────────────────
// PROGRESS + REPORTING
// ─────────────────────────────────────────────────────────────────────────────

export const presenzReadinessHistory = pgTable(
  "presenz_readiness_history",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
    clerkUserId: text("clerk_user_id").notNull(),
    module: text("module").notNull(),
    score: numeric("score", { precision: 5, scale: 2 }).notNull(),
    delta: numeric("delta", { precision: 5, scale: 2 }),
    triggerSessionId: uuid("trigger_session_id"),
    recordedAt: timestamp("recorded_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => ({
    clerkUserIdIdx: index("presenz_readiness_history_clerk_user_id_idx").on(
      table.clerkUserId
    ),
  })
);

export const presenzOrgReports = pgTable("presenz_org_reports", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  orgId: uuid("org_id").notNull(),
  reportPeriodStart: timestamp("report_period_start", { withTimezone: true }).notNull(),
  reportPeriodEnd: timestamp("report_period_end", { withTimezone: true }).notNull(),
  totalSessions: integer("total_sessions").default(0).notNull(),
  totalUsersActive: integer("total_users_active").default(0).notNull(),
  avgReadinessScore: numeric("avg_readiness_score", { precision: 5, scale: 2 }),
  avgRecruitmentScore: numeric("avg_recruitment_score", { precision: 5, scale: 2 }),
  avgDevelopmentScore: numeric("avg_development_score", { precision: 5, scale: 2 }),
  avgLearningScore: numeric("avg_learning_score", { precision: 5, scale: 2 }),
  recruitmentSessions: integer("recruitment_sessions").default(0).notNull(),
  developmentSessions: integer("development_sessions").default(0).notNull(),
  learningSessions: integer("learning_sessions").default(0).notNull(),
  topPerformers: jsonb("top_performers"),
  moduleEngagement: jsonb("module_engagement"),
  generatedAt: timestamp("generated_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
});

// ─────────────────────────────────────────────────────────────────────────────
// BILLING
// ─────────────────────────────────────────────────────────────────────────────

export const presenzSubscriptions = pgTable("presenz_subscriptions", {
  id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
  userProfileId: uuid("user_profile_id"),
  orgId: uuid("org_id"),
  stripeSubscriptionId: text("stripe_subscription_id").notNull().unique(),
  stripeCustomerId: text("stripe_customer_id").notNull(),
  stripePriceId: text("stripe_price_id").notNull(),
  planTier: planTierEnum("plan_tier").notNull(),
  status: subscriptionStatusEnum("status").notNull(),
  currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
  trialEnd: timestamp("trial_end", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .default(sql`now()`)
    .notNull(),
});

export const presenzUsage = pgTable(
  "presenz_usage",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
    clerkUserId: text("clerk_user_id").notNull(),
    module: sessionModuleEnum("module").notNull(),
    billingPeriod: text("billing_period").notNull(), // 'YYYY-MM'
    sessionCount: integer("session_count").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => ({
    userModulePeriodIdx: uniqueIndex(
      "presenz_usage_user_module_period_idx"
    ).on(table.clerkUserId, table.module, table.billingPeriod),
  })
);

export const presenzResumeAnalyses = pgTable(
  "presenz_resume_analyses",
  {
    id: uuid("id").default(sql`gen_random_uuid()`).primaryKey(),
    clerkUserId: text("clerk_user_id").notNull(),
    filename: text("filename"),
    atsScore: integer("ats_score").notNull(),
    analysisJson: jsonb("analysis_json").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => ({
    userCreatedIdx: index("presenz_resume_analyses_user_idx").on(
      table.clerkUserId,
      table.createdAt
    ),
  })
);

export const presenzModulePreferences = pgTable(
  "presenz_module_preferences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userProfileId: uuid("user_profile_id").notNull(),
    module: text("module").notNull(),
    intakeSkipped: boolean("intake_skipped").default(false).notNull(),
    intakeCompletedAt: timestamp("intake_completed_at", { withTimezone: true }),
    recruitmentIndustry: text("recruitment_industry"),
    recruitmentTargetRole: text("recruitment_target_role"),
    recruitmentExperience: text("recruitment_experience"),
    recruitmentPracticeAreas: text("recruitment_practice_areas").array(),
    recruitmentChallenge: text("recruitment_challenge"),
    developmentContext: text("development_context"),
    developmentAudience: text("development_audience"),
    developmentWeaknesses: text("development_weaknesses").array(),
    developmentSessionGoal: text("development_session_goal"),
    learningIndustry: text("learning_industry"),
    learningRole: text("learning_role"),
    learningPressureLevel: text("learning_pressure_level"),
    learningScenarioGoals: text("learning_scenario_goals").array(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .default(sql`now()`)
      .notNull(),
  },
  (table) => ({
    userModuleUniqueIdx: uniqueIndex(
      "presenz_module_preferences_user_module_idx"
    ).on(table.userProfileId, table.module),
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// BETTER-AUTH CORE TABLES
// Required by better-auth's drizzleAdapter(db, { provider: "pg" })
// ─────────────────────────────────────────────────────────────────────────────

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expiresAt").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
    ipAddress: text("ipAddress"),
    userAgent: text("userAgent"),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => ({
    userIdIdx: index("session_userId_idx").on(table.userId),
  })
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("accountId").notNull(),
    providerId: text("providerId").notNull(),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("accessToken"),
    refreshToken: text("refreshToken"),
    idToken: text("idToken"),
    accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
    refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({
    userIdIdx: index("account_userId_idx").on(table.userId),
  })
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({
    identifierIdx: index("verification_identifier_idx").on(table.identifier),
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// HELPER FUNCTIONS (replicate existing utils from supabase.ts)
// ─────────────────────────────────────────────────────────────────────────────

export type PlanTier = "free" | "ready" | "pro" | "enterprise";

export const SESSION_LIMITS: Record<PlanTier, number | null> = {
  free: 3,
  ready: 20,
  pro: null,
  enterprise: null,
};

export function getCurrentBillingPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// TYPE EXPORTS (for use across the app, replacing supabase.ts types)
// ─────────────────────────────────────────────────────────────────────────────

export type UserProfileSelect = typeof presenzUserProfiles.$inferSelect;
export type UserProfileInsert = typeof presenzUserProfiles.$inferInsert;
export type OrganizationSelect = typeof presenzOrganizations.$inferSelect;
export type SessionSelect = typeof presenzSessions.$inferSelect;
export type SessionInsert = typeof presenzSessions.$inferInsert;
export type InvitationSelect = typeof presenzInvitations.$inferSelect;
export type ScenarioSelect = typeof presenzScenarios.$inferSelect;
export type QuestionBankSelect = typeof presenzQuestionBank.$inferSelect;
export type SubscriptionSelect = typeof presenzSubscriptions.$inferSelect;
export type ResumeAnalysisSelect = typeof presenzResumeAnalyses.$inferSelect;
