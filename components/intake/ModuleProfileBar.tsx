"use client";

// ─────────────────────────────────────────────────────────────────────────────
// components/intake/ModuleProfileBar.tsx — Unified Active Profile Bar + IntakeModal
// Sprint: DEC-007 Unified Cross-Module Profile Sync
//
// Client island mounted on Recruitment and Development dashboards.
// Owns useModuleIntake(module), renders IntakeModal (initial or edit),
// and displays the user's live synced career/speaking profile cleanly.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";
import { SlidersHorizontal, Sparkles, UserCheck } from "lucide-react";
import IntakeModal from "./IntakeModal";
import { useModuleIntake, type IntakeFormData } from "@/hooks/useModuleIntake";
import { EXPERIENCE_LABELS, normalizePressureLevel } from "@/lib/intake-context";

interface ModuleProfileBarProps {
  module: "recruitment" | "development";
}

const CONTEXT_LABELS: Record<string, string> = {
  presentation: "Presentation",
  media_interview: "Media Interview",
  conference: "Conference Talk",
  pitch: "Pitch",
  everyday: "Everyday Communication",
};

const AUDIENCE_LABELS: Record<string, string> = {
  executives: "Executives / Leadership",
  peers: "Peers / Colleagues",
  general_public: "General Public",
  academic: "Academic / Technical",
  clients: "Clients / Customers",
};

function cleanStr(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

export default function ModuleProfileBar({ module }: ModuleProfileBarProps) {
  const [mounted, setMounted] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  const {
    showIntakeModal,
    intakeData,
    sharedProfile,
    syncedFrom,
    isLoading,
    saveIntake,
    skipIntake,
  } = useModuleIntake(module);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleComplete = async (data: IntakeFormData) => {
    await saveIntake(data);
    setEditProfileOpen(false);
  };

  const handleClose = () => {
    if (editProfileOpen) {
      setEditProfileOpen(false);
    } else {
      skipIntake();
    }
  };

  const modalVisible =
    mounted && !isLoading && (showIntakeModal || editProfileOpen);

  if (module === "recruitment") {
    const role =
      cleanStr(intakeData?.recruitment_target_role) ||
      cleanStr(sharedProfile?.role);
    const industry =
      cleanStr(intakeData?.recruitment_industry) ||
      cleanStr(sharedProfile?.industry);
    const experienceKey =
      cleanStr(intakeData?.recruitment_experience) ||
      cleanStr(sharedProfile?.experience);
    const experienceLabel = experienceKey
      ? EXPERIENCE_LABELS[experienceKey] ?? experienceKey
      : "";

    return (
      <>
        {modalVisible && (
          <IntakeModal
            module="recruitment"
            prefillData={intakeData}
            onComplete={handleComplete}
            onSkip={handleClose}
          />
        )}

        <div className="mb-8 p-4 sm:p-5 rounded-2xl bg-chamber/70 border border-edge/15 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-signal/15 border border-signal/30 flex items-center justify-center flex-shrink-0">
              <UserCheck size={18} className="text-signal" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-0.5">
                <span className="text-[11px] font-black uppercase tracking-widest text-signal">
                  Active Career Profile
                </span>
                {syncedFrom === "learning" && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-signal/15 text-signal border border-signal/30">
                    <Sparkles size={10} />
                    Synced from Learning
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="text-clean font-bold truncate">
                  {role || "Target role not set"}
                </span>
                <span className="text-edge/40">·</span>
                <span className="text-edge truncate">
                  {industry || "Industry not set"}
                </span>
                {experienceLabel && (
                  <>
                    <span className="text-edge/40">·</span>
                    <span className="text-signal/90 text-xs font-semibold">
                      {experienceLabel}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditProfileOpen(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-obsidian/70 hover:bg-obsidian border border-edge/20 hover:border-signal/50 text-clean text-xs font-bold transition-all flex-shrink-0 self-start lg:self-auto"
          >
            <SlidersHorizontal size={14} className="text-signal" />
            Edit Career Profile
          </button>
        </div>
      </>
    );
  }

  // Development variant
  const sharedRole =
    cleanStr(intakeData?.shared_role) || cleanStr(sharedProfile?.role);
  const sharedIndustry =
    cleanStr(intakeData?.shared_industry) || cleanStr(sharedProfile?.industry);
  const sharedExp =
    cleanStr(intakeData?.shared_experience) ||
    cleanStr(sharedProfile?.experience);
  const sharedPress = normalizePressureLevel(
    cleanStr(intakeData?.shared_pressure_level) ||
      cleanStr(sharedProfile?.pressureLevel)
  );
  const levelLabel =
    (sharedExp && EXPERIENCE_LABELS[sharedExp]) ||
    (sharedPress
      ? sharedPress.charAt(0).toUpperCase() + sharedPress.slice(1)
      : "");

  const devContextKey = cleanStr(intakeData?.development_context);
  const devAudienceKey = cleanStr(intakeData?.development_audience);
  const devContextLabel = devContextKey
    ? CONTEXT_LABELS[devContextKey] ?? devContextKey
    : "";
  const devAudienceLabel = devAudienceKey
    ? AUDIENCE_LABELS[devAudienceKey] ?? devAudienceKey
    : "";

  const hasSharedCareer = Boolean(sharedRole || sharedIndustry || levelLabel);
  const hasDevFocus = Boolean(devContextLabel || devAudienceLabel);

  return (
    <>
      {modalVisible && (
        <IntakeModal
          module="development"
          prefillData={intakeData}
          onComplete={handleComplete}
          onSkip={handleClose}
        />
      )}

      <div className="mb-8 p-4 sm:p-5 rounded-2xl bg-chamber/70 border border-edge/15 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-edge/10 border border-edge/25 flex items-center justify-center flex-shrink-0">
            <UserCheck size={18} className="text-clean" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-0.5">
              <span className="text-[11px] font-black uppercase tracking-widest text-edge">
                Active Speaking Profile
              </span>
              {syncedFrom && hasSharedCareer && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-edge/10 text-clean border border-edge/25">
                  <Sparkles size={10} />
                  Synced from {syncedFrom === "recruitment" ? "Recruitment" : "Learning"}
                </span>
              )}
            </div>

            {hasSharedCareer ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="text-clean font-bold truncate">
                  {sharedRole || "Role not set"}
                </span>
                {sharedIndustry && (
                  <>
                    <span className="text-edge/40">·</span>
                    <span className="text-edge truncate">{sharedIndustry}</span>
                  </>
                )}
                {levelLabel && (
                  <>
                    <span className="text-edge/40">·</span>
                    <span className="text-edge/80 text-xs font-semibold">
                      {levelLabel}
                    </span>
                  </>
                )}
              </div>
            ) : (
              <div className="text-sm text-edge">
                {hasDevFocus
                  ? `${devContextLabel || "General Speaking"}${
                      devAudienceLabel ? ` · ${devAudienceLabel}` : ""
                    }`
                  : "Speaking context not configured yet"}
              </div>
            )}

            {hasSharedCareer && hasDevFocus && (
              <div className="text-xs text-edge/70 mt-0.5">
                Focus: {[devContextLabel, devAudienceLabel].filter(Boolean).join(" for ")}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditProfileOpen(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-obsidian/70 hover:bg-obsidian border border-edge/20 hover:border-edge/50 text-clean text-xs font-bold transition-all flex-shrink-0 self-start lg:self-auto"
        >
          <SlidersHorizontal size={14} className="text-clean" />
          Edit Speaking Profile
        </button>
      </div>
    </>
  );
}
