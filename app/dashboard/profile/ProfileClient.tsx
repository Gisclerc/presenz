"use client";

/**
 * Presenz — Profile Page Client Component
 * Handles all form state, API calls, and UI for the custom profile page.
 *
 * WFO, JDV Labs — August 8, 2026
 */

import { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { ResetProfileDataCard } from "@/components/settings/ResetProfileDataCard";
import {
  User,
  Briefcase,
  Target,
  Settings2,
  BarChart3,
  ExternalLink,
  CheckCircle,
  Loader2,
  AlertCircle,
  Calendar,
  Flame,
  TrendingUp,
  Save,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface ExtendedProfile {
  // Personal
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
  job_title?: string | null;
  industry?: string | null;
  years_experience?: string | null;
  location?: string | null;
  // Coaching goals
  coaching_goal?: string | null;
  target_role?: string | null;
  coaching_timeline?: string | null;
  biggest_challenge?: string | null;
  // Module preferences
  preferred_modules?: string[] | null;
  preferred_duration?: string | null;
  preferred_time?: string | null;
  // Meta
  created_at?: string | null;
}

interface ProgressSummary {
  totalSessions: number;
  avgScore: number | null;
  currentStreak: number;
  memberSince: string | null;
}

interface FormState {
  // Personal Info
  first_name: string;
  last_name: string;
  display_name: string;
  job_title: string;
  industry: string;
  years_experience: string;
  location: string;
  // Coaching Goals
  coaching_goal: string;
  target_role: string;
  coaching_timeline: string;
  biggest_challenge: string;
  // Module Preferences
  preferred_modules: string[];
  preferred_duration: string;
  preferred_time: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const YEARS_EXP_OPTIONS = [
  { value: "0-1", label: "0–1 years" },
  { value: "1-3", label: "1–3 years" },
  { value: "3-5", label: "3–5 years" },
  { value: "5-10", label: "5–10 years" },
  { value: "10+", label: "10+ years" },
];

const COACHING_GOAL_OPTIONS = [
  { value: "land_a_job", label: "Land a Job" },
  { value: "get_promoted", label: "Get Promoted" },
  { value: "improve_public_speaking", label: "Improve Public Speaking" },
  { value: "build_confidence", label: "Build Confidence" },
  { value: "prepare_for_interviews", label: "Prepare for Interviews" },
  { value: "other", label: "Other" },
];

const TIMELINE_OPTIONS = [
  { value: "asap", label: "ASAP" },
  { value: "1_3_months", label: "1–3 months" },
  { value: "3_6_months", label: "3–6 months" },
  { value: "6_12_months", label: "6–12 months" },
  { value: "just_exploring", label: "Just exploring" },
];

const MODULE_OPTIONS = [
  { value: "development", label: "Development" },
  { value: "learning", label: "Learning" },
  { value: "recruitment", label: "Recruitment" },
];

const DURATION_OPTIONS = [
  { value: "5", label: "5 minutes" },
  { value: "10", label: "10 minutes" },
  { value: "15", label: "15 minutes" },
  { value: "30", label: "30 minutes" },
];

const TIME_OPTIONS = [
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Afternoon" },
  { value: "evening", label: "Evening" },
  { value: "weekends", label: "Weekends" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function formatMemberSince(dateStr: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function hydrateFormFromProfile(
  p: ExtendedProfile,
  fallbackFirst: string,
  fallbackLast: string
): FormState {
  const fullNameParts =
    typeof p.full_name === "string" && p.full_name.trim()
      ? p.full_name.trim().split(/\s+/)
      : [];

  const firstName =
    p.first_name !== undefined && p.first_name !== null
      ? p.first_name
      : fullNameParts[0] || fallbackFirst;

  const lastName =
    p.last_name !== undefined && p.last_name !== null
      ? p.last_name
      : fullNameParts.length > 0
      ? fullNameParts.slice(1).join(" ")
      : fallbackLast;

  return {
    first_name: firstName,
    last_name: lastName,
    display_name: p.display_name ?? "",
    job_title: p.job_title ?? "",
    industry: p.industry ?? "",
    years_experience: p.years_experience ?? "",
    location: p.location ?? "",
    coaching_goal: p.coaching_goal ?? "",
    target_role: p.target_role ?? "",
    coaching_timeline: p.coaching_timeline ?? "",
    biggest_challenge: p.biggest_challenge ?? "",
    preferred_modules: Array.isArray(p.preferred_modules) ? p.preferred_modules : [],
    preferred_duration: p.preferred_duration ?? "",
    preferred_time: p.preferred_time ?? "",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Section Header
// ─────────────────────────────────────────────────────────────────────────────

function SectionHeader({
  icon: Icon,
  title,
  color = "#1A6EFF",
}: {
  icon: React.ElementType;
  title: string;
  color?: string;
}) {
  return (
    <div className="flex items-center gap-3 mb-6">
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{ backgroundColor: `${color}18` }}
      >
        <Icon size={16} style={{ color }} />
      </div>
      <h2 className="text-clean font-black text-sm uppercase tracking-widest">{title}</h2>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Form Controls
// ─────────────────────────────────────────────────────────────────────────────

function InputField({
  label,
  value,
  onChange,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-edge/70 text-xs font-semibold uppercase tracking-wider">
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full min-h-[44px] bg-obsidian/60 border border-edge/15 rounded-lg px-3 py-2.5 text-clean text-sm placeholder:text-edge/30 focus:outline-none focus:border-signal/50 focus:ring-1 focus:ring-signal/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-edge/70 text-xs font-semibold uppercase tracking-wider">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-full min-h-[44px] bg-obsidian/60 border border-edge/15 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-signal/50 focus:ring-1 focus:ring-signal/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed appearance-none cursor-pointer"
        style={{ color: value ? "#F5F5F0" : "#C8C8C840" }}
      >
        {placeholder && (
          <option value="" style={{ color: "#C8C8C880", background: "#121827" }}>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} style={{ color: "#F5F5F0", background: "#121827" }}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function TextareaField({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label className="text-edge/70 text-xs font-semibold uppercase tracking-wider">
          {label}
        </label>
        {maxLength && (
          <span className={`text-xs ${value.length > maxLength * 0.9 ? "text-alert" : "text-edge/40"}`}>
            {value.length}/{maxLength}
          </span>
        )}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        rows={3}
        className="w-full bg-obsidian/60 border border-edge/15 rounded-lg px-3 py-2.5 text-clean text-sm placeholder:text-edge/30 focus:outline-none focus:border-signal/50 focus:ring-1 focus:ring-signal/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed resize-none"
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Client Component
// ─────────────────────────────────────────────────────────────────────────────

export default function ProfileClient({
  authData,
}: {
  authData?: {
    userId: string;
    name: string;
    email: string;
    imageUrl: string;
    createdAt: number | null;
  };
}) {
  const router = useRouter();
  const safeName = authData?.name ?? "";
  const nameParts = safeName.trim() ? safeName.trim().split(/\s+/) : [];
  const defaultFirstName = nameParts[0] || "";
  const defaultLastName = nameParts.slice(1).join(" ") || "";

  const [form, setForm] = useState<FormState>({
    first_name: defaultFirstName,
    last_name: defaultLastName,
    display_name: "",
    job_title: "",
    industry: "",
    years_experience: "",
    location: "",
    coaching_goal: "",
    target_role: "",
    coaching_timeline: "",
    biggest_challenge: "",
    preferred_modules: [],
    preferred_duration: "",
    preferred_time: "",
  });

  const [progress, setProgress] = useState<ProgressSummary>({
    totalSessions: 0,
    avgScore: null,
    currentStreak: 0,
    memberSince: null,
  });

  const [loading, setLoading] = useState(Boolean(authData));
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Load existing profile ──────────────────────────────────────────────────

  const loadProfile = useCallback(async () => {
    if (!authData) {
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/user/profile-extended");
      if (!res.ok) {
        if (res.status === 503) {
          setLoading(false);
          return;
        }
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();

      const p: ExtendedProfile = data.profile ?? {};
      const prog: ProgressSummary = data.progress ?? {
        totalSessions: 0,
        avgScore: null,
        currentStreak: 0,
        memberSince: null,
      };

      setForm(hydrateFormFromProfile(p, defaultFirstName, defaultLastName));

      setProgress({
        totalSessions: prog.totalSessions ?? 0,
        avgScore: prog.avgScore ?? null,
        currentStreak: prog.currentStreak ?? 0,
        memberSince: prog.memberSince ?? p.created_at ?? null,
      });
    } catch (err) {
      console.error("[ProfileClient] load error:", err);
    } finally {
      setLoading(false);
    }
  }, [authData, defaultFirstName, defaultLastName]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  if (!authData) return null;

  // ── Save profile ───────────────────────────────────────────────────────────

  const handleSave = async () => {
    setSaving(true);
    setSaveStatus("idle");
    setErrorMsg("");

    try {
      const res = await fetch("/api/user/profile-extended", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }

      if (data.profile && typeof data.profile === "object") {
        setForm(
          hydrateFormFromProfile(
            data.profile as ExtendedProfile,
            defaultFirstName,
            defaultLastName
          )
        );
      }

      setSaveStatus("success");
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
      statusTimerRef.current = setTimeout(() => setSaveStatus("idle"), 3500);

      // Refresh Better-Auth session & server components without blocking button state
      void authClient.getSession().catch(() => {});
      router.refresh();
    } catch (err) {
      setSaveStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  // ── Module checkbox toggle ─────────────────────────────────────────────────

  const toggleModule = (mod: string) => {
    setForm((f) => ({
      ...f,
      preferred_modules: f.preferred_modules.includes(mod)
        ? f.preferred_modules.filter((m) => m !== mod)
        : [...f.preferred_modules, mod],
    }));
  };

  const setField = (key: keyof FormState) => (val: string) =>
    setForm((f) => ({ ...f, [key]: val }));

  const liveFullName =
    [form.first_name, form.last_name].filter(Boolean).join(" ").trim() ||
    [defaultFirstName, defaultLastName].filter(Boolean).join(" ").trim() ||
    "Your Name";

  // ─────────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 mb-10">
        <div>
          <h1 className="text-3xl font-black text-clean mb-2">Your Profile</h1>
          <p className="text-edge text-sm">
            Tell us who you are and where you want to go. We use this to personalize your coaching.
          </p>
        </div>

        {/* Account Settings link */}
        <Link
          href="/dashboard/settings"
          className="flex-shrink-0 inline-flex items-center justify-center gap-2 min-h-[44px] text-xs font-semibold text-edge hover:text-clean border border-edge/20 hover:border-edge/40 px-4 py-2 rounded-full transition-all self-start"
        >
          <Settings2 size={13} />
          Account Settings
          <ExternalLink size={11} />
        </Link>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 size={24} className="text-signal animate-spin" />
        </div>
      ) : (
        <div className="space-y-8">
          {/* ── Progress Summary (Read-Only) ─────────────────────────────────── */}
          <div className="p-6 rounded-2xl bg-chamber/60 border border-signal/15 relative overflow-hidden">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  "radial-gradient(ellipse at 50% 0%, rgba(26,110,255,0.08) 0%, transparent 70%)",
              }}
            />
            <SectionHeader icon={BarChart3} title="Progress Summary" color="#1A6EFF" />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {/* Total Sessions */}
              <div className="p-4 rounded-xl bg-obsidian/50 border border-edge/10">
                <div className="flex items-center gap-2 mb-2">
                  <BarChart3 size={14} className="text-signal" />
                  <span className="text-edge/60 text-xs font-semibold uppercase tracking-wider">
                    Sessions
                  </span>
                </div>
                <div className="text-2xl font-black text-clean">{progress.totalSessions}</div>
                <div className="text-edge/40 text-xs mt-0.5">completed</div>
              </div>

              {/* Avg Score */}
              <div className="p-4 rounded-xl bg-obsidian/50 border border-edge/10">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp size={14} className="text-cleared" />
                  <span className="text-edge/60 text-xs font-semibold uppercase tracking-wider">
                    Avg Score
                  </span>
                </div>
                <div className="text-2xl font-black text-clean">
                  {progress.avgScore !== null ? `${progress.avgScore}` : "—"}
                </div>
                <div className="text-edge/40 text-xs mt-0.5">out of 100</div>
              </div>

              {/* Streak */}
              <div className="p-4 rounded-xl bg-obsidian/50 border border-edge/10">
                <div className="flex items-center gap-2 mb-2">
                  <Flame size={14} className="text-alert" />
                  <span className="text-edge/60 text-xs font-semibold uppercase tracking-wider">
                    Streak
                  </span>
                </div>
                <div className="text-2xl font-black text-clean">{progress.currentStreak}</div>
                <div className="text-edge/40 text-xs mt-0.5">
                  day{progress.currentStreak !== 1 ? "s" : ""}
                </div>
              </div>

              {/* Member Since */}
              <div className="p-4 rounded-xl bg-obsidian/50 border border-edge/10">
                <div className="flex items-center gap-2 mb-2">
                  <Calendar size={14} className="text-edge/60" />
                  <span className="text-edge/60 text-xs font-semibold uppercase tracking-wider">
                    Member
                  </span>
                </div>
                <div className="text-sm font-bold text-clean leading-tight mt-1">
                  {formatMemberSince(progress.memberSince)}
                </div>
              </div>
            </div>
          </div>

          {/* ── Personal Info ─────────────────────────────────────────────────── */}
          <div className="p-6 rounded-2xl bg-chamber/60 border border-edge/10">
            <SectionHeader icon={User} title="Personal Info" color="#1A6EFF" />

            {/* Avatar + Email summary */}
            <div className="flex items-center gap-4 mb-6 p-4 rounded-xl bg-obsidian/40 border border-edge/10">
              {authData.imageUrl ? (
                <Image
                  src={authData.imageUrl}
                  alt="Profile photo"
                  width={56}
                  height={56}
                  className="rounded-full flex-shrink-0 ring-2 ring-signal/20"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-signal/15 flex items-center justify-center flex-shrink-0">
                  <User size={22} className="text-signal" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-clean font-bold text-sm truncate">{liveFullName}</p>
                <p className="text-edge/60 text-xs mt-0.5 break-all">{authData.email}</p>
                <p className="text-edge/40 text-xs mt-1">
                  Account name, password &amp; security managed via{" "}
                  <Link
                    href="/dashboard/settings"
                    className="text-signal/70 hover:text-signal underline transition-colors"
                  >
                    Account Settings
                  </Link>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InputField
                label="First Name"
                value={form.first_name}
                onChange={setField("first_name")}
                placeholder="Jane"
              />
              <InputField
                label="Last Name"
                value={form.last_name}
                onChange={setField("last_name")}
                placeholder="Smith"
              />
              <InputField
                label="Display Name / Preferred Name"
                value={form.display_name}
                onChange={setField("display_name")}
                placeholder="Jay"
              />
              <InputField
                label="Job Title / Current Role"
                value={form.job_title}
                onChange={setField("job_title")}
                placeholder="Senior Marketing Manager"
              />
              <InputField
                label="Industry / Field"
                value={form.industry}
                onChange={setField("industry")}
                placeholder="Technology, Finance, Healthcare..."
              />
              <SelectField
                label="Years of Experience"
                value={form.years_experience}
                onChange={setField("years_experience")}
                options={YEARS_EXP_OPTIONS}
                placeholder="Select range"
              />
              <div className="sm:col-span-2">
                <InputField
                  label="Location (City, State / Country)"
                  value={form.location}
                  onChange={setField("location")}
                  placeholder="New York, NY"
                />
              </div>
            </div>
          </div>

          {/* ── Coaching Goals ────────────────────────────────────────────────── */}
          <div className="p-6 rounded-2xl bg-chamber/60 border border-edge/10">
            <SectionHeader icon={Target} title="Coaching Goals" color="#22C55E" />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SelectField
                label="Primary Goal"
                value={form.coaching_goal}
                onChange={setField("coaching_goal")}
                options={COACHING_GOAL_OPTIONS}
                placeholder="Select your main goal"
              />
              <SelectField
                label="Timeline"
                value={form.coaching_timeline}
                onChange={setField("coaching_timeline")}
                options={TIMELINE_OPTIONS}
                placeholder="Select timeframe"
              />
              <div className="sm:col-span-2">
                <InputField
                  label="Target Role — Where Do You Want to Be?"
                  value={form.target_role}
                  onChange={setField("target_role")}
                  placeholder="VP of Engineering at a Series B startup"
                />
              </div>
              <div className="sm:col-span-2">
                <TextareaField
                  label="Biggest Challenge Right Now"
                  value={form.biggest_challenge}
                  onChange={setField("biggest_challenge")}
                  placeholder="What's holding you back? Be specific — we'll use this to tailor your sessions."
                  maxLength={200}
                />
              </div>
            </div>
          </div>

          {/* ── Module Preferences ───────────────────────────────────────────── */}
          <div className="p-6 rounded-2xl bg-chamber/60 border border-edge/10">
            <SectionHeader icon={Briefcase} title="Module Preferences" color="#C8C8C8" />

            <div className="space-y-5">
              {/* Module checkboxes */}
              <div>
                <label className="text-edge/70 text-xs font-semibold uppercase tracking-wider block mb-3">
                  Modules You Use Most
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  {MODULE_OPTIONS.map((mod) => {
                    const checked = form.preferred_modules.includes(mod.value);
                    const color =
                      mod.value === "development"
                        ? "#C8C8C8"
                        : mod.value === "recruitment"
                        ? "#1A6EFF"
                        : "#22C55E";
                    return (
                      <button
                        key={mod.value}
                        type="button"
                        onClick={() => toggleModule(mod.value)}
                        className="flex items-center gap-2.5 min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-semibold transition-all text-left"
                        style={{
                          borderColor: checked ? `${color}60` : "#C8C8C815",
                          backgroundColor: checked ? `${color}12` : "transparent",
                          color: checked ? color : "#C8C8C870",
                        }}
                      >
                        <div
                          className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0 border transition-all"
                          style={{
                            borderColor: checked ? color : "#C8C8C830",
                            backgroundColor: checked ? color : "transparent",
                          }}
                        >
                          {checked && <CheckCircle size={10} className="text-obsidian" />}
                        </div>
                        {mod.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SelectField
                  label="Preferred Session Duration"
                  value={form.preferred_duration}
                  onChange={setField("preferred_duration")}
                  options={DURATION_OPTIONS}
                  placeholder="Select duration"
                />
                <SelectField
                  label="Best Practice Time"
                  value={form.preferred_time}
                  onChange={setField("preferred_time")}
                  options={TIME_OPTIONS}
                  placeholder="When do you practice?"
                />
              </div>
            </div>
          </div>

          {/* ── Save Button ───────────────────────────────────────────────────── */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-3 min-h-[24px]">
              {saveStatus === "success" && (
                <div
                  role="status"
                  className="flex items-center gap-2 text-cleared text-sm font-semibold"
                >
                  <CheckCircle size={15} />
                  Profile saved!
                </div>
              )}
              {saveStatus === "error" && (
                <div role="alert" className="flex items-center gap-2 text-flag text-sm">
                  <AlertCircle size={15} />
                  {errorMsg || "Save failed. Try again."}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex-shrink-0 inline-flex items-center justify-center gap-2.5 min-h-[44px] bg-signal hover:bg-depth disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold px-7 py-3 rounded-full transition-all text-sm"
            >
              {saving ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Save size={15} />
                  Save Profile
                </>
              )}
            </button>
          </div>

          {/* ── Reset Profile Data ────────────────────────────────────────────── */}
          <div className="pt-4">
            <ResetProfileDataCard />
          </div>
        </div>
      )}
    </div>
  );
}
