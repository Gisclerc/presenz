"use client";

// ─────────────────────────────────────────────────────────────────────────────
// hooks/useModuleIntake.ts — Presenz Module Intake Hook
// Sprint: Intake Forms — 2026-08-02
//
// Manages intake modal visibility, preference persistence, and AI context
// delivery for all three Presenz modules.
//
// Logic:
//   1. On mount: check localStorage for `presenz_intake_{module}`
//   2. If authenticated: also call GET /api/user/module-preferences?module={module}
//   3. DB record wins over localStorage (source of truth for auth users)
//   4. If no record and not skipped → showIntakeModal = true
//   5. saveIntake: POST to API (auth) OR write to localStorage (guest)
//   6. skipIntake: sets skipped flag — never shows again unless user resets
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useCallback } from "react";
import { useSession } from "@/lib/auth-client";

// ─── Types ────────────────────────────────────────────────────────────────────

export type Module = "recruitment" | "development" | "learning";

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
  isLoading: boolean;
  saveIntake: (data: IntakeFormData) => Promise<void>;
  skipIntake: () => void;
  dismissModal: () => void;
  refetch: () => void;
}

// ─── localStorage keys ────────────────────────────────────────────────────────

function localKey(module: Module): string {
  return `presenz_intake_${module}`;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useModuleIntake(module: Module): UseModuleIntakeReturn {
  const { data: session, isPending } = useSession();
  const userId = session?.user?.id ?? null;
  const isLoaded = !isPending;

  const [showIntakeModal, setShowIntakeModal] = useState(false);
  const [intakeData, setIntakeData] = useState<Record<string, unknown> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchTick, setFetchTick] = useState(0);

  const refetch = useCallback(() => setFetchTick((t) => t + 1), []);

  useEffect(() => {
    if (!isLoaded) return;

    let cancelled = false;

    async function load() {
      setIsLoading(true);

      // 1. Read localStorage
      let localData: Record<string, unknown> | null = null;
      try {
        const raw = localStorage.getItem(localKey(module));
        if (raw) localData = JSON.parse(raw);
      } catch {
        // ignore
      }

      // 2. If authenticated, fetch from DB (DB wins)
      if (userId) {
        try {
          const res = await fetch(`/api/user/module-preferences?module=${module}`);
          if (res.ok) {
            const json = await res.json();
            if (!cancelled) {
              const dbPrefs = json.preferences as Record<string, unknown> | null;

              if (dbPrefs) {
                // DB has a record — also cache locally so module sub-pages can pre-fill immediately
                setIntakeData(dbPrefs);
                const completed = !!dbPrefs.intake_completed_at;
                const skipped = !!dbPrefs.intake_skipped;
                try {
                  localStorage.setItem(
                    localKey(module),
                    JSON.stringify({
                      ...dbPrefs,
                      __completed: completed,
                      __skipped: skipped,
                    })
                  );
                } catch {
                  // ignore storage errors
                }
                setShowIntakeModal(!completed && !skipped);
              } else if (localData) {
                // No DB record, but localStorage has data — show modal pre-filled
                setIntakeData(localData);
                const skipped = !!localData.__skipped;
                setShowIntakeModal(!skipped && !localData.__completed);
              } else {
                // Nothing anywhere → show intake
                setIntakeData(null);
                setShowIntakeModal(true);
              }
            }
          }
        } catch {
          // Network error: fall back to localStorage
          if (!cancelled) {
            setIntakeData(localData);
            if (localData) {
              const skipped = !!localData.__skipped;
              setShowIntakeModal(!skipped && !localData.__completed);
            } else {
              setShowIntakeModal(true);
            }
          }
        }
      } else {
        // Guest: localStorage only
        if (!cancelled) {
          setIntakeData(localData);
          if (localData) {
            const skipped = !!localData.__skipped;
            setShowIntakeModal(!skipped && !localData.__completed);
          } else {
            setShowIntakeModal(true);
          }
        }
      }

      if (!cancelled) setIsLoading(false);
    }

    load();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, userId, module, fetchTick]);

  // ─── saveIntake ────────────────────────────────────────────────────────────

  const saveIntake = useCallback(
    async (data: IntakeFormData) => {
      // Always save to localStorage as fallback
      const localPayload = { ...data, __completed: true, __skipped: false };
      localStorage.setItem(localKey(module), JSON.stringify(localPayload));

      if (userId) {
        // Save to DB
        try {
          const res = await fetch("/api/user/module-preferences", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ module, ...data, intake_skipped: false }),
          });
          if (!res.ok) {
            console.warn(
              `[useModuleIntake] DB save failed with HTTP ${res.status}; localStorage fallback preserved`
            );
          }
        } catch {
          // DB save failed — localStorage already has it
          console.warn("[useModuleIntake] DB save failed, localStorage saved");
        }
      }

      setIntakeData({ ...data, __completed: true });
      setShowIntakeModal(false);

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("presenz:intake-saved", { detail: { module, data } })
        );
      }
    },
    [module, userId]
  );

  // ─── skipIntake ────────────────────────────────────────────────────────────

  const skipIntake = useCallback(() => {
    const localPayload = { __skipped: true, __completed: false };
    localStorage.setItem(localKey(module), JSON.stringify(localPayload));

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
  }, [module, userId]);

  // ─── dismissModal (temp dismiss, re-shows next visit) ─────────────────────

  const dismissModal = useCallback(() => {
    setShowIntakeModal(false);
  }, []);

  return {
    showIntakeModal,
    intakeData,
    isLoading,
    saveIntake,
    skipIntake,
    dismissModal,
    refetch,
  };
}
