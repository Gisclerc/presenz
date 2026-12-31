"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { ArrowRight, CheckCircle, Building2, User } from "lucide-react";
import Image from "next/image";
import {
  isModuleId,
  persistClientFocusModule,
  type ModuleId,
} from "@/lib/module-focus";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type FlowType = "account_select" | "individual" | "enterprise_invited";

type InviteStatus = "idle" | "validating" | "valid" | "invalid" | "expired";

// ─────────────────────────────────────────────────────────────────────────────
// Individual flow steps
// ─────────────────────────────────────────────────────────────────────────────

const STUDENT_GOAL_OPTION = {
  value: "academic_entrance",
  label: "Academic Entrance Interview",
  description: "Ace college, graduate, medical, law, or MBA admissions interviews.",
  icon: "/icons/onboarding-student.png",
};

const individualSteps = [
  {
    id: "identity",
    label: "Step 1 of 3",
    question: "Tell us about yourself.",
    subtitle: "We'll personalize your readiness path.",
  },
  {
    id: "goal",
    label: "Step 2 of 3",
    question: "What's your primary goal?",
    subtitle: "Pick the one that matters most right now.",
    options: [
      {
        value: "get_hired",
        label: "Get Hired",
        description: "Land interviews, ace them, negotiate offers.",
        icon: "/icons/goal-get-hired.png",
      },
      {
        value: "improve_speaking",
        label: "Improve My Speaking",
        description: "Eliminate fillers, own the room, speak with power.",
        icon: "/icons/goal-improve-speaking.png",
      },
      {
        value: "perform_under_pressure",
        label: "Perform Under Pressure",
        description: "Stay sharp when the stakes are high.",
        icon: "/icons/goal-perform-pressure.png",
      },
      {
        value: "all_three",
        label: "All Three",
        description: "Full readiness — career, voice, and pressure.",
        icon: "/icons/goal-all-three.png",
      },
    ],
  },
  {
    id: "modules",
    label: "Step 3 of 3",
    question: "Activate your modules.",
    subtitle: "All three are included. You can change this anytime.",
    modules: [
      {
        id: "recruitment",
        name: "Recruitment",
        tagline: "Career Readiness",
        description: "Resume analysis, cover letters, mock interviews, salary negotiation.",
        color: "#1A6EFF",
      },
      {
        id: "development",
        name: "Development",
        tagline: "Verbal Confidence",
        description: "Filler word detection, pacing analysis, presence coaching.",
        color: "#C8C8C8",
      },
      {
        id: "learning",
        name: "Learning",
        tagline: "Performance Simulation",
        description: "High-pressure scenarios, crisis simulations, decision audits.",
        color: "#22C55E",
      },
    ],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export default function OnboardingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: sessionData, isPending: isLoading } = useSession();
  const user = sessionData?.user ?? null;
  const isLoaded = !isLoading;

  const [flow, setFlow] = useState<FlowType>("account_select");
  const [currentStep, setCurrentStep] = useState(0);
  const [saving, setSaving] = useState(false);

  // Redirect guests — onboarding requires an account
  useEffect(() => {
    if (isLoaded && !user) {
      router.replace("/sign-in");
    }
  }, [isLoaded, user, router]);

  // Individual flow state — seed full_name from Clerk firstName on first render
  const [answers, setAnswers] = useState({
    full_name: "",
    role: "",
    primary_goal: "",
    active_modules: ["recruitment", "development", "learning"] as string[],
  });

  // Pre-populate name from Better-Auth session then DB profile
  useEffect(() => {
    if (!isLoaded || !user) return;
    // Better-Auth user only has .name (no firstName/lastName split)
    const authName = user.name || "";
    if (authName) {
      setAnswers((prev) =>
        prev.full_name ? prev : { ...prev, full_name: authName }
      );
      return;
    }
    // Fallback: pull from DB profile
    fetch("/api/user/profile")
      .then((r) => r.json())
      .then((data) => {
        const profileName = data?.full_name || "";
        if (profileName) {
          setAnswers((prev) =>
            prev.full_name ? prev : { ...prev, full_name: profileName }
          );
        }
      })
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, user?.id]);
  const [selectedGoal, setSelectedGoal] = useState<string | null>(null);
  const [startingModule, setStartingModule] = useState<ModuleId | null>(null);

  // Enterprise invite flow state
  const [inviteToken, setInviteToken] = useState("");
  const [inviteStatus, setInviteStatus] = useState<InviteStatus>("idle");
  const [inviteData, setInviteData] = useState<{
    orgName: string;
    role: string;
  } | null>(null);
  const [enterpriseName, setEnterpriseName] = useState("");

  // Auto-detect invite token from URL
  useEffect(() => {
    const token = searchParams.get("invite") || searchParams.get("token");
    if (token) {
      setInviteToken(token);
      setFlow("enterprise_invited");
      validateInviteToken(token);
    }
  }, [searchParams]);

  // ─── Invite validation ───────────────────────────────────────────────────

  const validateInviteToken = async (token: string) => {
    if (!token.trim()) return;
    setInviteStatus("validating");
    try {
      const response = await fetch("/api/enterprise/invitations/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (response.ok) {
        const data = await response.json();
        setInviteStatus("valid");
        setInviteData({ orgName: data.org_name, role: data.role });
      } else if (response.status === 410) {
        setInviteStatus("expired");
      } else {
        setInviteStatus("invalid");
      }
    } catch {
      setInviteStatus("invalid");
    }
  };

  // ─── Module toggle ────────────────────────────────────────────────────────

  const handleModuleToggle = (moduleId: string) => {
    const current = answers.active_modules;
    const updated = current.includes(moduleId)
      ? current.filter((m) => m !== moduleId)
      : [...current, moduleId];
    const nextModules = updated.length > 0 ? updated : current;
    setAnswers((prev) => ({ ...prev, active_modules: nextModules }));
    if (
      nextModules.length <= 1 ||
      (startingModule && !nextModules.includes(startingModule))
    ) {
      setStartingModule(null);
    }
  };

  // ─── Can proceed ──────────────────────────────────────────────────────────

  const canProceed = () => {
    if (flow === "account_select") return false; // handled by button clicks

    if (flow === "enterprise_invited") {
      if (inviteStatus !== "valid") return false;
      return enterpriseName.trim().length > 0;
    }

    // Individual flow
    if (currentStep === 0) {
      return answers.full_name.trim().length > 0 && answers.role.length > 0;
    }
    if (currentStep === 1) return !!selectedGoal;
    if (currentStep === 2) return answers.active_modules.length > 0;
    return false;
  };

  // ─── Save individual ─────────────────────────────────────────────────────

  const saveIndividualOnboarding = async (overrides?: {
    primary_goal?: string;
    active_modules?: string[];
    redirectTo?: string;
  }) => {
    setSaving(true);
    const targetUrl = overrides?.redirectTo || "/dashboard";
    const finalGoal =
      overrides?.primary_goal || selectedGoal || answers.primary_goal;
    const finalModules = overrides?.active_modules || answers.active_modules;
    try {
      const profileData = {
        full_name: answers.full_name,
        role: answers.role,
        primary_goal: finalGoal,
        active_modules: finalModules,
        account_type: "individual",
        onboarding_complete: true,
      };

      await fetch("/api/user/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileData),
      });

      localStorage.setItem("presenz_onboarding", JSON.stringify(profileData));

      if (user?.id) {
        if (finalModules.length === 1 && isModuleId(finalModules[0])) {
          persistClientFocusModule(user.id, finalModules[0]);
        } else if (finalGoal === "academic_entrance") {
          persistClientFocusModule(user.id, "recruitment");
        } else if (startingModule && finalModules.includes(startingModule)) {
          persistClientFocusModule(user.id, startingModule);
        } else {
          persistClientFocusModule(user.id, null);
        }
      }

      router.push(targetUrl);
    } catch (err) {
      console.error("Failed to save onboarding:", err);
      router.push(targetUrl);
    } finally {
      setSaving(false);
    }
  };

  // ─── Save enterprise invite ───────────────────────────────────────────────

  const saveEnterpriseOnboarding = async () => {
    setSaving(true);
    try {
      // Accept the invitation token
      const acceptResponse = await fetch("/api/enterprise/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: inviteToken }),
      });

      if (!acceptResponse.ok) {
        const err = await acceptResponse.json();
        console.error("Invite acceptance failed:", err);
        // Still proceed to complete onboarding
      }

      // Save profile with enterprise context
      await fetch("/api/user/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: enterpriseName,
          onboarding_complete: true,
          active_modules: ["recruitment", "development", "learning"],
        }),
      });

      if (user?.id) {
        persistClientFocusModule(user.id, null);
      }

      router.push("/dashboard");
    } catch (err) {
      console.error("Failed to complete enterprise onboarding:", err);
      router.push("/dashboard");
    } finally {
      setSaving(false);
    }
  };

  // ─── Next handler ─────────────────────────────────────────────────────────

  const handleNext = async () => {
    if (!canProceed()) return;

    if (flow === "enterprise_invited") {
      await saveEnterpriseOnboarding();
      return;
    }

    // Individual flow
    if (currentStep === 1) {
      if (selectedGoal === "academic_entrance") {
        // Skip module activation screen and go straight to Academic Institution & Grade Level setup
        await saveIndividualOnboarding({
          primary_goal: "academic_entrance",
          active_modules: ["recruitment", "development", "learning"],
          redirectTo: "/dashboard/recruitment/interview?preset=academic",
        });
        return;
      }

      const goalToModules: Record<string, string[]> = {
        academic_entrance: ["learning", "recruitment"],
        get_hired: ["recruitment"],
        improve_speaking: ["development"],
        perform_under_pressure: ["learning"],
        all_three: ["recruitment", "development", "learning"],
      };
      const mapped = goalToModules[selectedGoal || ""] || ["recruitment", "development", "learning"];
      setStartingModule(null);
      setAnswers((prev) => ({
        ...prev,
        primary_goal: selectedGoal || "",
        active_modules: mapped,
      }));
    }

    if (currentStep < individualSteps.length - 1) {
      setCurrentStep((s) => s + 1);
      return;
    }

    // Final step — save
    await saveIndividualOnboarding();
  };

  // ─────────────────────────────────────────────────────────────────────────
  // Render: Account Type Selection
  // ─────────────────────────────────────────────────────────────────────────

  if (flow === "account_select") {
    return (
      <div className="min-h-[calc(100vh-7rem)] flex flex-col items-center justify-center px-4 py-16">
        <div className="w-full max-w-lg">
          <div className="mb-2 text-signal text-xs font-semibold uppercase tracking-widest">
            Getting Started
          </div>
          <h2 className="text-3xl font-black text-clean mb-2">
            How are you joining Presenz?
          </h2>
          <p className="text-edge text-sm mb-10">
            Choose how you want to set up your account.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
            {/* Individual */}
            <button
              onClick={() => setFlow("individual")}
              className="p-6 rounded-2xl border border-edge/10 bg-chamber/40 text-left hover:border-signal/40 hover:bg-chamber/60 transition-all duration-200 group"
            >
              <div className="w-12 h-12 rounded-xl bg-signal/10 flex items-center justify-center mb-4 group-hover:bg-signal/20 transition-colors">
                <User size={24} className="text-signal" />
              </div>
              <span className="text-clean font-black text-lg block mb-1">
                Individual
              </span>
              <p className="text-edge/70 text-sm leading-relaxed">
                I&apos;m using Presenz for personal career development. Set up my own account.
              </p>
            </button>

            {/* Enterprise Invited */}
            <button
              onClick={() => setFlow("enterprise_invited")}
              className="p-6 rounded-2xl border border-edge/10 bg-chamber/40 text-left hover:border-cleared/40 hover:bg-chamber/60 transition-all duration-200 group"
            >
              <div className="w-12 h-12 rounded-xl bg-cleared/10 flex items-center justify-center mb-4 group-hover:bg-cleared/20 transition-colors">
                <Building2 size={24} className="text-cleared" />
              </div>
              <span className="text-clean font-black text-lg block mb-1">
                Team / Enterprise
              </span>
              <p className="text-edge/70 text-sm leading-relaxed">
                I was invited by my company or university to join their Presenz workspace.
              </p>
            </button>
          </div>

          <p className="text-edge/40 text-xs text-center">
            You can always change this later in your account settings.
          </p>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Render: Enterprise Invited Flow
  // ─────────────────────────────────────────────────────────────────────────

  if (flow === "enterprise_invited") {
    return (
      <div className="min-h-[calc(100vh-7rem)] flex flex-col items-center justify-center px-4 py-16">
        <div className="w-full max-w-lg">
          <div className="mb-2 text-cleared text-xs font-semibold uppercase tracking-widest">
            Team Access
          </div>
          <h2 className="text-3xl font-black text-clean mb-2">
            {inviteData ? `Welcome to ${inviteData.orgName}` : "Join Your Team"}
          </h2>
          <p className="text-edge text-sm mb-8">
            {inviteData
              ? `You've been invited as a ${inviteData.role === "admin" ? "Team Admin" : "Team Member"}.`
              : "Enter your invite token to join your organization's workspace."}
          </p>

          {/* Invite token input (if not pre-filled from URL) */}
          {!searchParams.get("invite") && (
            <div className="mb-6">
              <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
                Invite Token
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Paste your invite token"
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  className="flex-1 bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors"
                />
                <button
                  onClick={() => validateInviteToken(inviteToken)}
                  disabled={!inviteToken.trim() || inviteStatus === "validating"}
                  className="px-4 py-3 rounded-xl bg-cleared/20 text-cleared font-semibold text-sm hover:bg-cleared/30 transition-colors disabled:opacity-50"
                >
                  {inviteStatus === "validating" ? "..." : "Verify"}
                </button>
              </div>

              {/* Status feedback */}
              {inviteStatus === "valid" && (
                <p className="mt-2 text-cleared text-xs flex items-center gap-1">
                  <CheckCircle size={12} /> Valid invite — {inviteData?.orgName}
                </p>
              )}
              {inviteStatus === "invalid" && (
                <p className="mt-2 text-red-400 text-xs">
                  Invalid token. Check the link in your invitation email.
                </p>
              )}
              {inviteStatus === "expired" && (
                <p className="mt-2 text-amber-400 text-xs">
                  This invite has expired. Ask your admin to send a new one.
                </p>
              )}
            </div>
          )}

          {/* Valid invite — collect name */}
          {(inviteStatus === "valid" || (inviteStatus === "idle" && searchParams.get("invite"))) && (
            <div className="mb-8">
              <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
                Your Name
              </label>
              <input
                type="text"
                placeholder="First and last name"
                value={enterpriseName}
                onChange={(e) => setEnterpriseName(e.target.value)}
                className="w-full bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors"
              />
            </div>
          )}

          {/* CTA */}
          <button
            onClick={handleNext}
            disabled={!canProceed() || saving}
            className={`w-full flex items-center justify-center gap-2 font-semibold py-4 rounded-full transition-all ${
              canProceed() && !saving
                ? "bg-cleared hover:bg-cleared/80 text-obsidian"
                : "bg-chamber/40 text-edge/30 cursor-not-allowed"
            }`}
          >
            {saving ? "Joining..." : "Join Workspace"}
            {!saving && <ArrowRight size={16} />}
          </button>

          <button
            onClick={() => setFlow("account_select")}
            className="w-full text-center mt-4 text-edge/50 text-sm hover:text-edge transition-colors"
          >
            ← Back
          </button>

          {/* Fallback for expired/invalid */}
          {(inviteStatus === "invalid" || inviteStatus === "expired") && (
            <div className="mt-6 p-4 rounded-xl bg-chamber/40 border border-edge/10">
              <p className="text-edge/70 text-sm mb-2">
                Want to use Presenz individually instead?
              </p>
              <button
                onClick={() => {
                  setFlow("individual");
                  setCurrentStep(0);
                }}
                className="text-signal text-sm font-semibold hover:text-depth transition-colors"
              >
                Continue as Individual →
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Render: Individual Flow (3-step)
  // ─────────────────────────────────────────────────────────────────────────

  const step = individualSteps[currentStep];

  return (
    <div className="min-h-[calc(100vh-7rem)] flex flex-col items-center justify-center px-4 py-16">
      <div className="w-full max-w-lg">
        {/* Progress bar */}
        <div className="flex gap-2 mb-12">
          {individualSteps.map((_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full transition-all duration-500 ${
                i <= currentStep ? "bg-signal" : "bg-edge/20"
              }`}
            />
          ))}
        </div>

        <div className="mb-2 text-signal text-xs font-semibold uppercase tracking-widest">
          {step.label}
        </div>
        <h2 className="text-3xl font-black text-clean mb-2">{step.question}</h2>
        {step.subtitle && (
          <p className="text-edge text-sm mb-8">
            {step.id === "modules"
              ? (() => {
                  const goalSubtitleMap: Record<string, string> = {
                    academic_entrance: "Learning & Recruitment are pre-selected for Academic Entrance Interview prep. You can add more.",
                    get_hired: "Recruitment is pre-selected based on your goal. You can add more.",
                    improve_speaking: "Development is pre-selected based on your goal. You can add more.",
                    perform_under_pressure: "Learning is pre-selected based on your goal. You can add more.",
                    all_three: "All three are included. You can change this anytime.",
                  };
                  return goalSubtitleMap[selectedGoal || ""] || step.subtitle;
                })()
              : step.subtitle}
          </p>
        )}

        {/* Step 1: Identity */}
        {step.id === "identity" && (
          <div className="space-y-4 mb-10">
            <div>
              <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
                Your Name
              </label>
              <input
                type="text"
                placeholder="First name"
                value={answers.full_name}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, full_name: e.target.value }))
                }
                className="w-full bg-chamber/60 border border-edge/20 text-clean placeholder-edge/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-signal/60 transition-colors"
              />
            </div>
            <div>
              <label className="block text-edge/70 text-xs font-semibold uppercase tracking-wider mb-2">
                I am a...
              </label>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { value: "student", label: "Student", icon: "/icons/onboarding-student.png" },
                  { value: "professional", label: "Professional", icon: "/icons/onboarding-professional.png" },
                  { value: "other", label: "Other", icon: "/icons/onboarding-other.png" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => {
                      setAnswers((prev) => ({ ...prev, role: opt.value }));
                      if (opt.value !== "student" && selectedGoal === "academic_entrance") {
                        setSelectedGoal(null);
                      }
                    }}
                    className={`p-4 rounded-xl border text-center transition-all duration-200 ${
                      answers.role === opt.value
                        ? "bg-signal/10 border-signal text-clean"
                        : "bg-chamber/40 border-edge/10 text-edge hover:border-edge/30"
                    }`}
                  >
                    <div className="w-14 h-14 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center mx-auto mb-2 p-2">
                      <Image src={opt.icon} alt={opt.label} width={40} height={40} className="object-contain" />
                    </div>
                    <span className="text-xs font-medium">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Goal */}
        {step.id === "goal" && step.options && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-10">
            {(answers.role === "student"
              ? [STUDENT_GOAL_OPTION, ...step.options]
              : step.options
            ).map((opt) => (
              <button
                key={opt.value}
                disabled={saving}
                onClick={() => {
                  setSelectedGoal(opt.value);
                  if (opt.value === "academic_entrance") {
                    void saveIndividualOnboarding({
                      primary_goal: "academic_entrance",
                      active_modules: ["recruitment", "development", "learning"],
                      redirectTo: "/dashboard/recruitment/interview?preset=academic",
                    });
                  }
                }}
                className={`p-5 rounded-xl border text-left transition-all duration-200 disabled:opacity-60 ${
                  opt.value === "academic_entrance" ? "sm:col-span-2" : ""
                } ${
                  selectedGoal === opt.value
                    ? "bg-signal/10 border-signal"
                    : "bg-chamber/40 border-edge/10 hover:border-edge/30 hover:bg-chamber/60"
                }`}
              >
                <div className="w-14 h-14 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center mx-auto mb-2 p-2">
                  <Image src={opt.icon} alt={opt.label} width={44} height={44} className="object-contain" />
                </div>
                <span
                  className={`text-sm font-bold block mb-1 ${
                    selectedGoal === opt.value ? "text-clean" : "text-clean/80"
                  }`}
                >
                  {opt.label}
                </span>
                <span className="text-edge/70 text-xs leading-relaxed">
                  {opt.description}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Step 3: Modules */}
        {step.id === "modules" && step.modules && (
          <div className="mb-10">
            <div className="space-y-3">
              {step.modules.map((mod) => {
                const isActive = answers.active_modules.includes(mod.id);
                const isSingleFocus =
                  isActive && answers.active_modules.length === 1;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => handleModuleToggle(mod.id)}
                    aria-pressed={isActive}
                    data-onboarding-module={mod.id}
                    data-onboarding-state={isActive ? "active" : "inactive"}
                    className={`w-full min-h-[44px] p-5 rounded-xl border text-left transition-all duration-200 flex items-center gap-4 ${
                      isActive
                        ? "bg-chamber/85 border-edge/30"
                        : "grayscale opacity-40 bg-chamber/20 border-white/5 hover:opacity-65"
                    }`}
                  >
                    <div
                      className={`flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                        isActive ? "border-transparent" : "border-edge/30"
                      }`}
                      style={isActive ? { backgroundColor: mod.color } : {}}
                    >
                      {isActive && (
                        <CheckCircle size={14} className="text-white" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-bold text-sm ${
                              isActive ? "text-clean" : "text-edge/60"
                            }`}
                          >
                            {mod.name}
                          </span>
                          <span
                            className="text-xs font-semibold px-2 py-0.5 rounded-full"
                            style={
                              isActive
                                ? {
                                    color: mod.color,
                                    backgroundColor: `${mod.color}15`,
                                  }
                                : {
                                    color: "#C8C8C8",
                                    backgroundColor: "rgba(255,255,255,0.05)",
                                  }
                            }
                          >
                            {mod.tagline}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                            isActive
                              ? ""
                              : "bg-white/5 border-white/10 text-edge/50"
                          }`}
                          style={
                            isActive
                              ? {
                                  color: mod.color,
                                  backgroundColor: `${mod.color}1A`,
                                  borderColor: `${mod.color}40`,
                                }
                              : undefined
                          }
                        >
                          {isSingleFocus
                            ? "Active Focus"
                            : isActive
                            ? "Active"
                            : "Inactive"}
                        </span>
                      </div>
                      <p className="text-edge/70 text-xs leading-relaxed">
                        {mod.description}
                      </p>
                      {!isActive && (
                        <p className="text-edge/45 text-[11px] mt-1">
                          Grayed out until switched
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {answers.active_modules.length > 1 && (
              <div className="mt-5 p-4 rounded-xl bg-chamber/50 border border-edge/15">
                <p className="text-clean font-bold text-xs mb-1">
                  Which module do you want to start with first?
                </p>
                <p className="text-edge/70 text-xs mb-3">
                  The other two will gray out while you focus on your first module.
                </p>
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label="Choose starting module"
                >
                  {step.modules
                    .filter((m) => answers.active_modules.includes(m.id))
                    .map((mod) => {
                      const modId = mod.id as ModuleId;
                      const isPicked = startingModule === modId;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => setStartingModule(modId)}
                          aria-pressed={isPicked}
                          data-starting-pill={mod.id}
                          className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition-all ${
                            isPicked
                              ? "shadow-sm"
                              : "bg-chamber/40 border-white/10 text-edge/70 hover:text-clean hover:border-white/25"
                          }`}
                          style={
                            isPicked
                              ? {
                                  color: mod.color,
                                  backgroundColor: `${mod.color}1A`,
                                  borderColor: `${mod.color}66`,
                                }
                              : undefined
                          }
                        >
                          {mod.name}
                        </button>
                      );
                    })}
                  <button
                    type="button"
                    onClick={() => setStartingModule(null)}
                    aria-pressed={startingModule === null}
                    data-starting-pill="later"
                    className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold border transition-all ${
                      startingModule === null
                        ? "bg-signal/15 border-signal/50 text-clean"
                        : "bg-chamber/40 border-white/10 text-edge/70 hover:text-clean hover:border-white/25"
                    }`}
                  >
                    I&apos;ll choose on the dashboard
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* CTA */}
        <button
          onClick={handleNext}
          disabled={!canProceed() || saving}
          className={`w-full flex items-center justify-center gap-2 font-semibold py-4 rounded-full transition-all ${
            canProceed() && !saving
              ? "bg-signal hover:bg-depth text-white"
              : "bg-chamber/40 text-edge/30 cursor-not-allowed"
          }`}
        >
          {saving
            ? "Saving..."
            : currentStep < individualSteps.length - 1
            ? "Continue"
            : "Enter Presenz"}
          {!saving && <ArrowRight size={16} />}
        </button>

        <button
          onClick={() =>
            currentStep > 0
              ? setCurrentStep((s) => s - 1)
              : setFlow("account_select")
          }
          className="w-full text-center mt-4 text-edge/50 text-sm hover:text-edge transition-colors"
        >
          ← Back
        </button>
      </div>
    </div>
  );
}
