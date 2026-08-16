CREATE TYPE "public"."account_type" AS ENUM('individual', 'enterprise_employee', 'enterprise_admin');--> statement-breakpoint
CREATE TYPE "public"."assignment_status" AS ENUM('pending', 'started', 'completed', 'overdue');--> statement-breakpoint
CREATE TYPE "public"."difficulty_level" AS ENUM('beginner', 'intermediate', 'advanced', 'expert');--> statement-breakpoint
CREATE TYPE "public"."invitation_status" AS ENUM('pending', 'accepted', 'expired', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."org_plan_tier_enum" AS ENUM('campus', 'campus_pro', 'enterprise');--> statement-breakpoint
CREATE TYPE "public"."org_type" AS ENUM('university', 'high_school', 'corporate', 'bootcamp');--> statement-breakpoint
CREATE TYPE "public"."outcome_type" AS ENUM('success', 'partial', 'failure', 'escalation');--> statement-breakpoint
CREATE TYPE "public"."pacing_verdict" AS ENUM('too_slow', 'ideal', 'too_fast');--> statement-breakpoint
CREATE TYPE "public"."plan_tier_enum" AS ENUM('free', 'ready', 'pro', 'enterprise');--> statement-breakpoint
CREATE TYPE "public"."question_type" AS ENUM('behavioral', 'technical', 'situational', 'company_specific');--> statement-breakpoint
CREATE TYPE "public"."session_module" AS ENUM('landit', 'orate', 'c3st');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('active', 'completed', 'abandoned', 'error');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('active', 'past_due', 'canceled', 'trialing', 'incomplete');--> statement-breakpoint
CREATE TABLE "presenz_interview_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"question_bank_id" uuid,
	"sequence_num" integer NOT NULL,
	"question_text" text NOT NULL,
	"question_type" "question_type",
	"user_answer_text" text,
	"user_answer_audio_url" text,
	"answer_duration_ms" integer,
	"score" numeric(5, 2),
	"star_score" numeric(5, 2),
	"clarity_score" numeric(5, 2),
	"specificity_score" numeric(5, 2),
	"keyword_score" numeric(5, 2),
	"feedback_text" text,
	"feedback_audio_url" text,
	"attempts" integer DEFAULT 1 NOT NULL,
	"best_score" numeric(5, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presenz_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"invited_by" uuid NOT NULL,
	"email" text NOT NULL,
	"role_in_org" text DEFAULT 'member' NOT NULL,
	"token" text NOT NULL,
	"status" "invitation_status" DEFAULT 'pending' NOT NULL,
	"accepted_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	CONSTRAINT "presenz_invitations_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "presenz_org_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"report_period_start" timestamp with time zone NOT NULL,
	"report_period_end" timestamp with time zone NOT NULL,
	"total_sessions" integer DEFAULT 0 NOT NULL,
	"total_users_active" integer DEFAULT 0 NOT NULL,
	"avg_readiness_score" numeric(5, 2),
	"avg_landit_score" numeric(5, 2),
	"avg_orate_score" numeric(5, 2),
	"avg_c3st_score" numeric(5, 2),
	"landit_sessions" integer DEFAULT 0 NOT NULL,
	"orate_sessions" integer DEFAULT 0 NOT NULL,
	"c3st_sessions" integer DEFAULT 0 NOT NULL,
	"top_performers" jsonb,
	"module_engagement" jsonb,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presenz_organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_org_id" text,
	"stripe_customer_id" text,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"type" "org_type" NOT NULL,
	"domain" text,
	"logo_url" text,
	"brand_color" text,
	"custom_name" text,
	"plan_tier" "org_plan_tier_enum" DEFAULT 'campus' NOT NULL,
	"seat_limit" integer DEFAULT 0 NOT NULL,
	"seats_used" integer DEFAULT 0 NOT NULL,
	"modules_enabled" text[] DEFAULT ARRAY['landit', 'orate', 'c3st'],
	"contract_start" timestamp with time zone,
	"contract_end" timestamp with time zone,
	"allow_custom_scenarios" boolean DEFAULT false NOT NULL,
	"allow_data_export" boolean DEFAULT false NOT NULL,
	"lms_integration" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presenz_organizations_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "presenz_question_bank" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid,
	"module" "session_module" NOT NULL,
	"category" text NOT NULL,
	"difficulty" "difficulty_level",
	"tags" text[],
	"industries" text[],
	"experience_levels" text[],
	"question_text" text NOT NULL,
	"ideal_answer_notes" text,
	"sample_strong_answer" text,
	"sample_weak_answer" text,
	"is_published" boolean DEFAULT false NOT NULL,
	"usage_count" integer DEFAULT 0 NOT NULL,
	"avg_score" numeric(5, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presenz_readiness_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"module" text NOT NULL,
	"score" numeric(5, 2) NOT NULL,
	"delta" numeric(5, 2),
	"trigger_session_id" uuid,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presenz_scenario_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"assigned_by" uuid NOT NULL,
	"assigned_to" uuid NOT NULL,
	"scenario_id" uuid,
	"question_bank_id" uuid,
	"assignment_type" text NOT NULL,
	"module_name" text,
	"due_date" timestamp with time zone,
	"instructions" text,
	"status" "assignment_status" DEFAULT 'pending' NOT NULL,
	"completed_at" timestamp with time zone,
	"completion_session_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presenz_scenario_outcomes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"scenario_id" uuid NOT NULL,
	"decision_path" jsonb NOT NULL,
	"outcome_node_id" text,
	"outcome_type" "outcome_type",
	"outcome_label" text,
	"decision_quality_avg" numeric(5, 2),
	"composure_score" numeric(5, 2),
	"response_time_avg_ms" integer,
	"total_decision_points" integer,
	"optimal_decisions" integer,
	"debrief_text" text,
	"debrief_audio_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presenz_scenarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"subtitle" text,
	"description" text NOT NULL,
	"industry" text NOT NULL,
	"difficulty" "difficulty_level" NOT NULL,
	"estimated_minutes" integer NOT NULL,
	"color" text NOT NULL,
	"situation_briefing" text NOT NULL,
	"ai_character_name" text NOT NULL,
	"ai_character_persona" text NOT NULL,
	"narrator_intro" text,
	"decision_tree" jsonb NOT NULL,
	"scoring_rubric" jsonb NOT NULL,
	"narrator_audio_url" text,
	"is_published" boolean DEFAULT false NOT NULL,
	"is_enterprise_only" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presenz_scenarios_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "presenz_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"user_profile_id" uuid,
	"org_id" uuid,
	"module" "session_module" NOT NULL,
	"session_type" text NOT NULL,
	"status" "session_status" DEFAULT 'active' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"duration_seconds" integer,
	"overall_score" numeric(5, 2),
	"subscores" jsonb,
	"metadata" jsonb,
	"scenario_id" uuid,
	"ai_feedback" jsonb,
	"ai_feedback_audio_url" text,
	"transcript_text" text,
	"score" numeric(5, 2),
	"feedback" jsonb,
	"transcript" text,
	"conversation_history" jsonb,
	"last_activity_at" timestamp with time zone,
	"turn_count" integer DEFAULT 0 NOT NULL,
	"topic_or_scenario" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presenz_speech_metrics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"filler_count" integer DEFAULT 0 NOT NULL,
	"filler_rate_per_min" numeric(6, 2),
	"filler_breakdown" jsonb,
	"filler_timestamps" jsonb,
	"total_words" integer,
	"total_duration_ms" integer,
	"wpm_overall" numeric(6, 2),
	"wpm_segments" jsonb,
	"pacing_verdict" "pacing_verdict",
	"unique_word_count" integer,
	"vocabulary_score" numeric(5, 2),
	"pause_count" integer,
	"pause_timestamps" jsonb,
	"clarity_score" numeric(5, 2),
	"avg_sentence_length" numeric(6, 2),
	"sentence_variety" numeric(5, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presenz_speech_metrics_session_id_unique" UNIQUE("session_id")
);
--> statement-breakpoint
CREATE TABLE "presenz_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_profile_id" uuid,
	"org_id" uuid,
	"stripe_subscription_id" text NOT NULL,
	"stripe_customer_id" text NOT NULL,
	"stripe_price_id" text NOT NULL,
	"plan_tier" "plan_tier_enum" NOT NULL,
	"status" "subscription_status" NOT NULL,
	"current_period_start" timestamp with time zone,
	"current_period_end" timestamp with time zone,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"trial_end" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presenz_subscriptions_stripe_subscription_id_unique" UNIQUE("stripe_subscription_id")
);
--> statement-breakpoint
CREATE TABLE "presenz_transcript_turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"sequence_num" integer NOT NULL,
	"speaker" text NOT NULL,
	"text" text NOT NULL,
	"words" jsonb,
	"audio_storage_path" text,
	"audio_duration_ms" integer,
	"turn_score" numeric(5, 2),
	"turn_analysis" jsonb,
	"started_at_ms" integer,
	"ended_at_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presenz_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"module" "session_module" NOT NULL,
	"billing_period" text NOT NULL,
	"session_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presenz_user_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"stripe_customer_id" text,
	"email" text,
	"full_name" text,
	"avatar_url" text,
	"account_type" "account_type" DEFAULT 'individual' NOT NULL,
	"org_id" uuid,
	"role" text,
	"primary_goal" text,
	"active_modules" text[] DEFAULT ARRAY['landit', 'orate', 'c3st'],
	"onboarding_complete" boolean DEFAULT false NOT NULL,
	"plan_tier" "plan_tier_enum" DEFAULT 'free' NOT NULL,
	"readiness_score" numeric(5, 2) DEFAULT '0' NOT NULL,
	"landit_score" numeric(5, 2) DEFAULT '0' NOT NULL,
	"orate_score" numeric(5, 2) DEFAULT '0' NOT NULL,
	"c3st_score" numeric(5, 2) DEFAULT '0' NOT NULL,
	"edu_verified" boolean DEFAULT false NOT NULL,
	"invited_by" uuid,
	"last_active_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presenz_user_profiles_clerk_user_id_unique" UNIQUE("clerk_user_id")
);
--> statement-breakpoint
CREATE INDEX "presenz_interview_questions_session_id_idx" ON "presenz_interview_questions" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "presenz_invitations_email_org_idx" ON "presenz_invitations" USING btree ("email","org_id");--> statement-breakpoint
CREATE INDEX "presenz_readiness_history_clerk_user_id_idx" ON "presenz_readiness_history" USING btree ("clerk_user_id");--> statement-breakpoint
CREATE INDEX "presenz_scenario_outcomes_session_id_idx" ON "presenz_scenario_outcomes" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "presenz_sessions_clerk_user_id_idx" ON "presenz_sessions" USING btree ("clerk_user_id");--> statement-breakpoint
CREATE INDEX "presenz_sessions_module_idx" ON "presenz_sessions" USING btree ("module");--> statement-breakpoint
CREATE INDEX "presenz_speech_metrics_session_id_idx" ON "presenz_speech_metrics" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "presenz_transcript_turns_session_id_idx" ON "presenz_transcript_turns" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "presenz_usage_user_module_period_idx" ON "presenz_usage" USING btree ("clerk_user_id","module","billing_period");--> statement-breakpoint
CREATE INDEX "presenz_user_profiles_clerk_user_id_idx" ON "presenz_user_profiles" USING btree ("clerk_user_id");