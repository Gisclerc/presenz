"use client";

// ─────────────────────────────────────────────────────────────────────────────
// hooks/useModuleIntake.ts — Presenz Module Intake Hook (Cross-Module Sync)
// Sprint: DEC-007 Unified Cross-Module Profile Sync
//
// Manages intake modal visibility, cross-module preference persistence,
// shared profile resolution, and AI context delivery for all three modules.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback } from "react";
import { useSession } from "@/lib/auth-client";
import {
  experienceToDevelopmentDefaults,
  experienceToPressureLevel,
  normalizePressureLevel,
  pressureLevelToExperience,
  type SharedProfile,
} from "@/lib/intake-context";

// ─── Types ────────────────────────────────────────────────────────────────────

export type Module = "recruitment" | "development" | "learning";

export type { SharedProfile };

export interface RecruitmentFormData {
  recruitment_industry: string;
  recruitment_target_role: string;
  recruitment_experience: string;
  recruitment_practice_areas: string[];
  recruitment_challenge: string;
}

export interface DevelopmentFormData {
  development_context: string;
  development_audience: string;
  development_weaknesses: string[];
  development_session_goal: string;
}

export interface LearningFormData {
  learning_industry: string;
  learning_role: string;
  learning_pressure_level: string;
  learning_scenario_goals: string[];
}

export type IntakeFormData = RecruitmentFormData | DevelopmentFormData | LearningFormData;

export interface UseModuleIntakeReturn {
  showIntakeModal: boolean;
  intakeData: Record<string, unknown> | null;
  sharedProfile: SharedProfile | null;
  syncedFrom: "recruitment" | "learning" | null;
  isLoading: boolean;
  saveIntake: (data: IntakeFormData) => Promise<void>;
  skipIntake: () => void;
  dismissModal: () => void;
  refetch: () => void;
}

// ─── localStorage helpers ─────────────────────────────────────────────────────

function localKey(module: Module): string {
  return `presenz_intake_${module}`;
}

function readLocal(module: Module): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(localKey(module));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function cleanStr(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

function parseSyncedFrom(val: unknown): "recruitment" | "learning" | null {
  return val === "recruitment" || val === "learning" ? val : null;
}

/**
 * Local-only cross-module synthesis used for guests or when offline.
 */
function buildLocalCrossModuleState(module: Module): {
  effective: Record<string, unknown> | null;
  sharedProfile: SharedProfile | null;
  syncedFrom: "recruitment" | "learning" | null;
  completed: boolean;
  skipped: boolean;
} {
  const rec = readLocal("recruitment");
  const dev = readLocal("development");
  const learn = readLocal("learning");
  const target = module === "recruitment" ? rec : module === "development" ? dev : learn;

  const recInd = cleanStr(rec?.recruitment_industry);
  const recRole = cleanStr(rec?.recruitment_target_role);
  const recExp = cleanStr(rec?.recruitment_experience);
  const recCompleted = Boolean(rec?.__completed || rec?.intake_completed_at);

  const learnInd = cleanStr(learn?.learning_industry);
  const learnRole = cleanStr(learn?.learning_role);
  const learnPress = normalizePressureLevel(cleanStr(learn?.learning_pressure_level)) ?? "";
  const learnCompleted = Boolean(learn?.__completed || learn?.intake_completed_at);

  const hasRec = Boolean(recInd || recRole || recExp);
  const hasLearn = Boolean(learnInd || learnRole || learnPress);

  const preferLearn =
    module === "learning"
      ? learnCompleted || (!recCompleted && hasLearn)
      : module === "recruitment"
      ? !recCompleted && !hasRec && hasLearn
      : learnCompleted && !recCompleted;

  const industry = preferLearn ? learnInd || recInd : recInd || learnInd;
  const role = preferLearn ? learnRole || recRole : recRole || learnRole;
  const experience = preferLearn
    ? pressureLevelToExperience(learnPress) || recExp
    : recExp || pressureLevelToExperience(learnPress);
  const pressureLevel = preferLearn
    ? learnPress || experienceToPressureLevel(recExp)
    : experienceToPressureLevel(recExp) || learnPress;

  let sourceModule: "recruitment" | "learning" | null = null;
  if (industry || role || experience || pressureLevel) {
    if (preferLearn && hasLearn) sourceModule = "learning";
    else if (hasRec) sourceModule = "recruitment";
    else if (hasLearn) sourceModule = "learning";
  }

  const sharedProfile: SharedProfile | null =
    industry || role || experience || pressureLevel
      ? { industry, role, experience, pressureLevel, sourceModule }
      : null;

  const completed = Boolean(target?.__completed || target?.intake_completed_at);
  const skipped = Boolean(target?.__skipped || target?.intake_skipped);

  if (module === "learning") {
    const mergedInd = learnInd || recInd;
    const mergedRole = learnRole || recRole;
    const mergedPress = learnPress || experienceToPressureLevel(recExp);
    const syncedFrom: "recruitment" | "learning" | null =
      !learnCompleted && hasRec ? "recruitment" : null;
    const effective =
      learn || mergedInd || mergedRole || mergedPress
        ? {
            ...(learn ?? {}),
            learning_industry: mergedInd,
            learning_role: mergedRole,
            learning_pressure_level: mergedPress,
            synced_from: syncedFrom,
          }
        : null;
    return { effective, sharedProfile, syncedFrom, completed, skipped };
  }

  if (module === "recruitment") {
    const mergedInd = recInd || learnInd;
    const mergedRole = recRole || learnRole;
    const mergedExp = recExp || pressureLevelToExperience(learnPress);
    const syncedFrom: "recruitment" | "learning" | null =
      !recCompleted && hasLearn ? "learning" : null;
    const effective =
      rec || mergedInd || mergedRole || mergedExp
        ? {
            ...(rec ?? {}),
            recruitment_industry: mergedInd,
            recruitment_target_role: mergedRole,
            recruitment_experience: mergedExp,
            synced_from: syncedFrom,
          }
        : null;
    return { effective, sharedProfile, syncedFrom, completed, skipped };
  }

  // development
  const defaults = experienceToDevelopmentDefaults(
    experience || pressureLevelToExperience(pressureLevel)
  );
  const syncedFrom = sharedProfile ? sourceModule : null;
  const effective =
    dev || sharedProfile
      ? {
          ...(dev ?? {}),
          development_context: cleanStr(dev?.development_context) || defaults.development_context,
          development_audience:
            cleanStr(dev?.development_audience) || defaults.development_audience,
          shared_industry: industry,
          shared_role: role,
          shared_experience: experience,
          shared_pressure_level: pressureLevel,
          synced_from: syncedFrom,
        }
      : null;

  return { effective, sharedProfile, syncedFrom, completed, skipped };
}

function shouldShowModalForModule(
  module: Module,
  effective: Record<string, unknown> | null,
  completed: boolean,
  skipped: boolean
): boolean {
  if (completed || skipped) return false;

  if (module === "learning") {
    // Zero duplicate friction: if Learning already has synced Industry + Pressure Level
    // carried from Recruitment, load directly into the Learning hub with Active Profile Bar.
    const syncedAutoReady = Boolean(
      cleanStr(effective?.learning_industry) && cleanStr(effective?.learning_pressure_level)
    );
    return !syncedAutoReady;
  }

  // Recruitment & Development still show once (pre-filled with synced fields) so users
  // can confirm or add module-specific interview/speaking goals.
  return true;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useModuleIntake(module: Module): UseModuleIntakeReturn {
  const { data: session, isPending } = useSession();
  const userId = session?.user?.id ?? null;
  const isLoaded = !isPending;

  const [showIntakeModal, setShowIntakeModal] = useState(false);
  const [intakeData, setIntakeData] = useState<Record<string, unknown> | null>(null);
  const [sharedProfile, setSharedProfile] = useState<SharedProfile | null>(null);
  const [syncedFrom, setSyncedFrom] = useState<"recruitment" | "learning" | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchTick, setFetchTick] = useState(0);

  const refetch = useCallback(() => setFetchTick((t) => t + 1), []);

  useEffect(() => {
    if (!isLoaded) return;

    let cancelled = false;

    async function load() {
      setIsLoading(true);

      // 1. Build local fallback (supports guest cross-module sync + offline fallback)
      const localState = buildLocalCrossModuleState(module);

      // 2. If authenticated, fetch from DB (DB wins)
      if (userId) {
        try {
          const res = await fetch(`/api/user/module-preferences?module=${module}`);
          if (res.ok) {
            const json = await res.json();
            if (!cancelled) {
              const dbPrefs = (json.preferences as Record<string, unknown> | null) ?? null;
              const dbPrefill = (json.prefill as Record<string, unknown> | null) ?? null;
              const dbShared = (json.sharedProfile as SharedProfile | null) ?? null;

              const effective = dbPrefill ?? dbPrefs;
              const completed = Boolean(dbPrefs?.intake_completed_at);
              const skipped = Boolean(dbPrefs?.intake_skipped);
              const resolvedSyncedFrom = parseSyncedFrom(effective?.synced_from);

              setSharedProfile(
                dbShared &&
                  (dbShared.industry ||
                    dbShared.role ||
                    dbShared.experience ||
                    dbShared.pressureLevel)
                  ? dbShared
                  : null
              );
              setSyncedFrom(resolvedSyncedFrom);

              if (effective) {
                setIntakeData(effective);
                try {
                  localStorage.setItem(
                    localKey(module),
                    JSON.stringify({
                      ...effective,
                      __completed: completed,
                      __skipped: skipped,
                    })
                  );
                } catch {
                  // ignore storage errors
                }
                setShowIntakeModal(
                  shouldShowModalForModule(module, effective, completed, skipped)
                );
              } else if (localState.effective) {
                setIntakeData(localState.effective);
                setSharedProfile(localState.sharedProfile);
                setSyncedFrom(localState.syncedFrom);
                setShowIntakeModal(
                  shouldShowModalForModule(
                    module,
                    localState.effective,
                    localState.completed,
                    localState.skipped
                  )
                );
              } else {
                setIntakeData(null);
                setShowIntakeModal(true);
              }
            }
          }
        } catch {
          // Network error: fall back to localStorage
          if (!cancelled) {
            setIntakeData(localState.effective);
            setSharedProfile(localState.sharedProfile);
            setSyncedFrom(localState.syncedFrom);
            setShowIntakeModal(
              shouldShowModalForModule(
                module,
                localState.effective,
                localState.completed,
                localState.skipped
              )
            );
          }
        }
      } else {
        // Guest: localStorage cross-module synthesis
        if (!cancelled) {
          setIntakeData(localState.effective);
          setSharedProfile(localState.sharedProfile);
          setSyncedFrom(localState.syncedFrom);
          setShowIntakeModal(
            shouldShowModalForModule(
              module,
              localState.effective,
              localState.completed,
              localState.skipped
            )
          );
        }
      }

      if (!cancelled) setIsLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, userId, module, fetchTick]);

  // ─── saveIntake ────────────────────────────────────────────────────────────

  const saveIntake = useCallback(
    async (data: IntakeFormData) => {
      let nextEffective: Record<string, unknown> = {
        ...data,
        __completed: true,
        __skipped: false,
      };
      let nextShared: SharedProfile | null = sharedProfile;
      let nextSyncedFrom: "recruitment" | "learning" | null =
        module === "development" ? syncedFrom : null;

      // Save optimistically to localStorage first
      try {
        localStorage.setItem(localKey(module), JSON.stringify(nextEffective));
      } catch {
        // ignore storage errors
      }

      if (userId) {
        try {
          const res = await fetch("/api/user/module-preferences", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ module, ...data, intake_skipped: false }),
          });
          if (res.ok) {
            const json = await res.json();
            const serverPrefill = (json.prefill as Record<string, unknown> | null) ?? null;
            const serverPrefs = (json.preferences as Record<string, unknown> | null) ?? null;
            const serverShared = (json.sharedProfile as SharedProfile | null) ?? null;

            const merged = serverPrefill ?? serverPrefs;
            if (merged) {
              nextEffective = {
                ...merged,
                __completed: true,
                __skipped: false,
              };
              nextSyncedFrom = parseSyncedFrom(merged.synced_from);
            }
            if (
              serverShared &&
              (serverShared.industry ||
                serverShared.role ||
                serverShared.experience ||
                serverShared.pressureLevel)
            ) {
              nextShared = serverShared;
            }
            try {
              localStorage.setItem(localKey(module), JSON.stringify(nextEffective));
            } catch {
              // ignore storage errors
            }
          } else {
            console.warn(
              `[useModuleIntake] DB save failed with HTTP ${res.status}; localStorage fallback preserved`
            );
          }
        } catch {
          console.warn("[useModuleIntake] DB save failed, localStorage saved");
        }

        // Invalidate sibling localStorage caches when shared career fields change
        // so navigating directly to another module always hydrates fresh synced DB values.
        if (module === "recruitment" || module === "learning") {
          try {
            const siblings: Module[] =
              module === "recruitment"
                ? ["learning", "development"]
                : ["recruitment", "development"];
            for (const sib of siblings) {
              localStorage.removeItem(localKey(sib));
            }
          } catch {
            // ignore storage errors
          }
        }
      } else {
        // Guest mode: preserve synthesized shared profile immediately
        const rebuilt = buildLocalCrossModuleState(module);
        if (rebuilt.effective) {
          nextEffective = {
            ...rebuilt.effective,
            __completed: true,
            __skipped: false,
          };
          nextSyncedFrom = rebuilt.syncedFrom;
        }
        nextShared = rebuilt.sharedProfile;
      }

      setIntakeData(nextEffective);
      setSharedProfile(nextShared);
      setSyncedFrom(nextSyncedFrom);
      setShowIntakeModal(false);

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("presenz:intake-saved", {
            detail: { module, data: nextEffective, sharedProfile: nextShared },
          })
        );
      }
    },
    [module, userId, sharedProfile, syncedFrom]
  );

  // ─── skipIntake ────────────────────────────────────────────────────────────

  const skipIntake = useCallback(() => {
    const localPayload = { ...(intakeData ?? {}), __skipped: true, __completed: false };
    try {
      localStorage.setItem(localKey(module), JSON.stringify(localPayload));
    } catch {
      // ignore storage errors
    }

    if (userId) {
      fetch("/api/user/module-preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module, intake_skipped: true }),
      }).catch(() => {
        // ignore
      });
    }

    setShowIntakeModal(false);
  }, [module, userId, intakeData]);

  // ─── dismissModal (temp dismiss, re-shows next visit) ─────────────────────

  const dismissModal = useCallback(() => {
    setShowIntakeModal(false);
  }, []);

  return {
    showIntakeModal,
    intakeData,
    sharedProfile,
    syncedFrom,
    isLoading,
    saveIntake,
    skipIntake,
    dismissModal,
    refetch,
  };
}
